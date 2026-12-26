import data from '../src/generated/catalog.json';
import { type CatalogMeta, type Tool, toolId } from '../src/lib/catalog.ts';
import { SearchIndex } from '../src/lib/search.ts';

const { meta, tools } = data as unknown as { meta: CatalogMeta; tools: Tool[] };

export const collectedAt = meta.collectedAt;
// Starting up isn't billed as request time, so the slow part happens here.
export const index = new SearchIndex(tools, collectedAt).warmUp();

const byId = new Map(tools.map((tool) => [toolId(tool.repo), tool]));

/** Accepts `owner/name` in any capitalization, a clone address, or a link to any page of the repository. */
export function findTool(reference: string): Tool | undefined {
  const path = reference.trim().replace(/^(?:(?:git\+)?(?:https?|ssh):\/\/)?(?:git@|www\.)?github\.com[/:]/i, '');
  const [owner = '', name = ''] = path.split(/[/?#]/);
  return byId.get(toolId(`${owner}/${name.replace(/\.git$/i, '')}`));
}
