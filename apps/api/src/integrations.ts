import { createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Sql } from "postgres";
import { getAuthenticatedUser } from "./auth.js";

const SESSION_COOKIE = "velora_session";
const STATE_COOKIE = "velora_oauth_state";
const INTENT_COOKIE = "velora_oauth_intent";
type Provider = "github";

function providerOf(value: string): Provider | null {
  return value === "github" ? value : null;
}

function config(provider: Provider) {
  const prefix = "VELORA_GITHUB";
  const clientId = process.env[prefix + "_CLIENT_ID"];
  const clientSecret = process.env[prefix + "_CLIENT_SECRET"];
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

function baseUrl(request: FastifyRequest) {
  return (process.env.VELORA_PUBLIC_URL || process.env.WEB_ORIGIN?.split(",")[0]?.trim()
    || request.protocol + "://" + request.headers.host).replace(/\/$/, "");
}

function callbackUrl(request: FastifyRequest, provider: Provider) {
  return baseUrl(request) + "/api/v1/auth/oauth/" + provider + "/callback";
}

function encryptionKey(): Buffer {
  const configured = process.env.INTEGRATION_TOKEN_ENCRYPTION_KEY;
  if (configured && /^[a-f0-9]{64}$/i.test(configured)) return Buffer.from(configured, "hex");
  // Local development fallback; production runtime creates and persists this key automatically.
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) throw new Error("Velora could not initialize its integration encryption key.");
  return Buffer.from(hkdfSync("sha256", databaseUrl, "velora-integrations-v1", "connected-provider-tokens", 32));
}

function encryptToken(token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64url")).join(".");
}

function decryptToken(value: string): string {
  const [ivText, tagText, dataText] = value.split(".");
  if (!ivText || !tagText || !dataText) throw new Error("Stored integration token is invalid.");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivText, "base64url"));
  decipher.setAuthTag(Buffer.from(tagText, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(dataText, "base64url")), decipher.final()]).toString("utf8");
}

function stateCookieOptions(secure: boolean) {
  return { path: "/api/v1/auth/oauth", httpOnly: true, secure, sameSite: "lax" as const, maxAge: 600 };
}

async function providerFetch<T>(url: string, token: string, provider: Provider): Promise<T> {
  const response = await fetch(url, {
    headers: { authorization: "Bearer " + token, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(provider + "_api_http_" + response.status);
  return await response.json() as T;
}

export async function registerIntegrationRoutes(app: FastifyInstance, db: Sql, secureCookies: boolean) {
  app.get<{ Params: { provider: string } }>("/api/v1/integrations/:provider/connect", async (request, reply) => {
    const provider = providerOf(request.params.provider);
    if (!provider) return reply.code(404).send({ error: "provider_not_supported" });
    const user = await getAuthenticatedUser(db, request.cookies[SESSION_COOKIE]);
    if (!user) return reply.code(401).send({ error: "not_authenticated" });
    const credentials = config(provider);
    if (!credentials) return reply.redirect(baseUrl(request) + "/?integration=not_configured");
    const state = randomBytes(32).toString("base64url");
    reply.setCookie(STATE_COOKIE, state, stateCookieOptions(secureCookies));
    reply.setCookie(INTENT_COOKIE, "integration", stateCookieOptions(secureCookies));
    const url = new URL("https://github.com/login/oauth/authorize");
    url.searchParams.set("client_id", credentials.clientId);
    url.searchParams.set("redirect_uri", callbackUrl(request, provider));
    url.searchParams.set("response_type", "code");
    url.searchParams.set("state", state);
    url.searchParams.set("scope", "repo read:user user:email");
    return reply.redirect(url.toString());
  });

  app.get("/api/v1/integrations", async (request, reply) => {
    const user = await getAuthenticatedUser(db, request.cookies[SESSION_COOKIE]);
    if (!user) return reply.code(401).send({ error: "not_authenticated" });
    const rows = await db`
      SELECT provider, username, connected_at, updated_at
      FROM connected_repositories WHERE user_id = ${user.id}
      ORDER BY provider
    ` as { provider: Provider; username: string; connected_at: Date; updated_at: Date }[];
    return { integrations: rows.map((row) => ({
      provider: row.provider, username: row.username,
      connectedAt: row.connected_at, updatedAt: row.updated_at,
    })) };
  });

  app.get<{ Params: { provider: string } }>("/api/v1/integrations/:provider/repositories", async (request, reply) => {
    const provider = providerOf(request.params.provider);
    if (!provider) return reply.code(404).send({ error: "provider_not_supported" });
    const user = await getAuthenticatedUser(db, request.cookies[SESSION_COOKIE]);
    if (!user) return reply.code(401).send({ error: "not_authenticated" });
    const rows = await db`
      SELECT access_token_encrypted FROM connected_repositories
      WHERE user_id = ${user.id} AND provider = ${provider} LIMIT 1
    ` as { access_token_encrypted: string }[];
    if (!rows[0]) return reply.code(404).send({ error: "provider_not_connected" });
    try {
      const token = decryptToken(rows[0].access_token_encrypted);
      const repos = await providerFetch<Array<{ id: number; full_name: string; html_url: string; private: boolean; default_branch: string; permissions?: { push?: boolean } }>>(
        "https://api.github.com/user/repos?sort=updated&per_page=100&affiliation=owner,collaborator,organization_member", token, provider);
      return { repositories: repos.map((repo) => ({
        id: String(repo.id), name: repo.full_name, url: repo.html_url,
        private: repo.private, defaultBranch: repo.default_branch,
        canWrite: Boolean(repo.permissions?.push), provider,
      })) };
    } catch (error) {
      request.log.error({ err: error, provider }, "Could not list connected repositories");
      return reply.code(502).send({ error: "repository_provider_unavailable" });
    }
  });

  app.delete<{ Params: { provider: string } }>("/api/v1/integrations/:provider", async (request, reply) => {
    const provider = providerOf(request.params.provider);
    if (!provider) return reply.code(404).send({ error: "provider_not_supported" });
    const user = await getAuthenticatedUser(db, request.cookies[SESSION_COOKIE]);
    if (!user) return reply.code(401).send({ error: "not_authenticated" });
    await db`DELETE FROM connected_repositories WHERE user_id = ${user.id} AND provider = ${provider}`;
    return { success: true };
  });
}
