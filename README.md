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
- Per-user GitHub repository connections, with provider tokens encrypted at rest by the API and repository listing endpoints for authorized OpenCode workflows.
- OpenCode sessions are associated with owner-scoped Velora projects and persisted in Neon.
- Automated type-checking, tests and production builds through GitHub Actions.

Accounts and personal cloud projects are implemented. Signing in loads the account's projects from Neon; guests can still use a temporary browser-local workspace. GitHub and Google OAuth sign-in are supported when their provider credentials are configured. GitHub repository access is a separate, explicit connection managed per Velora user. Existing email/password accounts are not silently merged with OAuth identities; linking providers from account settings is a separate future feature. Email verification, password recovery, shared team spaces and real-time collaboration are not enabled yet.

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

## Project API

- `GET /api/v1/projects` — list the signed-in user's projects.
- `POST /api/v1/projects` — create a project for the signed-in user.
- `PATCH /api/v1/projects/:id` — update a project status (owner only).
- `DELETE /api/v1/projects/:id` — delete a project (owner only).

Project queries are always scoped to the authenticated account.

## Velora CLI

The first CLI release can authenticate with an existing Velora account, list account-owned cloud project records, inspect repositories from the connected GitHub account, and clone a selected GitHub repository.

Build it from the repository root:

```bash
npm install
npm run cli
```

For local development, use `npm run cli:dev` to type-check the CLI. After building, run it with `node apps/cli/dist/index.js help`, or install/link the workspace package to use the `velora` command.

Commands:

- `velora login` — sign in and save a restricted local session file under `~/.config/velora/`.
- `velora projects` — list cloud project records in the signed-in account.
- `velora repos` — list repositories available through the connected GitHub integration.
- `velora clone owner/repository` — clone a repository available to that connected GitHub account.
- `velora whoami` and `velora logout` — inspect or remove the local CLI session.

Private Git repositories require a local Git credential helper (such as Git Credential Manager or `gh auth`). Velora does not return stored GitHub provider tokens to the CLI. Account project records currently contain project metadata; cloning source code is performed from connected GitHub repositories.

The CLI uses the existing Velora API and current Neon-backed account service. Firebase configuration is a separate infrastructure migration and is not silently assumed or enabled by this CLI release.

## Authentication API

- `POST /api/v1/auth/register` — create an account (email, displayName, password).
- `POST /api/v1/auth/login` — start a session.
- `GET /api/v1/auth/me` — get the signed-in user.
- `POST /api/v1/auth/logout` — revoke the current session.

## Repository integrations

Repository connections are separate from Velora sign-in. A signed-in user explicitly authorizes GitHub; Velora stores provider access tokens encrypted with AES-256-GCM and never returns tokens to the browser.

- `GET /api/v1/integrations` — list connected providers (no credentials returned).
- `GET /api/v1/integrations/:provider/connect` — begin GitHub authorization.
- `GET /api/v1/integrations/:provider/callback` — OAuth callback.
- `GET /api/v1/integrations/:provider/repositories` — list repositories available to the connected account.
- `DELETE /api/v1/integrations/:provider` — disconnect a provider and delete its stored token.

Run `database/migrations/004_connected_repositories.sql` against the Velora Neon database before deploying the API. The API requires `INTEGRATION_TOKEN_ENCRYPTION_KEY`, a private 32-byte key encoded as 64 hexadecimal characters. Generate it in a trusted terminal with `openssl rand -hex 32`; store it only as a private Neon Function environment variable and keep a secure backup. Do not commit it or send it in chat.

Register these callback URLs in separate provider OAuth applications:

- GitHub: `https://velora-54z.pages.dev/api/v1/integrations/github/callback`

Configure `GITHUB_REPO_CLIENT_ID` and `GITHUB_REPO_CLIENT_SECRET` as private API runtime variables. GitHub requests `repo read:user`. For local development, register matching local callbacks using `http://localhost:8787` as the origin.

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
- `VELORA_PUBLIC_URL` — public Velora frontend URL used for OAuth completion redirects.
- `OAUTH_CALLBACK_BASE_URL` — optional OAuth callback origin override; use `http://localhost:8787` for local API development.
- `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` — GitHub OAuth App credentials.
- `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` — Google OAuth 2.0 Web client credentials.
- `GITHUB_REPO_CLIENT_ID` / `GITHUB_REPO_CLIENT_SECRET` — separate GitHub OAuth App for repository access.
- `INTEGRATION_TOKEN_ENCRYPTION_KEY` — private 32-byte AES-256-GCM key encoded as 64 hexadecimal characters.
- `VELORA_API_ORIGIN` — Pages Functions upstream API origin (Cloudflare Pages setting; not configured until the API is deployed).\n- `OPENCODE_SERVER_URL` — private OpenCode server URL reachable by the API.\n- `OPENCODE_PASSWORD` — OpenCode HTTP Basic authentication password.\n- `VELORA_WORKSPACE_ROOT` — shared persistent workspace root mounted into both API and OpenCode.

### GitHub and Google sign-in setup

Create a GitHub OAuth App and a Google OAuth 2.0 Web application client. Register these exact authorized callback URLs with the providers:

- `https://velora-54z.pages.dev/api/v1/auth/oauth/github/callback`
- `https://velora-54z.pages.dev/api/v1/auth/oauth/google/callback`

Set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET` as private environment variables in the Velora API runtime (Neon Function). Set `VELORA_PUBLIC_URL=https://velora-54z.pages.dev`. Never expose provider secrets in the web app or commit them. For local development, register separate local OAuth clients and set `OAUTH_CALLBACK_BASE_URL=http://localhost:8787`.

GitHub requests only `read:user user:email`; Google requests `openid email profile`. Velora stores the provider's stable account ID and verified email, not the provider access token. An OAuth email that already belongs to a password account is not silently merged.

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
