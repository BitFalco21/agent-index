import { createMcpHandler, InMemoryTransport, McpServer, preloadSchemas } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { DATA_NOTICE, filterGuide, toDetails, toSummary } from '../src/lib/present.ts';
import { EMPTY_FILTERS, MAX_QUERY_LENGTH } from '../src/lib/search.ts';
import { ACTIVITIES, CATEGORIES, INTERFACES, keysOf, LICENSE_KINDS, SORTS, WORKS_WITH } from '../src/lib/taxonomy.ts';
import { collectedAt, findTool, index } from './catalog.ts';
import { json } from './http.ts';

const keys = <T extends object>(vocabulary: T) => z.enum(keysOf(vocabulary) as [keyof T & string, ...(keyof T & string)[]]);
const some = <T extends object>(vocabulary: T, about: string) =>
  z.array(keys(vocabulary)).max(20).default([]).describe(`${about} Matches any of the given values.`);

// Strict, so that a misspelled filter is reported instead of quietly returning the whole catalog.
const searchInput = z.strictObject({
  query: z
    .string()
    .max(MAX_QUERY_LENGTH)
    .default('')
    .describe(
      'One need, in two to four plain words, such as "scrape websites" or "postgres". Not a whole sentence. Leave empty to browse.',
    ),
  category: some(CATEGORIES, 'What the tool is for.'),
  interface: some(INTERFACES, 'How an agent reaches it.'),
  works_with: some(
    WORKS_WITH,
    'Clients, models or frameworks the project mentions. Many compatible projects mention none, so prefer the query.',
  ),
  language: z
    .array(z.string().max(40))
    .max(20)
    .default([])
    .describe('Programming languages, named as on GitHub, such as "TypeScript".'),
  license: some(LICENSE_KINDS, 'License family.'),
  activity: some(ACTIVITIES, 'How recently code was pushed.'),
  min_stars: z.number().int().min(0).default(0),
  sort: keys(SORTS)
    .default('relevance')
    .describe('Keep relevance when you give a query. The others also put weak matches first.'),
  limit: z.number().int().min(1).max(50).default(10),
  offset: z.number().int().min(0).max(10_000).default(0),
});

const asInput = <T>({ works, ...rest }: { works: T } & Record<string, unknown>) => ({ ...rest, works_with: works });

const allCounts = index.facets(EMPTY_FILTERS);

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

function result(data: Record<string, unknown>) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(data) }], structuredContent: data };
}

function createServer(origin: string): McpServer {
  const server = new McpServer(
    { name: 'agent-index', title: 'Agent Index', version: '1.0.0', websiteUrl: origin },
    {
      instructions: `Find open-source tools for AI agents. This server only gives information and cannot vouch for any project. To equip a project, first look at what it is built with and list what it needs, such as querying its database, testing its pages or remembering past work. Then call search_tools once per need, with two to four plain words, and add a category when the words are broad. If the best results miss the point, search again with other words. Prefer active, well-known projects that fit the project's language and license. Call get_tools to compare finalists and for the install commands their README gives, and tell the user why each one fits. ${DATA_NOTICE}`,
    },
  );

  server.registerTool(
    'search_tools',
    {
      title: 'Search tools',
      description:
        'Search open-source tools that agents can use: MCP servers, frameworks, skills, browsers, sandboxes, memory and more. Search one need at a time. Returns short summaries, best match first.',
      inputSchema: searchInput,
      annotations: readOnly,
    },
    async (input) => {
      const { total, items, exact } = index.search(
        {
          q: input.query.trim(),
          category: input.category,
          interface: input.interface,
          works: input.works_with,
          language: input.language,
          license: input.license,
          activity: input.activity,
          minStars: input.min_stars,
          sort: input.sort,
        },
        input.offset,
        input.limit,
      );
      const end = input.offset + items.length;
      return result({
        total,
        next_offset: end < total ? end : null,
        matched_every_word: exact,
        collected_at: collectedAt,
        notice: DATA_NOTICE,
        tools: items.map((tool) => toSummary(tool, collectedAt, origin)),
      });
    },
  );

  server.registerTool(
    'get_tools',
    {
      title: 'Get tool details',
      description:
        'Full details for one to five repositories, side by side: install commands, license, release, topics and compatibility.',
      inputSchema: z.strictObject({
        repos: z.array(z.string().max(250)).min(1).max(5).describe('Repositories as "owner/name" or GitHub links.'),
      }),
      annotations: readOnly,
    },
    async ({ repos }) => {
      const found = repos.map((repo) => ({ repo, tool: findTool(repo) }));
      return result({
        collected_at: collectedAt,
        notice: DATA_NOTICE,
        tools: found.flatMap(({ tool }) => (tool ? [toDetails(tool, collectedAt, origin)] : [])),
        not_listed: found.filter(({ tool }) => !tool).map(({ repo }) => repo),
      });
    },
  );

  server.registerTool(
    'list_filters',
    {
      title: 'List filters',
      description: 'Every value search_tools accepts for its filters, with what it means and how many tools it covers.',
      inputSchema: z.strictObject({}),
      annotations: readOnly,
    },
    async () => {
      return result({ meanings: asInput(filterGuide()), counts: asInput(allCounts) });
    },
  );

  return server;
}

const MAX_BODY = 64 * 1024;

/**
 * Old clients may send a list of up to 100 calls in one request, which would count once against the
 * rate limit. Only the start of the body is read here, because a list always begins with a bracket.
 */
async function isBatch(request: Request): Promise<boolean> {
  const reader = request.clone().body?.getReader();
  if (!reader) return false;
  const decoder = new TextDecoder();
  try {
    for (let read = 0; read <= MAX_BODY; ) {
      const { done, value } = await reader.read();
      if (done) return false;
      read += value.length;
      const start = decoder.decode(value, { stream: true }).trimStart();
      if (start) return start.startsWith('[');
    }
    return false;
  } finally {
    // Not awaited: it settles only once the other copy of the body is read too.
    void reader.cancel();
  }
}

const handler = createMcpHandler(({ requestInfo }) => createServer(new URL((requestInfo as Request).url).origin), {
  responseMode: 'json',
  maxRequestBodySize: MAX_BODY,
  maxSubscriptions: 1,
  onerror: (problem) => console.warn('mcp', problem.message),
});

export async function handleMcp(request: Request): Promise<Response> {
  if (await isBatch(request)) {
    const message = 'Send one message per request. Lists of messages are not supported.';
    return json({ jsonrpc: '2.0', id: null, error: { code: -32600, message } }, 400);
  }
  return handler.fetch(request);
}

/** The first request of each kind is slow, so the server answers itself once while it starts, which isn't billed. */
async function rehearse(): Promise<void> {
  preloadSchemas();
  const [client, transport] = InMemoryTransport.createLinkedPair();
  await createServer('https://example.com').connect(transport);
  for (const [method, params] of [
    ['tools/list', {}],
    ['tools/call', { name: 'search_tools', arguments: { query: 'web scraping' } }],
  ] as const) {
    await new Promise<unknown>((answered) => {
      client.onmessage = answered;
      void client.send({ jsonrpc: '2.0', id: 1, method, params });
    });
  }
}
await rehearse();
