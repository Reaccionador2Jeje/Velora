# Velora

**Create. Collaborate. Grow.**

Velora is an independent digital workspace for people who build things: developers, creators, students, teams and communities. It is built by AtDev, but it is not limited to AtDev products or accounts.

## Current release

**0.3.0 — Cloud projects**

- Responsive workspace dashboard and project management UI.
- Independent Velora registration and sign-in API.
- User records and revocable sessions stored in a dedicated Neon PostgreSQL project.
- Argon2id password hashing; random session tokens are stored only as SHA-256 hashes.
- HttpOnly, SameSite=Lax session cookies and rate-limited authentication endpoints.
- Account-owned cloud projects stored in Neon, with owner-scoped list, create, status update and delete endpoints.
- Automated type-checking, tests and production builds through GitHub Actions.

Accounts and personal cloud projects are implemented. Signing in loads the account's projects from Neon; guests can still use a temporary browser-local workspace. Email verification, password recovery, shared team spaces and real-time collaboration are not enabled yet.

## Repository structure

```text
apps/
  api/       Fastify HTTP API and authentication
  web/       React + TypeScript application
packages/    Shared packages
database/
  migrations/ PostgreSQL schema
.github/
  workflows/ci.yml
```

## Requirements

- Node.js 20 or newer
- npm 10 or newer
- A Neon PostgreSQL database

## Run locally

Install dependencies from the repository root:

```bash
npm install
```

Copy `apps/api/.env.example` to `apps/api/.env` and set `DATABASE_URL` to the connection string from the dedicated Velora Neon project. Never expose this value in frontend variables or commit it.

Start the web application:

```bash
npm run dev
```

Start the API in a second terminal:

```bash
npm run dev:api
```

The web app runs at `http://localhost:5173`. The API listens on `http://localhost:8787` by default.

## Cloudflare Pages

The React frontend is connected to the Cloudflare Pages project **velora**.

- Production URL: https://velora-54z.pages.dev
- Git repository: `Reaccionador2Jeje/Velora`
- Production branch: `main`
- Root directory: repository root
- Build command: `npm run build --workspace @velora/web`
- Output directory: `apps/web/dist`
- Node.js build version: `20`

The SPA fallback is defined in `apps/web/public/_redirects`. Pages hosts the web frontend; the Fastify API remains a separate Node.js service and must be deployed separately. Set `VITE_API_URL` to that API's HTTPS origin at Pages build time, and configure the API's `WEB_ORIGIN` to include the Pages production URL. Do not put `DATABASE_URL` in Pages build variables or frontend code.

## Project API

- `GET /api/v1/projects` — list the signed-in user's projects.
- `POST /api/v1/projects` — create a project for the signed-in user.
- `PATCH /api/v1/projects/:id` — update a project status (owner only).
- `DELETE /api/v1/projects/:id` — delete a project (owner only).

Project queries are always scoped to the authenticated account.

## Authentication API

- `POST /api/v1/auth/register` — create an account (email, displayName, password).
- `POST /api/v1/auth/login` — start a session.
- `GET /api/v1/auth/me` — get the signed-in user.
- `POST /api/v1/auth/logout` — revoke the current session.

Passwords must be 12–128 characters. Authentication endpoints are rate limited. Session tokens are random, HttpOnly cookies; only their SHA-256 hashes are stored in PostgreSQL. Passwords are hashed with Argon2id.

## Database

The schema is in `database/migrations/001_accounts.sql` and is already applied to the dedicated Neon project named **Velora**. The separate AtDev Accounts database is not used.

## Configuration

- `DATABASE_URL` — private Neon PostgreSQL connection string (required).
- `PORT` — API port (default: `8787`).
- `HOST` — bind address (default: `0.0.0.0`).
- `WEB_ORIGIN` — comma-separated allowed web origins.
- `NODE_ENV` — set to `production` to enable Secure cookies.
- `DB_POOL_MAX` — maximum API database connections (default: `5`).

## Quality checks

```bash
npm run typecheck
npm test
npm run build
```

## Product principles

- Useful to people who do not use AtDev products.
- Independent accounts and integrations; no mandatory AtDev identity.
- Privacy-conscious defaults and user-controlled data.
- Accessible core features and an open extension ecosystem.
- Honest release boundaries: planned features are not presented as available.

## License

MIT. See [LICENSE](./LICENSE).
