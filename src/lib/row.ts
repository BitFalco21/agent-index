/** What a result row says. Used by the static pages and by the live list, so they always match. */
import { activityOf, githubUrl, logoUrl, repoName, repoOwner, toolPath } from './catalog.ts';
import { formatCompact, formatDate, formatNumber } from './format.ts';
import type { SearchableTool } from './search.ts';
import { ACTIVITIES, CATEGORIES, INTERFACES } from './taxonomy.ts';

export type RowTool = Pick<
  SearchableTool,
  'repo' | 'ownerId' | 'description' | 'category' | 'interfaces' | 'stars' | 'language' | 'license' | 'pushedAt' | 'archived'
>;

export function rowText(tool: RowTool, collectedAt: string) {
  const activity = activityOf(tool, collectedAt);
  return {
    href: toolPath(tool.repo),
    github: githubUrl(tool.repo),
    logo: tool.ownerId ? logoUrl(tool.ownerId, 88) : '',
    name: repoName(tool.repo),
    owner: repoOwner(tool.repo),
    description: tool.description,
    stars: formatCompact(tool.stars),
    starsFull: `${formatNumber(tool.stars)} stars`,
    category: CATEGORIES[tool.category].label,
    interfaces: tool.interfaces.map((key) => INTERFACES[key].label).join(', '),
    language: tool.language ?? '',
    license: tool.license,
    activity,
    updated: activity === 'archived' ? ACTIVITIES.archived.label : `Pushed ${formatDate(tool.pushedAt)}`,
  };
}
