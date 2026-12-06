import "dotenv/config";
import Fastify from "fastify";
import cors from "@fastify/cors";
import cookie from "@fastify/cookie";
import rateLimit from "@fastify/rate-limit";
import postgres from "postgres";
import { registerAuthRoutes } from "./auth.js";
import { registerProjectRoutes } from "./projects.js";

const app = Fastify({ logger: true, bodyLimit: 16_384 });
const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? "0.0.0.0";
const webOrigins = process.env.WEB_ORIGIN
  ? process.env.WEB_ORIGIN.split(",").map((value) => value.trim())
  : ["http://localhost:5173"];
const secureCookies = process.env.NODE_ENV === "production";

await app.register(cors, {
  origin: webOrigins,
  credentials: true,
});
await app.register(cookie);
await app.register(rateLimit, { global: false });

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is required. Configure the Velora Neon connection string in the API environment.");
}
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
  database: await db`SELECT 1 AS connected`.then(() => "connected"),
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
await registerProjectRoutes(app, db);

app.setNotFoundHandler(async (_request, reply) => {
  return reply.code(404).send({
    error: "not_found",
    message: "The requested Velora API route does not exist.",
  });
});

app.addHook("onClose", async () => {
  await db.end({ timeout: 5 });
});

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  await db.end({ timeout: 5 });
  process.exit(1);
}
