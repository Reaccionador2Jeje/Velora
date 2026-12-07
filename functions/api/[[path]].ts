interface Env {
  VELORA_API_ORIGIN?: string;
}

const NATIVE_ORIGINS = new Set([
  "capacitor://localhost",
  "http://localhost",
  "https://localhost",
  "null",
]);

function corsHeaders(origin: string): Headers {
  const headers = new Headers();
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Credentials", "true");
  headers.set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type, Authorization");
  headers.set("Access-Control-Max-Age", "86400");
  headers.set("Vary", "Origin");
  return headers;
}

export async function onRequest(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  const incoming = new URL(context.request.url);
  const requestOrigin = context.request.headers.get("Origin");
  const isSameOrigin = requestOrigin === incoming.origin;
  const isNativeOrigin = requestOrigin !== null && NATIVE_ORIGINS.has(requestOrigin);

  if (requestOrigin && !isSameOrigin && !isNativeOrigin) {
    return Response.json({ error: "origin_not_allowed" }, { status: 403 });
  }

  if (context.request.method.toUpperCase() === "OPTIONS") {
    const headers = corsHeaders(requestOrigin || incoming.origin);
    return new Response(null, { status: 204, headers });
  }

  const origin = context.env.VELORA_API_ORIGIN;
  if (!origin) {
    return Response.json(
      { error: "api_not_configured", message: "Velora API is not configured yet." },
      { status: 503 },
    );
  }

  const upstreamUrl = new URL(incoming.pathname + incoming.search, origin);
  const method = context.request.method.toUpperCase();
  const headers = new Headers(context.request.headers);
  headers.delete("content-length");
  headers.delete("transfer-encoding");
  headers.delete("host");
  headers.delete("origin");

  const init: RequestInit = { method, headers, redirect: "manual" };
  if (method !== "GET" && method !== "HEAD") {
    const body = await context.request.text();
    if (body.length > 0 && !headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }
    init.body = body;
  }

  try {
    const upstream = await fetch(new Request(upstreamUrl, init));
    const responseHeaders = new Headers(upstream.headers);
    if (requestOrigin && !isSameOrigin) {
      for (const [key, value] of corsHeaders(requestOrigin)) responseHeaders.set(key, value);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error("Velora API proxy failed", error);
    return Response.json(
      { error: "api_proxy_failed", message: "Velora could not forward the request to its API." },
      { status: 502 },
    );
  }
}
