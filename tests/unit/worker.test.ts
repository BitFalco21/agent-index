import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import worker, { callerKey } from '../../worker/index.ts';

const env = { ASSETS: { fetch: async () => new Response('asset') } };
const call = (path: string, init?: RequestInit) =>
  // The Worker only uses standard Request features, so Node's own class is enough here.
  (worker.fetch as unknown as (request: Request, env: unknown) => Promise<Response>)(
    new Request(`https://index.test${path}`, init),
    env,
  );

describe('API', () => {
  it('searches', async () => {
    const response = await call('/api/v1/tools?q=browser+automation&interface=mcp&limit=5');
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(response.headers.get('access-control-allow-origin')).toBe('*');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(body.tools).toHaveLength(5);
    expect(body.tools.every((tool: { interfaces: string[] }) => tool.interfaces.includes('mcp'))).toBe(true);
  });
  it('reports values it did not understand', async () => {
    expect((await (await call('/api/v1/tools?category=nope')).json()).ignored).toEqual(['category=nope']);
    expect((await (await call('/api/v1/tools?works_with=claude')).json()).ignored).toEqual(['works_with']);
  });
  it('keeps limits within bounds', async () => {
    expect((await (await call('/api/v1/tools?limit=99999')).json()).tools).toHaveLength(100);
    expect((await (await call('/api/v1/tools?limit=abc&offset=-1')).json()).tools).toHaveLength(20);
    expect((await (await call('/api/v1/tools?limit=')).json()).tools).toHaveLength(20);
  });
  it('returns one tool in any capitalization', async () => {
    expect((await (await call('/api/v1/tools/MICROSOFT/playwright-MCP')).json()).tool.repo).toBe('microsoft/playwright-mcp');
  });
  it('explains errors', async () => {
    expect((await call('/api/v1/tools/no/such-repo')).status).toBe(404);
    expect((await call('/api/v1/tools', { method: 'DELETE' })).status).toBe(405);
    expect((await (await call('/api/nope')).json()).error.hint).toContain('openapi');
  });
  it('answers quickly when a path is full of slashes', async () => {
    const started = performance.now();
    expect((await call(`/api${'/'.repeat(100_000)}x`)).status).toBe(404);
    expect(performance.now() - started).toBeLessThan(500);
    expect((await call('/api/v1/filters//')).status).toBe(200);
  });
  it('answers preflight requests', async () => {
    expect((await call('/mcp', { method: 'OPTIONS' })).status).toBe(204);
  });
  it('limits busy callers', async () => {
    const limited = { ...env, RATE_LIMIT: { limit: async () => ({ success: false }) } };
    const response = await (worker.fetch as unknown as (request: Request, env: unknown) => Promise<Response>)(
      new Request('https://index.test/api/v1/tools'),
      limited,
    );
    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('60');
  });
});

it.each([
  ['203.0.113.7', '203.0.113.7'],
  ['2001:db8:1:2:3:4:5:6', '2001:db8:1:2'],
  ['2001:db8:1:2::9', '2001:db8:1:2'],
  ['2001:db8::9', '2001:db8:0:0'],
  ['::1', '0:0:0:0'],
])('counts %s as caller %s', (ip, key) => expect(callerKey(ip)).toBe(key));

describe('MCP', () => {
  const client = new Client({ name: 'test', version: '1.0.0' });
  beforeAll(async () => {
    await client.connect(
      new StreamableHTTPClientTransport(new URL('https://index.test/mcp'), {
        fetch: async (input, init) => call(new URL(String(input)).pathname, init as RequestInit),
      }),
    );
  });
  afterAll(() => client.close());

  const use = async (name: string, args: Record<string, unknown>) =>
    (await client.callTool({ name, arguments: args })).structuredContent as {
      tools: { repo: string }[];
      next_offset: number | null;
      not_listed: string[];
    };

  it('offers three read-only tools', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((tool) => tool.name).sort()).toEqual(['get_tools', 'list_filters', 'search_tools']);
    expect(tools.every((tool) => tool.annotations?.readOnlyHint)).toBe(true);
  });
  it('searches with plain language and filters', async () => {
    const result = await use('search_tools', { query: 'automate a browser', interface: ['mcp'], limit: 3 });
    expect(result.tools).toHaveLength(3);
    expect(result.next_offset).toBe(3);
  });
  it('gets details from links and names, and reports what is missing', async () => {
    const result = await use('get_tools', { repos: ['https://github.com/microsoft/playwright-mcp', 'no/such-repo'] });
    expect(result.tools[0]?.repo).toBe('microsoft/playwright-mcp');
    expect(result.not_listed).toEqual(['no/such-repo']);
  });
  it('finds a repository from any of its links', async () => {
    const repos = [
      'https://github.com/microsoft/playwright-mcp/tree/main/docs',
      'github.com/Microsoft/Playwright-MCP?tab=readme-ov-file#install',
      'git@github.com:microsoft/playwright-mcp.git',
      'git+https://github.com/microsoft/playwright-mcp.git',
    ];
    const result = await use('get_tools', { repos });
    expect(result.not_listed).toEqual([]);
    expect(result.tools).toHaveLength(repos.length);
  });
  // A dropped filter would return the whole catalog and look like a real answer.
  it.each([{ category: ['nope'] }, { works: ['claude'] }, { minStars: 5000 }])('rejects invalid input: %o', async (input) => {
    const outcome = await client
      .callTool({ name: 'search_tools', arguments: input })
      .catch((error: unknown) => ({ isError: true, error }));
    expect(outcome.isError).toBe(true);
  });
  it('names filters the way search_tools accepts them', async () => {
    const { tools } = await client.listTools();
    const accepted = Object.keys(tools.find(({ name }) => name === 'search_tools')?.inputSchema.properties ?? {});
    const listed = (await client.callTool({ name: 'list_filters', arguments: {} })).structuredContent as Record<string, object>;
    for (const group of Object.values(listed)) for (const name of Object.keys(group)) expect(accepted).toContain(name);
  });
  it.each(['', ' \n', '\uFEFF'])('refuses a list of messages after %j', async (before) => {
    const response = await call('/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: `${before}${JSON.stringify([{ jsonrpc: '2.0', id: 1, method: 'ping' }])}`,
    });
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe(-32600);
  });
  it('refuses oversized requests', async () => {
    const response = await call('/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: { pad: 'x'.repeat(200_000) } }),
    });
    expect(response.status).toBe(413);
  });
});
