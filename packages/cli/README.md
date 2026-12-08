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