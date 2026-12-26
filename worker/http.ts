/** The API is public and read-only and uses no cookies, so any website may call it. */
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, HEAD, POST, OPTIONS',
  'access-control-allow-headers':
    'content-type, accept, mcp-protocol-version, mcp-method, mcp-name, mcp-session-id, last-event-id',
  'access-control-expose-headers': 'mcp-protocol-version, retry-after',
  'access-control-max-age': '86400',
};

const SAFE = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'strict-transport-security': 'max-age=31536000',
};

export function withHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries({ ...CORS, ...SAFE })) headers.set(name, value);
  return new Response(response.body, { status: response.status, headers });
}

export function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(body, {
    status,
    headers: { 'cache-control': status === 200 ? 'public, max-age=3600' : 'no-store', ...headers },
  });
}

export function error(status: number, message: string, hint?: string, headers: Record<string, string> = {}): Response {
  return json({ error: { status, message, ...(hint && { hint }) } }, status, headers);
}
