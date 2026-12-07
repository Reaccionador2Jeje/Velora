interface Env {
  VELORA_API_ORIGIN?: string;
}

export async function onRequest(context: {
  request: Request;
  env: Env;
}): Promise<Response> {
  const origin = context.env.VELORA_API_ORIGIN;
  if (!origin) {
    return Response.json(
      { error: "api_not_configured", message: "Velora API is not configured yet." },
      { status: 503 },
    );
  }

  const incoming = new URL(context.request.url);
  const upstreamUrl = new URL(incoming.pathname + incoming.search, origin);
  const method = context.request.method.toUpperCase();
  const headers = new Headers(context.request.headers);
  headers.delete("content-length");
  headers.delete("transfer-encoding");
  headers.delete("host");

  const init: RequestInit = {
    method,
    headers,
    redirect: "manual",
  };
  if (method !== "GET" && method !== "HEAD") {
    const body = await context.request.text();
    if (body.length > 0 && !headers.has("content-type")) {
      headers.set("content-type", "application/json");
    }
    init.body = body;
  }

  try {
    return await fetch(new Request(upstreamUrl, init));
  } catch (error) {
    console.error("Velora API proxy failed", error);
    return Response.json(
      { error: "api_proxy_failed", message: "Velora could not forward the request to its API." },
      { status: 502 },
    );
  }
}
