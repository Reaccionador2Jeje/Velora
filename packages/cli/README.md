# @velora/cli

Universal command-line toolkit for the Velora ecosystem. Its core is independent of any single engine; optional plugins and SDK packages connect the tools a project needs.

## Development install

    npm install
    npm run build --workspace @velora/cli
    node packages/cli/dist/index.js help

## Create projects

    velora create website my-site
    velora create game my-game
    velora create node my-tool
    velora create api my-service
    velora create library my-library
    velora create fullstack my-platform

## Project lifecycle

    velora init
    velora info
    velora doctor
    velora dev
    velora run
    velora build
    velora test
    velora lint

Lifecycle commands run the matching script in the nearest package.json and return its exit code.

## Package manager

    velora pkg install
    velora pkg add zod
    velora pkg add --dev typescript
    velora pkg remove zod
    velora pkg update
    velora pkg list
    velora pkg audit

Package operations use npm and the current project's package.json/lockfile. Package names are validated and arguments are passed without shell interpolation.

## SDK manager

    velora sdk list
    velora sdk info vite
    velora sdk add vite
    velora sdk add typescript --dev
    velora sdk remove vite

The built-in SDK catalog includes TypeScript, Vite, React, React DOM, Express, Fastify, Zod, Phaser and Playwright. SDK installation resolves through npm.

## Local plugins

Put trusted .mjs files in .velora/plugins/. Export a default object with activate({ root, registerCommand }); register commands with registerCommand(name, description, handler). Plugins are executable code, so only load plugins you trust.

Node.js 22+. Linux, macOS and Windows.

## Build system

```bash
velora build
velora build --list
velora build --target web
velora build --target mobile
```

Optional `.velora/build.json`:

```json
{
  "targets": {
    "web": { "script": "build:web", "description": "Web production bundle" },
    "mobile": { "script": "build:mobile", "description": "Mobile package" },
    "desktop": { "script": "build:desktop", "description": "Desktop package" }
  }
}
```

Each target maps to a script in the project's package.json; Velora reports and returns the actual script exit code.

## Deployment adapters

```bash
velora deploy providers
velora deploy
velora deploy vercel
velora deploy cloudflare
velora deploy railway
```

Configure `.velora/deploy.json` with a provider and an npm script. For example, provider `vercel` defaults to the `deploy:vercel` script. The CLI delegates to that project-owned script rather than embedding provider credentials or pretending a deployment succeeded. Store credentials in environment variables or your provider's secure secret manager.

## Cloud project status

```bash
velora cloud status
```

This reports local project/deployment configuration only; it does not claim to verify remote connectivity.

## Mobile and desktop SDKs

The SDK catalog includes Capacitor (mobile), Electron (desktop), and Tauri (desktop/mobile) alongside web, backend, testing and game SDKs. Install with `velora sdk add capacitor`, `velora sdk add electron`, or `velora sdk add tauri-api`.
