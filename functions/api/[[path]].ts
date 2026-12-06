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
  const upstreamRequest = new Request(upstreamUrl, context.request);
  return fetch(upstreamRequest);
}
