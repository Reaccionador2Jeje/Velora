import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import postgres from "postgres";
import { registerAuthRoutes } from "./auth.js";
import { registerProjectRoutes } from "./projects.js";
import { registerAgentRoutes } from "./agent.js";
import { registerIntegrationRoutes } from "./integrations.js";
import { registerCommunityRoutes } from "./community.js";

export async function createApp() {
  const app = Fastify({ logger: true, bodyLimit: 16_384 });
  const webOrigins = process.env.WEB_ORIGIN
    ? process.env.WEB_ORIGIN.split(",").map((value) => value.trim())
    : ["http://localhost:5173"];
  const secureCookies = process.env.NODE_ENV === "production";

  await app.register(cors, { origin: webOrigins, credentials: true });
  await app.register(cookie);
  await app.register(rateLimit, { global: false });

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("DATABASE_URL is required. Neon Functions injects this automatically.");

  const db = postgres(databaseUrl, {
    max: Number(process.env.DB_POOL_MAX ?? 5),
    idle_timeout: 20,
    connect_timeout: 10,
    ssl: "require",
  });

  app.get("/health", async () => ({
    status: "ok",
    service: "velora-api",
    version: "0.3.0",
    database: await db.unsafe("SELECT 1 AS connected").then(() => "connected"),
    timestamp: new Date().toISOString(),
  }));

  app.get("/api/v1/platform", async () => ({
    name: "Velora",
    version: "0.3.0",
    tagline: "Create. Collaborate. Grow.",
    capabilities: ["workspaces", "projects", "developer-tools", "community", "independent-accounts"],
    status: "early-access",
  }));

  await registerAuthRoutes(app, db, secureCookies);
  await registerIntegrationRoutes(app, db, secureCookies);
  await registerProjectRoutes(app, db);
  await registerAgentRoutes(app, db);
  await registerCommunityRoutes(app, db);

  app.setNotFoundHandler(async (_request, reply) =>
    reply.code(404).send({
      error: "not_found",
      message: "The requested Velora API route does not exist.",
    }),
  );

  app.addHook("onClose", async () => { await db.end({ timeout: 5 }); });
  return { app, db };
}
