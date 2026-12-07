import { createApp } from "./app.js";

const { app } = await createApp();
await app.ready();

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();
    const hasBody = !["GET", "HEAD"].includes(method);
    const payload = hasBody
      ? Buffer.from(await request.arrayBuffer()).toString("utf8")
      : undefined;

    // Fastify inject receives a fully buffered payload, not the original
    // streamed HTTP request. Do not forward framing headers from that stream:
    // the original Content-Length may no longer match the buffered payload.
    const headers = new Headers(request.headers);
    headers.delete("content-length");
    headers.delete("transfer-encoding");
    headers.delete("host");
    headers.delete("connection");

    const result = await app.inject({
      method,
      url: url.pathname + url.search,
      headers: Object.fromEntries(headers.entries()),
      payload,
    });

    const responseHeaders = new Headers();
    for (const [name, value] of Object.entries(result.headers)) {
      if (value === undefined) continue;
      if (Array.isArray(value)) {
        for (const item of value) responseHeaders.append(name, item);
      } else {
        responseHeaders.set(name, String(value));
      }
    }

    const body = [204, 304].includes(result.statusCode)
      ? null
      : new Uint8Array(result.rawPayload);
    return new Response(body, { status: result.statusCode, headers: responseHeaders });
  },
};
