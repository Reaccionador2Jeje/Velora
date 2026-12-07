# Velora

**Create. Collaborate. Grow.**

Velora is an independent digital workspace for people who build things: developers, creators, students, teams and communities. It is built by AtDev, but it is not limited to AtDev products or accounts.

## Current release

**0.3.0 — Cloud projects and Velora Create foundation**

- Responsive workspace dashboard and project management UI.
- Independent Velora registration and sign-in API.
- User records, sessions and account-owned projects stored in a dedicated Neon PostgreSQL project.
- Passwords hashed with Node.js scrypt; random session tokens are stored only as SHA-256 hashes.
- HttpOnly session cookies, Secure in production, and rate-limited authentication endpoints.
- Owner-scoped cloud project list, create, status update and delete endpoints.
- Cloudflare Pages hosting for the web application, with a same-origin Pages Functions API proxy.
- Velora Create interface and authenticated API routes integrated with the official OpenCode TypeScript client.
- OpenCode sessions are associated with owner-scoped Velora projects and persisted in Neon.
- Automated type-checking, tests and production builds through GitHub Actions.

Accounts and personal cloud projects are implemented. Signing in loads the account's projects from Neon; guests can still use a temporary browser-local workspace. Email verification, password recovery, shared team spaces and real-time collaboration are not enabled yet.

## Repository structure

```text
apps/
  api/       Fastify HTTP API and authentication
  web/       React + TypeScript application
functions/
  api/        Same-origin proxy from Pages to Neon Functions
packages/     Shared packages
database/
  migrations/ PostgreSQL schema
.github/
  workflows/ CI and Neon Function bundle
```

## Requirements

- Node.js 22 or newer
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

The web app runs at `http://localhost:5173`. The API listens on `http://localhost:8787` by default. During local development, the web app uses that local API automatically.

## Production hosting

### Cloudflare Pages

- Project: `velora`
- Production URL: https://velora-54z.pages.dev
- Git repository: `Reaccionador2Jeje/Velora`
- Production branch: `main`
- Root directory: repository root
- Build command: `npm run build --workspace @velora/web`
- Output directory: `apps/web/dist`
- Node.js build version: `22`

The SPA fallback is defined in `apps/web/public/_redirects`. The Pages Function at `functions/api/[[path]].ts` proxies same-origin `/api/*` requests to the API, so browser session cookies remain on the Velora Pages origin.

### Neon Functions

The Fastify API is deployed as the Neon Function `veloraapi` on the Velora project's default branch. Neon injects the private `DATABASE_URL` automatically; it is not copied into Cloudflare or the frontend.

The GitHub Actions workflow `Build Neon Function bundle` bundles the API for Node.js 24. The deployment bundle is published as a workflow artifact and an encoded build branch so it can be deployed without adding a manually configured database secret.

Cloudflare Pages has the non-secret `VELORA_API_ORIGIN` variable configured for production and preview deployments. Do not put `DATABASE_URL` in Pages variables or frontend code.


## Cross-platform application builds

VELORA is packaged for the browser, desktop and Android from the shared React application:

- **Web/PWA:** installable browser app with a web manifest and service-worker app-shell cache.
- **Linux desktop:** Electron AppImage.
- **Windows desktop:** Electron NSIS installer.
- **Android:** Capacitor APK.

Every push to `main` or `feat/velora-game-engine-0.1`, and every manual workflow dispatch, runs `.github/workflows/velora-platform-release.yml`. When all platform jobs succeed, GitHub Actions creates a new prerelease named `VELORA Build <run>.<attempt>` with the web bundle, Linux AppImage, Windows installer and Android APK attached. Releases are intentionally never cleaned up by this workflow.

The generated Android project is built in CI, so the repository does not need to commit Gradle-generated files. The Android build currently produces a debug-signed APK for direct testing; production signing and store distribution are separate release-hardening steps.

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

Passwords must be 12–128 characters. Authentication endpoints are rate limited. Passwords use Node.js scrypt with a unique random salt. Session tokens are random, HttpOnly cookies; only their SHA-256 hashes are stored in PostgreSQL. Production cookies use Secure and SameSite=None so the Pages proxy can maintain the session.

## Database

The account schema is in `database/migrations/001_accounts.sql`. The `ai_sessions` ownership table is in `database/migrations/002_ai_sessions.sql` and has been applied to the dedicated Neon project named **Velora**. The existing `projects` table is also in that database. The separate AtDev Accounts database is not used.

## Configuration

- `DATABASE_URL` — private Neon PostgreSQL connection string (required by the API runtime).
- `PORT` — local API port (default: `8787`).
- `HOST` — local bind address (default: `0.0.0.0`).
- `WEB_ORIGIN` — comma-separated allowed web origins.
- `NODE_ENV` — set to `production` to enable Secure cookies.
- `DB_POOL_MAX` — maximum API database connections (default: `5`).
- `VELORA_API_ORIGIN` — Pages Functions upstream API origin (Cloudflare Pages setting; not configured until the API is deployed).\n- `OPENCODE_SERVER_URL` — private OpenCode server URL reachable by the API.\n- `OPENCODE_PASSWORD` — OpenCode HTTP Basic authentication password.\n- `VELORA_WORKSPACE_ROOT` — shared persistent workspace root mounted into both API and OpenCode.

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
