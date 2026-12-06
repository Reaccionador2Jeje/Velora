import type { FastifyInstance } from "fastify";
import type { Sql } from "postgres";
import { getAuthenticatedUser } from "./auth.js";

const COOKIE_NAME = "velora_session";
const statuses = ["Planning", "In progress", "Completed"] as const;
const colors = ["violet", "blue", "orange", "green"] as const;

type ProjectRow = {
  id: string;
  name: string;
  description: string;
  color: string;
  status: string;
  updated_at: Date;
};

function toProject(row: ProjectRow) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    color: row.color,
    status: row.status,
    updatedAt: row.updated_at.toISOString(),
  };
}

async function currentUser(db: Sql, token: string | undefined) {
  return getAuthenticatedUser(db, token);
}

export async function registerProjectRoutes(app: FastifyInstance, db: Sql) {
  app.get("/api/v1/projects", async (request, reply) => {
    const user = await currentUser(db, request.cookies[COOKIE_NAME]);
    if (!user) return reply.code(401).send({ error: "not_authenticated", message: "Sign in to access cloud projects." });

    const rows = await db.unsafe(
      "SELECT id, name, description, color, status, updated_at FROM projects WHERE owner_id = $1 ORDER BY updated_at DESC",
      [user.id],
    ) as ProjectRow[];
    return { projects: rows.map(toProject) };
  });

  app.post<{ Body: { name: string; description?: string } }>(
    "/api/v1/projects",
    {
      config: { rateLimit: { max: 30, timeWindow: "1 minute" } },
      schema: {
        body: {
          type: "object",
          additionalProperties: false,
          required: ["name"],
          properties: {
            name: { type: "string", minLength: 1, maxLength: 60 },
            description: { type: "string", maxLength: 180 },
          },
        },
      },
    },
    async (request, reply) => {
      const user = await currentUser(db, request.cookies[COOKIE_NAME]);
      if (!user) return reply.code(401).send({ error: "not_authenticated", message: "Sign in to save cloud projects." });
      const name = request.body.name.trim();
      const description = request.body.description?.trim() || "A new project space.";
      if (!name || name.length > 60) return reply.code(400).send({ error: "invalid_project_name" });

      const color = colors[Math.floor(Math.random() * colors.length)];
      const rows = await db.unsafe(
        "INSERT INTO projects (owner_id, name, description, color, status) VALUES ($1, $2, $3, $4, 'Planning') RETURNING id, name, description, color, status, updated_at",
        [user.id, name, description, color],
      ) as ProjectRow[];
      return reply.code(201).send({ project: toProject(rows[0]) });
    },
  );

  app.patch<{ Params: { id: string }; Body: { status: typeof statuses[number] } }>(
    "/api/v1/projects/:id",
    {
      config: { rateLimit: { max: 60, timeWindow: "1 minute" } },
      schema: {
        params: { type: "object", required: ["id"], properties: { id: { type: "string", format: "uuid" } } },
        body: {
          type: "object",
          additionalProperties: false,
          required: ["status"],
          properties: { status: { type: "string", enum: [...statuses] } },
        },
      },
    },
    async (request, reply) => {
      const user = await currentUser(db, request.cookies[COOKIE_NAME]);
      if (!user) return reply.code(401).send({ error: "not_authenticated" });
      const rows = await db.unsafe(
        "UPDATE projects SET status = $1, updated_at = now() WHERE id = $2 AND owner_id = $3 RETURNING id, name, description, color, status, updated_at",
        [request.body.status, request.params.id, user.id],
      ) as ProjectRow[];
      if (!rows[0]) return reply.code(404).send({ error: "project_not_found" });
      return { project: toProject(rows[0]) };
    },
  );

  app.delete<{ Params: { id: string } }>(
    "/api/v1/projects/:id",
    {
      schema: {
        params: { type: "object", required: ["id"], properties: { id: { type: "string", format: "uuid" } } },
      },
    },
    async (request, reply) => {
      const user = await currentUser(db, request.cookies[COOKIE_NAME]);
      if (!user) return reply.code(401).send({ error: "not_authenticated" });
      const rows = await db.unsafe(
        "DELETE FROM projects WHERE id = $1 AND owner_id = $2 RETURNING id",
        [request.params.id, user.id],
      ) as { id: string }[];
      if (!rows[0]) return reply.code(404).send({ error: "project_not_found" });
      return reply.code(204).send();
    },
  );
}
