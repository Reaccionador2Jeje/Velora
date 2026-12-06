# Velora

**Create. Collaborate. Grow.**

Velora is an independent digital workspace for people who build things: developers, creators, students, teams and communities. It is built by AtDev, but it is not limited to AtDev products or accounts.

## Current release

**0.1.0 — Foundation**

The first implementation includes:
- A responsive workspace dashboard.
- Project creation, status changes and search.
- Local browser persistence for the first personal workspace.
- A small Fastify API with health and platform metadata endpoints.
- Automated type-checking, tests and production builds through GitHub Actions.

> This is an early foundation, not a finished collaboration service. Accounts, shared workspaces, invitations, synchronization and community publishing are planned for later releases and are not represented as working features yet.

## Repository structure

```text
apps/
  api/       Fastify HTTP API
  web/       React + TypeScript application
packages/    Shared packages (future modules)
modules/     Product domains (future modules)
.github/
  workflows/ci.yml
```

## Requirements

- Node.js 20 or newer
- npm 10 or newer

## Run locally

Install dependencies from the repository root:

```bash
npm install
```

Start the web application:

```bash
npm run dev
```

Start the API in a second terminal:

```bash
npm run dev:api
```

The web app runs at `http://localhost:5173`. The API listens on `http://localhost:8787` by default.

## API

- `GET /health` — service health and version.
- `GET /api/v1/platform` — public platform metadata.

Configuration:
- `PORT` — API port (default: `8787`).
- `HOST` — bind address (default: `0.0.0.0`).
- `WEB_ORIGIN` — comma-separated allowed web origins. When unset, CORS is permissive for local development.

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
