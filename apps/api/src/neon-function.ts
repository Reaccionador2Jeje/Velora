import { createApp } from "./app.js";

const { app } = await createApp();
await app.ready();

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();
    const payload = ["GET", "HEAD"].includes(method)
      ? undefined
      : new Uint8Array(await request.arrayBuffer());

    const result = await app.inject({
      method,
      url: url.pathname + url.search,
      headers: Object.fromEntries(request.headers.entries()),
      payload,
    });

    const headers = new Headers();
    for (const [name, value] of Object.entries(result.headers)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) {
        for (const item of value) headers.append(name, item);
      } else {
        headers.set(name, String(value));
      }
    }

    const body = [204, 304].includes(result.statusCode)
      ? null
      : new Uint8Array(result.rawPayload);
    return new Response(body, { status: result.statusCode, headers });
  },
};
