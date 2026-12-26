/** A compact form of the catalog for the browser: one list per field, with numbers instead of repeated words. */
import type { SearchableTool } from './search.ts';
import { CATEGORIES, INTERFACES, keysOf, WORKS_WITH } from './taxonomy.ts';

export interface PackedIndex {
  collectedAt: string;
  languages: string[];
  licenses: string[];
  repo: string[];
  ownerId: number[];
  description: string[];
  category: number[];
  interfaces: number[];
  worksWith: number[];
  topics: string[];
  keywords: string[];
  stars: number[];
  language: number[];
  license: number[];
  /** Days since 1970. */
  createdAt: number[];
  pushedAt: number[];
  archived: (0 | 1)[];
}

const DAY = 86_400_000;
const categories = keysOf(CATEGORIES);
const interfaces = keysOf(INTERFACES);
const clients = keysOf(WORKS_WITH);

const toBits = <T>(all: readonly T[], chosen: readonly T[]) => chosen.reduce((bits, key) => bits | (1 << all.indexOf(key)), 0);
const fromBits = <T>(all: readonly T[], bits: number) => all.filter((_, i) => bits & (1 << i));
const toDay = (date: string) => Date.parse(date) / DAY;
const fromDay = (day = 0) => new Date(day * DAY).toISOString().slice(0, 10);

export function packIndex(tools: readonly SearchableTool[], collectedAt: string): PackedIndex {
  const languages = [...new Set(tools.flatMap((tool) => tool.language ?? []))].sort();
  const licenses = [...new Set(tools.map((tool) => tool.license))].sort();
  return {
    collectedAt,
    languages,
    licenses,
    repo: tools.map((tool) => tool.repo),
    ownerId: tools.map((tool) => tool.ownerId ?? 0),
    description: tools.map((tool) => tool.description),
    category: tools.map((tool) => categories.indexOf(tool.category)),
    interfaces: tools.map((tool) => toBits(interfaces, tool.interfaces)),
    worksWith: tools.map((tool) => toBits(clients, tool.worksWith)),
    topics: tools.map((tool) => tool.topics.join(' ')),
    keywords: tools.map((tool) => tool.keywords.join(' ')),
    stars: tools.map((tool) => tool.stars),
    language: tools.map((tool) => (tool.language ? languages.indexOf(tool.language) : -1)),
    license: tools.map((tool) => licenses.indexOf(tool.license)),
    createdAt: tools.map((tool) => toDay(tool.createdAt)),
    pushedAt: tools.map((tool) => toDay(tool.pushedAt)),
    archived: tools.map((tool) => (tool.archived ? 1 : 0)),
  };
}

export function unpackIndex(packed: PackedIndex): SearchableTool[] {
  return packed.repo.map((repo, i) => ({
    repo,
    ownerId: packed.ownerId[i] || null,
    description: packed.description[i] ?? '',
    category: categories[packed.category[i] ?? -1] ?? 'frameworks',
    interfaces: fromBits(interfaces, packed.interfaces[i] ?? 0),
    worksWith: fromBits(clients, packed.worksWith[i] ?? 0),
    topics: packed.topics[i]?.split(' ').filter(Boolean) ?? [],
    keywords: packed.keywords[i]?.split(' ').filter(Boolean) ?? [],
    stars: packed.stars[i] ?? 0,
    language: packed.languages[packed.language[i] ?? -1] ?? null,
    license: packed.licenses[packed.license[i] ?? -1] ?? 'Unknown',
    createdAt: fromDay(packed.createdAt[i]),
    pushedAt: fromDay(packed.pushedAt[i]),
    archived: packed.archived[i] === 1,
  }));
}
