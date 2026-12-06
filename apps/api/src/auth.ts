import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { FastifyInstance } from "fastify";
import type { Sql } from "postgres";

const scrypt = promisify(scryptCallback) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

const COOKIE_NAME = "velora_session";
const SESSION_DAYS = 30;
const SCRYPT_N = 16_384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LENGTH = 64;

type UserRow = {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  created_at: Date;
};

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

export async function getAuthenticatedUser(db: Sql, token: string | undefined) {
  if (!token) return null;
  const rows = await db.unsafe(
    "SELECT u.id, u.email, u.display_name FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now() LIMIT 1",
    [hashToken(token)],
  ) as { id: string; email: string; display_name: string }[];
  return rows[0] ?? null;
}

export async function registerAuthRoutes(app: FastifyInstance, db: Sql, secureCookies: boolean) {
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

      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
      await db`INSERT INTO user_sessions (user_id, token_hash, expires_at) VALUES (${users[0].id}, ${hashToken(token)}, ${expiresAt})`;
      reply.setCookie(COOKIE_NAME, token, cookieOptions(secureCookies));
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
        return reply.code(401).send({ error: "invalid_credentials", message: "Email or password is incorrect." });
      }

      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
      await db`INSERT INTO user_sessions (user_id, token_hash, expires_at) VALUES (${user.id}, ${hashToken(token)}, ${expiresAt})`;
      await db`DELETE FROM user_sessions WHERE expires_at < now()`;
      reply.setCookie(COOKIE_NAME, token, cookieOptions(secureCookies));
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
