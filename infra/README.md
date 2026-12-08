# Velora persistent runtime

This container runs the Velora API and OpenCode in one isolated service.

- The API listens on port 8787.
- OpenCode listens only on `127.0.0.1:4096`; it is not exposed publicly.
- The entrypoint generates a fresh internal Basic Auth password at startup and shares it between the two processes. No OpenCode password needs to be added to the hosting dashboard.
- OpenCode state and project workspaces live under `/var/lib/velora`.

## Persistent deployment

When deploying the repository with the root `railway.json`, attach one persistent volume to the service at:

```text
/var/lib/velora
```

Keep the volume attached across deployments so project files and OpenCode session data survive restarts.

The service still needs the database and existing authentication environment already used by the Velora API. This runtime does not create or replace those credentials.

## Local container

Build with:

```sh
docker build -t velora-runtime .
```

Run with the same environment variables currently used by the API, plus a database connection:

```sh
docker run --rm -p 8787:8787 \
  -e DATABASE_URL \
  -v velora-data:/var/lib/velora \
  velora-runtime
```

Do not publish port 4096. It is intentionally loopback-only inside the container.
