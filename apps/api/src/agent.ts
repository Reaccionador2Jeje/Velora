import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { Buffer } from "node:buffer";
import type { FastifyInstance } from "fastify";
import type { Sql } from "postgres";
import { OpenCode } from "@opencode/client";
import { getAuthenticatedUser } from "./auth.js";

const COOKIE_NAME = "velora_session";
type ProjectRow = { id: string; name: string };
type AgentSessionRow = { id: string; project_id: string; opencode_session_id: string; workspace_path: string; created_at: Date };

function getOpenCodeClient() {
  const baseUrl = process.env.OPENCODE_SERVER_URL;
  const password = process.env.OPENCODE_PASSWORD;
  if (!baseUrl || !password) return null;
  return OpenCode.make({
    baseUrl,
    headers: { authorization: "Basic " + Buffer.from("opencode:" + password).toString("base64") },
  });
}

export async function registerAgentRoutes(app: FastifyInstance, db: Sql) {
  app.get("/api/v1/ai/status", async () => {
    const client = getOpenCodeClient();
    if (!client) return { available: false, provider: "opencode", reason: "runtime_not_configured" };
    try {
      await client.server.info();
      return { available: true, provider: "opencode" };
    } catch {
      return { available: false, provider: "opencode", reason: "runtime_unreachable" };
    }
  });

  app.post<{ Params: { projectId: string }; Body: { title?: string } }>("/api/v1/projects/:projectId/ai/sessions", {
    config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
    schema: {
      params: { type: "object", required: ["projectId"], properties: { projectId: { type: "string", format: "uuid" } } },
      body: { type: "object", additionalProperties: false, properties: { title: { type: "string", minLength: 1, maxLength: 80 } } },
    },
  }, async (request, reply) => {
    const users = await getAuthenticatedUser(db, request.cookies[COOKIE_NAME]);
    if (!users) return reply.code(401).send({ error: "not_authenticated" });
    const client = getOpenCodeClient();
    if (!client) return reply.code(503).send({ error: "ai_runtime_not_configured", message: "Velora Create is waiting for its OpenCode runtime." });

    const projects = await db.unsafe(
      "SELECT id, name FROM projects WHERE id = $1 AND owner_id = $2 LIMIT 1",
      [request.params.projectId, users.id],
    ) as ProjectRow[];
    const project = projects[0];
    if (!project) return reply.code(404).send({ error: "project_not_found" });

    const workspaceRoot = resolve(process.env.VELORA_WORKSPACE_ROOT ?? "/var/lib/velora/workspaces");
    const workspacePath = resolve(workspaceRoot, users.id, project.id);
    if (!workspacePath.startsWith(workspaceRoot + "/")) return reply.code(400).send({ error: "invalid_workspace_path" });

    try {
      await mkdir(workspacePath, { recursive: true, mode: 0o700 });
      const session = await client.session.create({
        location: { directory: workspacePath },
        title: request.body.title?.trim() || project.name,
      });
      const rows = await db.unsafe(
        "INSERT INTO ai_sessions (owner_id, project_id, opencode_session_id, workspace_path) VALUES ($1, $2, $3, $4) RETURNING id, project_id, opencode_session_id, workspace_path, created_at",
        [users.id, project.id, session.id, workspacePath],
      ) as AgentSessionRow[];
      return reply.code(201).send({ session: { id: rows[0].id, projectId: rows[0].project_id, createdAt: rows[0].created_at } });
    } catch (error) {
      request.log.error({ err: error }, "Could not create OpenCode session");
      return reply.code(502).send({ error: "ai_session_creation_failed", message: "The AI workspace could not be started." });
    }
  });

  app.post<{ Params: { sessionId: string }; Body: { message: string } }>("/api/v1/ai/sessions/:sessionId/messages", {
    config: { rateLimit: { max: 30, timeWindow: "1 minute" } },
    schema: {
      params: { type: "object", required: ["sessionId"], properties: { sessionId: { type: "string", format: "uuid" } } },
      body: { type: "object", additionalProperties: false, required: ["message"], properties: { message: { type: "string", minLength: 1, maxLength: 8000 } } },
    },
  }, async (request, reply) => {
    const users = await getAuthenticatedUser(db, request.cookies[COOKIE_NAME]);
    if (!users) return reply.code(401).send({ error: "not_authenticated" });
    const client = getOpenCodeClient();
    if (!client) return reply.code(503).send({ error: "ai_runtime_not_configured" });

    const rows = await db.unsafe(
      "SELECT id, project_id, opencode_session_id, workspace_path, created_at FROM ai_sessions WHERE id = $1 AND owner_id = $2 LIMIT 1",
      [request.params.sessionId, users.id],
    ) as AgentSessionRow[];
    const session = rows[0];
    if (!session) return reply.code(404).send({ error: "ai_session_not_found" });

    try {
      await client.session.prompt({ sessionID: session.opencode_session_id, text: request.body.message.trim() });
      await db.unsafe("UPDATE ai_sessions SET updated_at = now() WHERE id = $1", [session.id]);
      return reply.code(202).send({ accepted: true, status: "queued" });
    } catch (error) {
      request.log.error({ err: error }, "Could not send OpenCode prompt");
      return reply.code(502).send({ error: "ai_prompt_failed", message: "OpenCode could not accept this message." });
    }
  });

  app.get<{ Params: { sessionId: string } }>("/api/v1/ai/sessions/:sessionId/messages", {
    schema: {
      params: { type: "object", required: ["sessionId"], properties: { sessionId: { type: "string", format: "uuid" } } },
    },
  }, async (request, reply) => {
    const users = await getAuthenticatedUser(db, request.cookies[COOKIE_NAME]);
    if (!users) return reply.code(401).send({ error: "not_authenticated" });
    const client = getOpenCodeClient();
    if (!client) return reply.code(503).send({ error: "ai_runtime_not_configured" });
    const rows = await db.unsafe(
      "SELECT opencode_session_id, workspace_path FROM ai_sessions WHERE id = $1 AND owner_id = $2 LIMIT 1",
      [request.params.sessionId, users.id],
    ) as { opencode_session_id: string; workspace_path: string }[];
    const session = rows[0];
    if (!session) return reply.code(404).send({ error: "ai_session_not_found" });
    try {
      const baseUrl = process.env.OPENCODE_SERVER_URL;
      const password = process.env.OPENCODE_PASSWORD;
      if (!baseUrl || !password) return reply.code(503).send({ error: "ai_runtime_not_configured" });
      const endpoint = new URL("/api/session/" + encodeURIComponent(session.opencode_session_id) + "/message?limit=50&order=asc", baseUrl);
      const response = await fetch(endpoint, {
        headers: { authorization: "Basic " + Buffer.from("opencode:" + password).toString("base64") },
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) throw new Error("OpenCode returned HTTP " + response.status);
      const result = await response.json() as { data?: unknown[] } | unknown[];
      const messages = Array.isArray(result) ? result : Array.isArray(result.data) ? result.data : [];
      return { messages };
    } catch (error) {
      request.log.error({ err: error }, "Could not read OpenCode messages");
      return reply.code(502).send({ error: "ai_messages_failed" });
    }
  });

}
