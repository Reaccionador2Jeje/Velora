import { createCipheriv, createDecipheriv, randomBytes, timingSafeEqual } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import type { Sql } from "postgres";
import { getAuthenticatedUser } from "./auth.js";

const SESSION_COOKIE = "velora_session";
const STATE_COOKIE = "velora_integration_state";
type Provider = "github" | "gitlab";

function providerOf(value: string): Provider | null {
  return value === "github" || value === "gitlab" ? value : null;
}

function config(provider: Provider) {
  const prefix = provider === "github" ? "GITHUB_REPO" : "GITLAB";
  const clientId = process.env[prefix + "_CLIENT_ID"];
  const clientSecret = process.env[prefix + "_CLIENT_SECRET"];
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

function baseUrl(request: FastifyRequest) {
  return (process.env.VELORA_PUBLIC_URL || process.env.WEB_ORIGIN?.split(",")[0]?.trim()
    || request.protocol + "://" + request.headers.host).replace(/\/$/, "");
}

function callbackUrl(request: FastifyRequest, provider: Provider) {
  return baseUrl(request) + "/api/v1/integrations/" + provider + "/callback";
}

function encryptionKey(): Buffer {
  const value = process.env.INTEGRATION_TOKEN_ENCRYPTION_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(value)) throw new Error("INTEGRATION_TOKEN_ENCRYPTION_KEY must be a 32-byte hex key.");
  return Buffer.from(value, "hex");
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
  return { path: "/api/v1/integrations", httpOnly: true, secure, sameSite: "lax" as const, maxAge: 600 };
}

function stateMatches(expected: string | undefined, actual: string | undefined) {
  if (!expected || !actual) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(actual);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function providerFetch<T>(url: string, token: string, provider: Provider): Promise<T> {
  const response = await fetch(url, {
    headers: provider === "github"
      ? { authorization: "Bearer " + token, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28" }
      : { authorization: "Bearer " + token },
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
    const url = provider === "github"
      ? new URL("https://github.com/login/oauth/authorize")
      : new URL("https://gitlab.com/oauth/authorize");
    url.searchParams.set("client_id", credentials.clientId);
    url.searchParams.set("redirect_uri", callbackUrl(request, provider));
    url.searchParams.set("response_type", "code");
    url.searchParams.set("state", state);
    url.searchParams.set("scope", provider === "github" ? "repo read:user" : "read_user read_repository write_repository");
    return reply.redirect(url.toString());
  });

  app.get<{ Params: { provider: string }; Querystring: { code?: string; state?: string; error?: string } }>(
    "/api/v1/integrations/:provider/callback", async (request, reply) => {
      const provider = providerOf(request.params.provider);
      if (!provider) return reply.code(404).send({ error: "provider_not_supported" });
      const state = request.cookies[STATE_COOKIE];
      reply.clearCookie(STATE_COOKIE, stateCookieOptions(secureCookies));
      const user = await getAuthenticatedUser(db, request.cookies[SESSION_COOKIE]);
      if (!user) return reply.redirect(baseUrl(request) + "/?integration=sign_in_required");
      if (!stateMatches(state, request.query.state) || request.query.error || !request.query.code) {
        return reply.redirect(baseUrl(request) + "/?integration=authorization_failed");
      }

      try {
        const credentials = config(provider);
        if (!credentials) throw new Error("provider_not_configured");
        const redirectUri = callbackUrl(request, provider);
        let accessToken = "";
        let providerUserId = "";
        let username = "";

        if (provider === "github") {
          const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
            method: "POST",
            headers: { accept: "application/json", "content-type": "application/json" },
            body: JSON.stringify({
              client_id: credentials.clientId, client_secret: credentials.clientSecret,
              code: request.query.code, redirect_uri: redirectUri,
            }),
            signal: AbortSignal.timeout(15_000),
          });
          const token = await tokenResponse.json() as { access_token?: string; error?: string };
          if (!tokenResponse.ok || !token.access_token) throw new Error(token.error || "github_token_exchange_failed");
          accessToken = token.access_token;
          const profile = await providerFetch<{ id: number; login: string }>("https://api.github.com/user", accessToken, provider);
          providerUserId = String(profile.id);
          username = profile.login;
        } else {
          const tokenResponse = await fetch("https://gitlab.com/oauth/token", {
            method: "POST",
            headers: { "content-type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({
              client_id: credentials.clientId, client_secret: credentials.clientSecret,
              code: request.query.code, redirect_uri: redirectUri, grant_type: "authorization_code",
            }),
            signal: AbortSignal.timeout(15_000),
          });
          const token = await tokenResponse.json() as { access_token?: string; error?: string };
          if (!tokenResponse.ok || !token.access_token) throw new Error(token.error || "gitlab_token_exchange_failed");
          accessToken = token.access_token;
          const profile = await providerFetch<{ id: number; username: string }>("https://gitlab.com/api/v4/user", accessToken, provider);
          providerUserId = String(profile.id);
          username = profile.username;
        }

        await db`
          INSERT INTO connected_repositories (user_id, provider, provider_user_id, username, access_token_encrypted)
          VALUES (${user.id}, ${provider}, ${providerUserId}, ${username}, ${encryptToken(accessToken)})
          ON CONFLICT (user_id, provider) DO UPDATE SET
            provider_user_id = EXCLUDED.provider_user_id,
            username = EXCLUDED.username,
            access_token_encrypted = EXCLUDED.access_token_encrypted,
            connected_at = now(),
            updated_at = now()
        `;
        return reply.redirect(baseUrl(request) + "/?integration=connected");
      } catch (error) {
        request.log.error({ err: error, provider }, "Repository provider connection failed");
        return reply.redirect(baseUrl(request) + "/?integration=connection_failed");
      }
    },
  );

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
      if (provider === "github") {
        const repos = await providerFetch<Array<{ id: number; full_name: string; html_url: string; private: boolean; default_branch: string; permissions?: { push?: boolean } }>>(
          "https://api.github.com/user/repos?sort=updated&per_page=100&affiliation=owner,collaborator,organization_member", token, provider);
        return { repositories: repos.map((repo) => ({
          id: String(repo.id), name: repo.full_name, url: repo.html_url,
          private: repo.private, defaultBranch: repo.default_branch,
          canWrite: Boolean(repo.permissions?.push), provider,
        })) };
      }
      const repos = await providerFetch<Array<{ id: number; path_with_namespace: string; web_url: string; visibility: string; default_branch: string | null; permissions?: { project_access?: { access_level?: number }; group_access?: { access_level?: number } } }>>(
        "https://gitlab.com/api/v4/projects?membership=true&order_by=last_activity_at&per_page=100", token, provider);
      return { repositories: repos.map((repo) => ({
        id: String(repo.id), name: repo.path_with_namespace, url: repo.web_url,
        private: repo.visibility !== "public", defaultBranch: repo.default_branch,
        canWrite: Math.max(repo.permissions?.project_access?.access_level ?? 0, repo.permissions?.group_access?.access_level ?? 0) >= 30,
        provider,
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
