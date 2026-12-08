import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { Buffer } from "node:buffer";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import type { Sql } from "postgres";
import { applicationDefault, cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth as getFirebaseAuth } from "firebase-admin/auth";

const scrypt = promisify(scryptCallback) as (
  password: string | Buffer, salt: string | Buffer, keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

const COOKIE_NAME = "velora_session";
const OAUTH_STATE_COOKIE = "velora_oauth_state";
const SESSION_DAYS = 30;
const OAUTH_STATE_SECONDS = 600;
const SCRYPT_N = 16_384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;

type Provider = "github" | "google";
type UserRow = { id: string; email: string; display_name: string; password_hash: string; created_at: Date };
type PublicIdentity = { id: string; email: string; display_name: string };
type OAuthIdentity = PublicIdentity & { providerId: string };

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, KEY_LENGTH, {
    N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString("hex")}$${derived.toString("hex")}`;
}

async function verifyPassword(encoded: string, password: string): Promise<boolean> {
  const [scheme, n, r, p, saltHex, hashHex] = encoded.split("$");
  if (scheme !== "scrypt" || !n || !r || !p || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, "hex");
  if (expected.length !== KEY_LENGTH) return false;
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length, {
    N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024,
  });
  return timingSafeEqual(actual, expected);
}

function publicUser(user: UserRow) {
  return { id: user.id, email: user.email, displayName: user.display_name, createdAt: user.created_at };
}

function cookieOptions(secure: boolean) {
  return {
    path: "/", httpOnly: true, secure,
    sameSite: secure ? ("none" as const) : ("lax" as const),
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}

function stateCookieOptions(secure: boolean) {
  return { path: "/api/v1/auth/oauth", httpOnly: true, secure, sameSite: "lax" as const, maxAge: OAUTH_STATE_SECONDS };
}

function configuredProvider(provider: Provider) {
  const prefix = provider === "github" ? "VELORA_GITHUB" : "GOOGLE";
  const clientId = process.env[prefix + "_CLIENT_ID"];
  const clientSecret = process.env[prefix + "_CLIENT_SECRET"];
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

function publicBaseUrl(request: FastifyRequest) {
  const configured = process.env.VELORA_PUBLIC_URL || process.env.WEB_ORIGIN?.split(",")[0]?.trim();
  return (configured || request.protocol + "://" + request.headers.host).replace(/\/$/, "");
}

function callbackUrl(request: FastifyRequest, provider: Provider) {
  const base = (process.env.OAUTH_CALLBACK_BASE_URL || publicBaseUrl(request)).replace(/\/$/, "");
  return base + "/api/v1/auth/oauth/" + provider + "/callback";
}

function frontendRedirect(request: FastifyRequest, status: string) {
  return publicBaseUrl(request) + "/?auth=" + encodeURIComponent(status);
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(12_000) });
  if (!response.ok) throw new Error("OAuth provider returned HTTP " + response.status);
  return await response.json() as T;
}

async function getGithubIdentity(accessToken: string): Promise<OAuthIdentity> {
  const headers = {
    authorization: "Bearer " + accessToken,
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
  };
  const profile = await fetchJson<{ id: number; login: string; name: string | null }>("https://api.github.com/user", { headers });
  const emails = await fetchJson<{ email: string; primary: boolean; verified: boolean }[]>("https://api.github.com/user/emails", { headers });
  const email = emails.find((item) => item.primary && item.verified)?.email
    ?? emails.find((item) => item.verified)?.email;
  if (!email) throw new Error("github_email_not_verified");
  return {
    id: "", providerId: String(profile.id), email: email.toLowerCase(),
    display_name: (profile.name || profile.login || "GitHub user").trim().slice(0, 48) || "GitHub user",
  };
}

async function getGoogleIdentity(accessToken: string): Promise<OAuthIdentity> {
  const profile = await fetchJson<{ sub: string; email: string; email_verified: boolean; name?: string }>(
    "https://openidconnect.googleapis.com/v1/userinfo",
    { headers: { authorization: "Bearer " + accessToken } },
  );
  if (!profile.sub || !profile.email || !profile.email_verified) throw new Error("google_email_not_verified");
  return {
    id: "", providerId: profile.sub, email: profile.email.toLowerCase(),
    display_name: (profile.name || profile.email.split("@")[0] || "Google user").trim().slice(0, 48) || "Google user",
  };
}

async function exchangeCode(provider: Provider, code: string, request: FastifyRequest) {
  const config = configuredProvider(provider);
  if (!config) throw new Error(provider + "_oauth_not_configured");
  const redirectUri = callbackUrl(request, provider);

  if (provider === "github") {
    const token = await fetchJson<{ access_token?: string; error?: string }>("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ client_id: config.clientId, client_secret: config.clientSecret, code, redirect_uri: redirectUri }),
    });
    if (!token.access_token) throw new Error(token.error || "github_token_exchange_failed");
    return getGithubIdentity(token.access_token);
  }

  const token = await fetchJson<{ access_token?: string; error?: string }>("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code, client_id: config.clientId, client_secret: config.clientSecret,
      redirect_uri: redirectUri, grant_type: "authorization_code",
    }),
  });
  if (!token.access_token) throw new Error(token.error || "google_token_exchange_failed");
  return getGoogleIdentity(token.access_token);
}

function providerFrom(value: string): Provider | null {
  return value === "github" || value === "google" ? value : null;
}

function validState(expected: string | undefined, actual: string | undefined) {
  if (!expected || !actual) return false;
  const left = Buffer.from(expected);
  const right = Buffer.from(actual);
  return left.length === right.length && timingSafeEqual(left, right);
}

async function createSession(db: Sql, userId: string, reply: FastifyReply, secureCookies: boolean) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db`INSERT INTO user_sessions (user_id, token_hash, expires_at) VALUES (${userId}, ${hashToken(token)}, ${expiresAt})`;
  await db`DELETE FROM user_sessions WHERE expires_at < now()`;
  reply.setCookie(COOKIE_NAME, token, cookieOptions(secureCookies));
}

export async function getAuthenticatedUser(db: Sql, token: string | undefined) {
  if (!token) return null;
  const rows = await db.unsafe(
    "SELECT u.id, u.email, u.display_name FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now() LIMIT 1",
    [hashToken(token)],
  ) as { id: string; email: string; display_name: string }[];
  return rows[0] ?? null;
}


function firebaseAdminAuth() {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  if (!projectId) return null;
  const existing = getApps().find((item) => item.name === "velora-firebase-auth");
  if (existing) return getFirebaseAuth(existing);
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  const serviceAccount = serviceAccountJson ? JSON.parse(serviceAccountJson) as {
    project_id?: string; client_email?: string; private_key?: string;
  } : null;
  const credential = serviceAccount
    ? cert({ projectId: serviceAccount.project_id, clientEmail: serviceAccount.client_email, privateKey: serviceAccount.private_key })
    : applicationDefault();
  const app = initializeApp({ credential, projectId }, "velora-firebase-auth");
  return getFirebaseAuth(app);
}

function firebaseProvider(value: unknown): Provider | null {
  if (value === "github.com") return "github";
  if (value === "google.com") return "google";
  return null;
}

export async function registerAuthRoutes(app: FastifyInstance, db: Sql, secureCookies: boolean) {
  app.get<{ Params: { provider: string } }>("/api/v1/auth/oauth/:provider", {
    config: { rateLimit: { max: 20, timeWindow: "1 minute" } },
  }, async (request, reply) => {
    const provider = providerFrom(request.params.provider);
    if (!provider) return reply.code(404).send({ error: "oauth_provider_not_supported" });
    const config = configuredProvider(provider);
    if (!config) return reply.redirect(frontendRedirect(request, "oauth_not_configured"));
    const state = randomBytes(32).toString("base64url");
    reply.setCookie(OAUTH_STATE_COOKIE, state, stateCookieOptions(secureCookies));
    const url = provider === "github"
      ? new URL("https://github.com/login/oauth/authorize")
      : new URL("https://accounts.google.com/o/oauth2/v2/auth");
    url.searchParams.set("client_id", config.clientId);
    url.searchParams.set("redirect_uri", callbackUrl(request, provider));
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", provider === "github" ? "read:user user:email" : "openid email profile");
    url.searchParams.set("state", state);
    if (provider === "google") url.searchParams.set("prompt", "select_account");
    return reply.redirect(url.toString());
  });

  app.get<{ Params: { provider: string }; Querystring: { code?: string; state?: string; error?: string } }>(
    "/api/v1/auth/oauth/:provider/callback",
    async (request, reply) => {
      const provider = providerFrom(request.params.provider);
      if (!provider) return reply.code(404).send({ error: "oauth_provider_not_supported" });
      const state = request.cookies[OAUTH_STATE_COOKIE];
      reply.clearCookie(OAUTH_STATE_COOKIE, stateCookieOptions(secureCookies));
      if (!validState(state, request.query.state)) return reply.redirect(frontendRedirect(request, "oauth_state_invalid"));
      if (request.query.error) return reply.redirect(frontendRedirect(request, "oauth_cancelled"));
      if (!request.query.code) return reply.redirect(frontendRedirect(request, "oauth_code_missing"));

      try {
        const identity = await exchangeCode(provider, request.query.code, request);
        const linked = await db`
          SELECT u.id, u.email, u.display_name
          FROM oauth_accounts oa JOIN users u ON u.id = oa.user_id
          WHERE oa.provider = ${provider} AND oa.provider_user_id = ${identity.providerId}
          LIMIT 1
        ` as PublicIdentity[];
        let user = linked[0];

        if (!user) {
          const existing = await db`SELECT id FROM users WHERE email_normalized = ${identity.email} LIMIT 1` as { id: string }[];
          if (existing[0]) return reply.redirect(frontendRedirect(request, "oauth_account_exists"));
          const placeholderPassword = "oauth$disabled$" + randomBytes(32).toString("hex");
          const created = await db`
            INSERT INTO users (email, display_name, password_hash, email_verified_at)
            VALUES (${identity.email}, ${identity.display_name}, ${placeholderPassword}, now())
            RETURNING id, email, display_name
          ` as PublicIdentity[];
          user = created[0];
          await db`
            INSERT INTO oauth_accounts (user_id, provider, provider_user_id, provider_email)
            VALUES (${user.id}, ${provider}, ${identity.providerId}, ${identity.email})
          `;
        }

        await createSession(db, user.id, reply, secureCookies);
        return reply.redirect(frontendRedirect(request, "success"));
      } catch (error) {
        request.log.error({ err: error, provider }, "OAuth sign-in failed");
        return reply.redirect(frontendRedirect(request, "oauth_failed"));
      }
    },
  );


  app.post<{ Body: { idToken: string } }>("/api/v1/auth/firebase", {
    config: { rateLimit: { max: 10, timeWindow: "1 minute" } },
    schema: {
      body: {
        type: "object", additionalProperties: false,
        required: ["idToken"],
        properties: { idToken: { type: "string", minLength: 100, maxLength: 8192 } },
      },
    },
  }, async (request, reply) => {
    let admin;
    try {
      admin = firebaseAdminAuth();
    } catch (error) {
      request.log.error({ err: error }, "Firebase Admin initialization failed");
      return reply.code(503).send({ error: "firebase_auth_unavailable" });
    }
    if (!admin) return reply.code(503).send({ error: "firebase_auth_not_configured" });

    try {
      const decoded = await admin.verifyIdToken(request.body.idToken, true);
      const provider = firebaseProvider(decoded.firebase?.sign_in_provider);
      const email = decoded.email?.trim().toLowerCase();
      if (!provider || !email || decoded.email_verified !== true) {
        return reply.code(403).send({ error: "firebase_identity_not_eligible" });
      }

      const linked = await db`
        SELECT u.id, u.email, u.display_name
        FROM firebase_identities fi JOIN users u ON u.id = fi.user_id
        WHERE fi.firebase_uid = ${decoded.uid} LIMIT 1
      ` as PublicIdentity[];
      let user = linked[0];

      if (!user) {
        const existing = await db`SELECT id FROM users WHERE email_normalized = ${email} LIMIT 1` as { id: string }[];
        if (existing[0]) {
          return reply.code(409).send({
            error: "account_link_required",
            message: "This email already belongs to a Velora account. Sign in to that account before linking Firebase.",
          });
        }

        const displayName = (decoded.name || email.split("@")[0] || "Velora user").trim().slice(0, 48) || "Velora user";
        try {
          const created = await db`
            INSERT INTO users (email, display_name, password_hash, email_verified_at)
            VALUES (${email}, ${displayName}, ${"firebase$disabled$" + randomBytes(32).toString("hex")}, now())
            RETURNING id, email, display_name
          ` as PublicIdentity[];
          user = created[0];
          await db`
            INSERT INTO firebase_identities (firebase_uid, user_id, provider, provider_email)
            VALUES (${decoded.uid}, ${user.id}, ${provider}, ${email})
          `;
        } catch (error) {
          if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
            const raced = await db`
              SELECT u.id, u.email, u.display_name
              FROM firebase_identities fi JOIN users u ON u.id = fi.user_id
              WHERE fi.firebase_uid = ${decoded.uid} LIMIT 1
            ` as PublicIdentity[];
            if (raced[0]) user = raced[0];
            else throw error;
          } else {
            throw error;
          }
        }
      }

      await createSession(db, user.id, reply, secureCookies);
      return { user: { id: user.id, email: user.email, displayName: user.display_name } };
    } catch (error) {
      request.log.warn({ err: error }, "Firebase ID token verification failed");
      return reply.code(401).send({ error: "invalid_firebase_token" });
    }
  });

  app.post<{ Body: { email: string; password: string; displayName: string } }>(
    "/api/v1/auth/register",
    {
      config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
      schema: {
        body: {
          type: "object", additionalProperties: false,
          required: ["email", "password", "displayName"],
          properties: {
            email: { type: "string", minLength: 3, maxLength: 254, format: "email" },
            password: { type: "string", minLength: 12, maxLength: 128 },
            displayName: { type: "string", minLength: 2, maxLength: 48 },
          },
        },
      },
    },
    async (request, reply) => {
      const email = request.body.email.trim().toLowerCase();
      const displayName = request.body.displayName.trim();
      if (displayName.length < 2 || displayName.length > 48) {
        return reply.code(400).send({ error: "invalid_display_name", message: "Choose a name between 2 and 48 characters." });
      }

      const passwordHash = await hashPassword(request.body.password);
      let users: UserRow[];
      try {
        users = await db<UserRow[]>`
          INSERT INTO users (email, display_name, password_hash)
          VALUES (${email}, ${displayName}, ${passwordHash})
          RETURNING id, email, display_name, password_hash, created_at
        `;
      } catch (error) {
        if (typeof error === "object" && error !== null && "code" in error && error.code === "23505") {
          return reply.code(409).send({ error: "email_in_use", message: "An account with this email already exists." });
        }
        throw error;
      }

      await createSession(db, users[0].id, reply, secureCookies);
      return reply.code(201).send({ user: publicUser(users[0]) });
    },
  );

  app.post<{ Body: { email: string; password: string } }>(
    "/api/v1/auth/login",
    {
      config: { rateLimit: { max: 5, timeWindow: "1 minute" } },
      schema: {
        body: {
          type: "object", additionalProperties: false,
          required: ["email", "password"],
          properties: {
            email: { type: "string", minLength: 3, maxLength: 254, format: "email" },
            password: { type: "string", minLength: 1, maxLength: 128 },
          },
        },
      },
    },
    async (request, reply) => {
      const email = request.body.email.trim().toLowerCase();
      const users = await db<UserRow[]>`
        SELECT id, email, display_name, password_hash, created_at
        FROM users WHERE email_normalized = ${email} LIMIT 1
      `;
      const user = users[0];
      if (!user || !(await verifyPassword(user.password_hash, request.body.password))) {
        return reply.code(401).send({ error: "invalid_credentials", message: "Email or password is incorrect. OAuth-only accounts must use their provider." });
      }

      await createSession(db, user.id, reply, secureCookies);
      return { user: publicUser(user) };
    },
  );

  app.get("/api/v1/auth/me", async (request, reply) => {
    const token = request.cookies[COOKIE_NAME];
    if (!token) return reply.code(401).send({ error: "not_authenticated" });
    const rows = await db<UserRow[]>`
      SELECT u.id, u.email, u.display_name, u.password_hash, u.created_at
      FROM user_sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ${hashToken(token)} AND s.expires_at > now() LIMIT 1
    `;
    if (!rows[0]) {
      reply.clearCookie(COOKIE_NAME, cookieOptions(secureCookies));
      return reply.code(401).send({ error: "not_authenticated" });
    }
    return { user: publicUser(rows[0]) };
  });

  app.post("/api/v1/auth/logout", async (request, reply) => {
    const token = request.cookies[COOKIE_NAME];
    if (token) await db`DELETE FROM user_sessions WHERE token_hash = ${hashToken(token)}`;
    reply.clearCookie(COOKIE_NAME, cookieOptions(secureCookies));
    return reply.code(200).send({ success: true });
  });
}
