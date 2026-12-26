import { DATA_NOTICE, filterGuide, toDetails, toSummary } from '../src/lib/present.ts';
import { FACETS, parseFilters } from '../src/lib/search.ts';
import { collectedAt, findTool, index } from './catalog.ts';
import { error, json } from './http.ts';

const MAX_LIMIT = 100;
const MAX_OFFSET = 10_000;
const PARAMETERS = new Set<string>([...FACETS, 'q', 'minStars', 'sort', 'limit', 'offset']);

function integer(value: string | null, fallback: number, max: number): number {
  const number = Number(value || fallback);
  return Number.isInteger(number) && number >= 0 ? Math.min(number, max) : fallback;
}

export function handleApi(url: URL): Response {
  // A pattern like /\/+$/ takes far longer on a crafted run of slashes, and no real path is this long.
  const path = url.pathname.length > 250 ? '' : url.pathname.replace(/\/+$/, '');

  if (path === '/api/v1/tools') {
    const { filters, ignored } = parseFilters(url.searchParams);
    for (const name of new Set(url.searchParams.keys())) if (!PARAMETERS.has(name)) ignored.push(name.slice(0, 40));
    const limit = Math.max(1, integer(url.searchParams.get('limit'), 20, MAX_LIMIT));
    const offset = integer(url.searchParams.get('offset'), 0, MAX_OFFSET);
    const { total, items, exact } = index.search(filters, offset, limit);
    return json({
      total,
      offset,
      nextOffset: offset + items.length < total ? offset + items.length : null,
      matchedEveryWord: exact,
      ...(ignored.length > 0 && { ignored, hint: 'See /openapi.json for the parameters and /api/v1/filters for their values.' }),
      collectedAt,
      notice: DATA_NOTICE,
      tools: items.map((tool) => ({ ...toSummary(tool, collectedAt, url.origin), ownerId: tool.ownerId })),
    });
  }

  if (path === '/api/v1/filters') return json(filterGuide());

  const match = /^\/api\/v1\/tools\/([\w.-]{1,100})\/([\w.-]{1,100})$/.exec(path);
  if (match) {
    const tool = findTool(`${match[1]}/${match[2]}`);
    if (!tool) return error(404, 'That repository is not in the index.', 'Search with /api/v1/tools?q=…');
    return json({ collectedAt, notice: DATA_NOTICE, tool: toDetails(tool, collectedAt, url.origin) });
  }

  return error(404, 'No such endpoint.', 'The API is described in /openapi.json.');
}
