# Velora CLI

The official terminal client for the Velora developer platform.

## Requirements

- Node.js 22 or newer
- Git installed for repository cloning
- A Velora account

## Install

```bash
npm install --global velora-atdev-cli
```

The installed executable is `velora`.

## Quick start

```bash
velora help
velora login
velora whoami
velora projects
velora repos
velora clone owner/repository
```

## Commands

| Command | Description |
| --- | --- |
| `velora login` | Sign in with your Velora email and password |
| `velora logout` | Remove the local CLI session |
| `velora whoami` | Show the active Velora account |
| `velora projects` | List cloud projects in your account |
| `velora repos` | List repositories connected to your Velora account |
| `velora clone owner/repository [folder]` | Clone a connected GitHub repository |
| `velora help` | Show command help |

Set `VELORA_API_URL` or pass `--api <url>` to use a different Velora API origin.

## Security

The CLI stores its session cookie in `~/.config/velora/config.json` with owner-only permissions (0600). Do not share this file. Private GitHub repository cloning uses your local Git credential helper; Velora does not print or expose stored provider tokens.

## Development

From the repository root:

```bash
npm install
npm run typecheck --workspace velora-atdev-cli
npm run build --workspace velora-atdev-cli
node apps/cli/dist/index.js help
```

Source: https://github.com/Reaccionador2Jeje/Velora/tree/main/apps/cli
