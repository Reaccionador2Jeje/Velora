import Fastify from "fastify";
import cors from "@fastify/cors";

const app = Fastify({ logger: true });
const port = Number(process.env.PORT ?? 8787);
const host = process.env.HOST ?? "0.0.0.0";

await app.register(cors, {
  origin: process.env.WEB_ORIGIN
    ? process.env.WEB_ORIGIN.split(",").map((value) => value.trim())
    : true,
});

app.get("/health", async () => ({
  status: "ok",
  service: "velora-api",
  version: "0.1.0",
  timestamp: new Date().toISOString(),
}));

app.get("/api/v1/platform", async () => ({
  name: "Velora",
  version: "0.1.0",
  tagline: "Create. Collaborate. Grow.",
  capabilities: ["workspaces", "projects", "developer-tools", "community"],
  status: "early-access",
}));

app.setNotFoundHandler(async (_request, reply) => {
  return reply.code(404).send({
    error: "not_found",
    message: "The requested Velora API route does not exist.",
  });
});

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
