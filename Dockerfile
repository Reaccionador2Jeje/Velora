FROM node:22-bookworm-slim

ENV NODE_ENV=production \
    PORT=8787 \
    HOST=0.0.0.0 \
    HOME=/var/lib/velora/home \
    VELORA_WORKSPACE_ROOT=/var/lib/velora/workspaces \
    OPENCODE_SERVER_URL=http://127.0.0.1:4096

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY apps/cli/package.json apps/cli/package.json

RUN npm ci \
    && npm install --global @opencode/cli@2.4.5

COPY . .

RUN npm run build --workspace @velora/api \
    && npm prune --omit=dev \
    && mkdir -p /var/lib/velora/home /var/lib/velora/workspaces \
    && chown -R node:node /var/lib/velora

USER node

EXPOSE 8787

ENTRYPOINT ["bash", "/app/infra/runtime-entrypoint.sh"]
