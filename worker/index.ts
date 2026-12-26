import { handleApi } from './api.ts';
import { error, withHeaders } from './http.ts';
import { handleMcp } from './mcp.ts';

interface Env {
  ASSETS: Fetcher;
  RATE_LIMIT?: RateLimit;
}

/** One IPv6 customer gets at least a /64 (the first four groups), so all its addresses count as one caller. */
export function callerKey(ip: string): string {
  if (!ip.includes(':')) return ip;
  const [head = [], tail = []] = ip.split('::').map((part) => part.split(':').filter(Boolean));
  const zeros = Array<string>(Math.max(0, 8 - head.length - tail.length)).fill('0');
  return [...head, ...zeros, ...tail].slice(0, 4).join(':');
}

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const isMcp = url.pathname === '/mcp';
  if (!isMcp && !url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
  if (request.method === 'OPTIONS') return withHeaders(new Response(null, { status: 204 }));

  if (env.RATE_LIMIT) {
    const key = callerKey(request.headers.get('cf-connecting-ip') ?? 'unknown');
    const { success } = await env.RATE_LIMIT.limit({ key });
    if (!success) {
      return withHeaders(
        error(429, 'Too many requests.', 'Wait a minute, or download the whole catalog from /catalog.json.', {
          'retry-after': '60',
        }),
      );
    }
  }

  if (isMcp) {
    // People who paste the address into a browser get the guide instead of a protocol error.
    if (request.method === 'GET' && request.headers.get('accept')?.includes('text/html')) {
      return Response.redirect(`${url.origin}/agents`, 302);
    }
    return withHeaders(await handleMcp(request, url.origin));
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return withHeaders(error(405, 'The API is read-only.', undefined, { allow: 'GET, HEAD, OPTIONS' }));
  }
  return withHeaders(handleApi(url));
}

export default {
  async fetch(request, env) {
    try {
      return await route(request, env);
    } catch (problem) {
      console.error(problem);
      return withHeaders(error(500, 'Something went wrong on our side.'));
    }
  },
} satisfies ExportedHandler<Env>;
