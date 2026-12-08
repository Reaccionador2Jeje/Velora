#!/usr/bin/env bash
set -Eeuo pipefail

mkdir -p "$HOME" "$VELORA_WORKSPACE_ROOT" "$HOME/.local/share/opencode" "$HOME/.config/opencode"
chmod 700 "$HOME" "$VELORA_WORKSPACE_ROOT"

# Keep generated encryption material on Velora's persistent data volume.
VELORA_DATA_ROOT="${VELORA_DATA_ROOT:-/var/lib/velora}"
mkdir -p "$VELORA_DATA_ROOT/secrets"
chmod 700 "$VELORA_DATA_ROOT" "$VELORA_DATA_ROOT/secrets"
node -e 'const fs=require("node:fs");const crypto=require("node:crypto");const path=process.argv[1];try{fs.writeFileSync(path,crypto.randomBytes(32).toString("hex"),{mode:0o600,flag:"wx"});}catch(error){if(error.code!=="EEXIST")throw error;}' "$VELORA_DATA_ROOT/secrets/integration-token.key"
export INTEGRATION_TOKEN_ENCRYPTION_KEY="$(cat "$VELORA_DATA_ROOT/secrets/integration-token.key")"

# Generate an internal-only credential automatically. It is shared by the
# API and OpenCode processes and is never configured in the hosting dashboard.
export OPENCODE_PASSWORD="${OPENCODE_PASSWORD:-$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("base64url"))')}"
export OPENCODE_SERVER_URL="${OPENCODE_SERVER_URL:-http://127.0.0.1:4096}"

opencode serve --hostname 127.0.0.1 --port 4096 &
OPENCODE_PID=$!
API_PID=""

cleanup() {
  if [[ -n "$API_PID" ]]; then kill "$API_PID" 2>/dev/null || true; fi
  kill "$OPENCODE_PID" 2>/dev/null || true
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

ready=0
for _ in $(seq 1 40); do
  if curl --silent --fail --user "opencode:$OPENCODE_PASSWORD" http://127.0.0.1:4096/api/info >/dev/null; then
    ready=1
    break
  fi
  if ! kill -0 "$OPENCODE_PID" 2>/dev/null; then
    echo "OpenCode exited before becoming ready." >&2
    exit 1
  fi
  sleep 1
done

if [[ "$ready" != "1" ]]; then
  echo "OpenCode did not become ready within 40 seconds." >&2
  exit 1
fi

npm run start --workspace @velora/api &
API_PID=$!

set +e
wait -n "$OPENCODE_PID" "$API_PID"
status=$?
set -e
exit "$status"
