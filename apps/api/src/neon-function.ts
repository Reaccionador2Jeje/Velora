import { createApp } from "./app.js";

const { app } = await createApp();
await app.ready();

type InjectedResponse = {
  statusCode: number;
  headers: Record<string, string | string[] | undefined>;
  rawPayload: Uint8Array;
};

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();
    const hasBody = !["GET", "HEAD"].includes(method);
    const rawBody = hasBody ? await request.text() : "";
    const headers = new Headers(request.headers);

    headers.delete("content-length");
    headers.delete("transfer-encoding");
    headers.delete("host");
    headers.delete("connection");

    let payload: string | object | undefined;
    if (rawBody.length > 0) {
      headers.set("content-type", "application/json");
      try {
        payload = JSON.parse(rawBody) as object;
      } catch {
        payload = rawBody;
      }
    }

    const result = await (app.inject({
      method,
      url: url.pathname + url.search,
      headers: Object.fromEntries(headers.entries()),
      payload,
    }) as unknown as Promise<InjectedResponse>);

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
