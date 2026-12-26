import data from '../src/generated/catalog.json';
import { type CatalogMeta, type Tool, toolId } from '../src/lib/catalog.ts';
import { EMPTY_FILTERS, SearchIndex } from '../src/lib/search.ts';
import { keysOf, SORTS } from '../src/lib/taxonomy.ts';

const { meta, tools } = data as unknown as { meta: CatalogMeta; tools: Tool[] };

export const collectedAt = meta.collectedAt;
// Starting up isn't billed as request time, so the slow parts happen here: building the index, and the
// first search in each order.
export const index = new SearchIndex(tools, collectedAt).warmUp();
for (const sort of keysOf(SORTS)) index.search({ ...EMPTY_FILTERS, q: 'web scraping', sort });

const byId = new Map(tools.map((tool) => [toolId(tool.repo), tool]));

/** Accepts `owner/name` in any capitalization, a clone address, or a link to any page of the repository. */
export function findTool(reference: string): Tool | undefined {
  const path = reference.trim().replace(/^(?:(?:git\+)?(?:https?|ssh):\/\/)?(?:git@|www\.)?github\.com[/:]/i, '');
  const [owner = '', name = ''] = path.split(/[/?#]/);
  return byId.get(toolId(`${owner}/${name.replace(/\.git$/i, '')}`));
}
