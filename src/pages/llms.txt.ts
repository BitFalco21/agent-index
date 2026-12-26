import type { APIRoute } from 'astro';
import { DATA_NOTICE } from '../lib/present.ts';
import { readCatalog, readMeta } from '../lib/read-catalog.ts';
import { CATEGORIES, keysOf } from '../lib/taxonomy.ts';

export const GET: APIRoute = ({ site }) => {
  const { collectedAt, total } = readMeta();
  const tools = readCatalog();
  const base = site?.origin ?? '';
  const categories = keysOf(CATEGORIES).map((key) => {
    const count = tools.filter((tool) => tool.category === key).length;
    return `- [${CATEGORIES[key].label}](${base}/category/${key}): ${count} tools. ${CATEGORIES[key].blurb} API: ${base}/api/v1/tools?category=${key}`;
  });
  return new Response(`# Agent Index

> A searchable index of ${total} open-source tools that AI agents can use: MCP servers, frameworks, skills, browsers, sandboxes, memory and more. Data read from GitHub on ${collectedAt.slice(0, 10)}.

${DATA_NOTICE}

## Best ways to use this site

- MCP server (Streamable HTTP, no key): ${base}/mcp with the tools search_tools, get_tools and list_filters
- [Search API](${base}/api/v1/tools?q=browser+automation&interface=mcp): JSON over GET. Parameters: q, category, interface, works, language, license, activity, minStars, sort, limit, offset
- [Filter values](${base}/api/v1/filters): every accepted value and its meaning
- [API schema](${base}/openapi.json): OpenAPI 3.1
- [Whole catalog](${base}/catalog.json): one JSON file. Prefer this over paging through the API
- One tool: ${base}/tools/{owner}/{repo}.md in lower case, for example [playwright-mcp](${base}/tools/microsoft/playwright-mcp.md)

## Categories

${categories.join('\n')}

## About

- [How listing works](${base}/about): criteria, labels and limits
- [Setup for each client](${base}/agents): Claude Code, Codex, Cursor and others
`);
};
