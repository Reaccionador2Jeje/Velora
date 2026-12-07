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
  const headers = new Headers(context.request.headers);

  // The Pages runtime may re-stream the incoming body. Forwarding the browser's
  // original Content-Length can then disagree with the bytes actually streamed.
  // Let fetch calculate the upstream length from the forwarded stream.
  headers.delete("content-length");
  headers.delete("transfer-encoding");
  headers.delete("host");

  const method = context.request.method.toUpperCase();
  const init: RequestInit = {
    method,
    headers,
    redirect: "manual",
  };
  if (method !== "GET" && method !== "HEAD") {
    init.body = context.request.body;
  }

  try {
    const upstreamRequest = new Request(upstreamUrl, init);
    return await fetch(upstreamRequest);
  } catch (error) {
    console.error("Velora API proxy failed", error);
    return Response.json(
      { error: "api_proxy_failed", message: "Velora could not forward the request to its API." },
      { status: 502 },
    );
  }
}
