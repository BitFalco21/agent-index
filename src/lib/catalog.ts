import type { Activity, Category, Interface, LicenseKind, WorksWith } from './taxonomy.ts';

/** One listed repository. This is the shape of each line in `data/catalog.ndjson`. */
export interface Tool {
  id: number | null;
  /** `owner/name`, with GitHub's capitalization. */
  repo: string;
  ownerId: number | null;
  description: string;
  category: Category;
  interfaces: Interface[];
  worksWith: WorksWith[];
  topics: string[];
  /** Reviewed search words that the description lacks. They are searched, not shown. */
  keywords: string[];
  stars: number;
  forks: number;
  language: string | null;
  license: string;
  homepage: string | null;
  createdAt: string;
  pushedAt: string;
  archived: boolean;
  release: { tag: string; at: string | null } | null;
  /** Commands quoted from the project's README. Never run by this project. */
  install: string[];
}

export interface CatalogMeta {
  collectedAt: string;
  total: number;
}

const DAY = 86_400_000;

export function toolId(repo: string): string {
  return repo.toLowerCase();
}

export function toolPath(repo: string): string {
  return `/tools/${toolId(repo)}`;
}

export function repoName(repo: string): string {
  return repo.slice(repo.indexOf('/') + 1);
}

export function repoOwner(repo: string): string {
  return repo.slice(0, repo.indexOf('/'));
}

export function githubUrl(repo: string): string {
  return `https://github.com/${repo}`;
}

export function logoUrl(ownerId: number, pixels: number): string {
  return `https://avatars.githubusercontent.com/u/${ownerId}?s=${pixels}&v=4`;
}

/** Activity is measured from the day the data was collected, not from today. */
export function activityOf(tool: Pick<Tool, 'archived' | 'pushedAt'>, collectedAt: string): Activity {
  if (tool.archived) return 'archived';
  const days = (Date.parse(collectedAt) - Date.parse(tool.pushedAt)) / DAY;
  if (days <= 92) return 'active';
  return days <= 365 ? 'slow' : 'dormant';
}

export function starsPerDay(tool: Pick<Tool, 'stars' | 'createdAt'>, collectedAt: string): number {
  const days = Math.max(14, (Date.parse(collectedAt) - Date.parse(tool.createdAt)) / DAY);
  return tool.stars / days;
}

const COPYLEFT = /^(A?GPL|LGPL|MPL|EPL|EUPL|OSL|CECILL|CC-BY-SA|MS-RL)/i;

export function licenseKind(license: string): LicenseKind {
  return COPYLEFT.test(license) ? 'copyleft' : 'permissive';
}
