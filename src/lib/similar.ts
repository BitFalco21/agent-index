/** Build-time only: related tools, found by shared topics, interfaces and wording. */
import type { Tool } from './catalog.ts';
import { readCatalog } from './read-catalog.ts';
import { queryWords } from './search.ts';

const terms = new Map<Tool, Set<string>>();
const groups = new Map<string, Tool[]>();
const frequency = new Map<string, number>();

function prepare(): void {
  for (const tool of readCatalog()) {
    const words = new Set([
      ...tool.topics,
      ...tool.keywords.flatMap(queryWords),
      ...tool.description.split('. ').flatMap(queryWords),
    ]);
    terms.set(tool, words);
    for (const word of words) frequency.set(word, (frequency.get(word) ?? 0) + 1);
    const group = groups.get(tool.category);
    if (group) group.push(tool);
    else groups.set(tool.category, [tool]);
  }
}

export function similarTo(tool: Tool, limit: number): Tool[] {
  if (terms.size === 0) prepare();
  const own = terms.get(tool) ?? new Set();
  const total = terms.size;
  return (groups.get(tool.category) ?? [])
    .filter((other) => other !== tool && !other.archived)
    .map((other) => {
      let score = 0;
      const theirs = terms.get(other) ?? new Set<string>();
      for (const word of own) if (theirs.has(word)) score += Math.log(total / (frequency.get(word) ?? 1));
      return { other, score: (score / Math.sqrt(4 + theirs.size)) * (1 + Math.log10(other.stars) / 10) };
    })
    .filter(({ score }) => score > 1)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ other }) => other);
}
