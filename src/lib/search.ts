/** Search and filtering, shared by the browser, the API and the MCP server. */
import { activityOf, licenseKind, repoName, repoOwner, starsPerDay, type Tool } from './catalog.ts';
import {
  ACTIVITIES,
  type Activity,
  CATEGORIES,
  type Category,
  INTERFACES,
  type Interface,
  isKeyOf,
  LICENSE_KINDS,
  type LicenseKind,
  SORTS,
  type Sort,
  WORKS_WITH,
  type WorksWith,
} from './taxonomy.ts';

/** The fields needed to search and draw a result. Everything else lives on the tool's own page. */
export type SearchableTool = Pick<
  Tool,
  | 'repo'
  | 'ownerId'
  | 'description'
  | 'category'
  | 'interfaces'
  | 'worksWith'
  | 'topics'
  | 'keywords'
  | 'stars'
  | 'language'
  | 'license'
  | 'createdAt'
  | 'pushedAt'
  | 'archived'
>;

export interface Filters {
  q: string;
  category: Category[];
  interface: Interface[];
  works: WorksWith[];
  language: string[];
  license: LicenseKind[];
  activity: Activity[];
  minStars: number;
  sort: Sort;
}

export const FACETS = ['category', 'interface', 'works', 'language', 'license', 'activity'] as const;
export type Facet = (typeof FACETS)[number];
export type FacetCounts = Record<Facet, Record<string, number>>;

export const PAGE_SIZE = 40;

export const EMPTY_FILTERS: Readonly<Filters> = {
  q: '',
  category: [],
  interface: [],
  works: [],
  language: [],
  license: [],
  activity: [],
  minStars: 0,
  sort: 'relevance',
};

export const MAX_QUERY_LENGTH = 200;

const VOCABULARY = {
  category: CATEGORIES,
  interface: INTERFACES,
  works: WORKS_WITH,
  license: LICENSE_KINDS,
  activity: ACTIVITIES,
} as const;

interface Entry<T extends SearchableTool> {
  tool: T;
  index: number;
  activity: Activity;
  license: LicenseKind;
  rising: number;
}

/** Where a word was found, as bits, so that finding it twice in one place counts once. */
const IN = { name: 1, topics: 2, description: 4, owner: 8, labels: 16, wholeName: 32, insideName: 64, keywords: 128 } as const;

interface TextIndex {
  names: string[];
  descriptions: string[];
  vocabulary: string[];
  words: Map<string, number[]>;
  nameWords: Map<string, number[]>;
}

export interface SearchResult<T> {
  total: number;
  items: T[];
  /** False when no tool matched every word, so all of these are partial matches. */
  exact: boolean;
}

/** Words that say nothing here. Every tool in this index is for agents, so "agent" is one of them. */
const STOP_WORDS = new Set(
  'a add agent agents ai all an and any app application are as at be build by can connect create do find for from get give has have help how i in into is it its let lets like make me my need of on or our please project server servers so some something that the their them this to tool tools use used using want we what when which will with you your'.split(
    ' ',
  ),
);

const normalize = (text: string): string =>
  ` ${text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]+/g, '')
    .replace(/[^\p{L}\p{N}+#]+/gu, ' ')
    .trim()}`;

const SYNONYMS = new Map([
  ['postgresql', 'postgres'],
  ['k8s', 'kubernetes'],
  ['js', 'javascript'],
  ['ts', 'typescript'],
]);

/** Trims common endings so that "scraping", "scraper" and "scrapes" all find "scrape". */
function stem(word: string): string {
  if (word.length < 5) return word.length === 4 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word;
  return word.replace(/(?:ies|ing|ers|er|es|s|e|y)$/u, '');
}

export function queryWords(query: string): string[] {
  const words = normalize(query.slice(0, MAX_QUERY_LENGTH)).trim().split(' ').filter(Boolean);
  const useful = words.filter((word) => !STOP_WORDS.has(word));
  return [...new Set((useful.length > 0 ? useful : words).map((word) => stem(SYNONYMS.get(word) ?? word)))].slice(0, 12);
}

function buildTextIndex(entries: readonly Entry<SearchableTool>[]): TextIndex {
  const words: TextIndex['words'] = new Map();
  const nameWords: TextIndex['nameWords'] = new Map();
  const add = (text: string, entry: number, place: number) => {
    for (const word of text.split(' ')) {
      if (!word) continue;
      const places = words.get(word);
      if (places) places.push(entry, place);
      else words.set(word, [entry, place]);
    }
  };
  const names: string[] = [];
  const descriptions: string[] = [];
  entries.forEach(({ tool }, i) => {
    const name = normalize(repoName(tool.repo));
    const description = normalize(tool.description);
    names.push(name);
    descriptions.push(description);
    add(name, i, IN.name);
    for (const word of new Set(name.trim().split(' '))) {
      const having = nameWords.get(word);
      if (having) having.push(i);
      else nameWords.set(word, [i]);
    }
    add(description, i, IN.description);
    add(normalize(tool.topics.join(' ')), i, IN.topics);
    add(normalize(tool.keywords.join(' ')), i, IN.keywords);
    add(normalize(repoOwner(tool.repo)), i, IN.owner);
    const labels = [
      CATEGORIES[tool.category].label,
      ...tool.interfaces.map((key) => INTERFACES[key].label),
      ...tool.worksWith.map((key) => WORKS_WITH[key].label),
      tool.language ?? '',
    ];
    add(normalize(labels.join(' ')), i, IN.labels);
  });
  return { names, descriptions, vocabulary: [...words.keys()].sort(), words, nameWords };
}

export class SearchIndex<T extends SearchableTool> {
  readonly #entries: Entry<T>[];
  #text: TextIndex | undefined;
  /** The last query's matches, because a page asks for results and counts one after the other. */
  #last: { query: string; hits: Hit<T>[] } | undefined;
  readonly #positions = new Map<Order, Uint32Array>();

  constructor(tools: readonly T[], collectedAt: string) {
    this.#entries = tools.map((tool, index) => ({
      tool,
      index,
      activity: activityOf(tool, collectedAt),
      license: licenseKind(tool.license),
      rising: starsPerDay(tool, collectedAt),
    }));
  }

  warmUp(): this {
    this.#text ??= buildTextIndex(this.#entries);
    return this;
  }

  search(filters: Filters, offset = 0, limit = 50): SearchResult<T> {
    const words = queryWords(filters.q);
    const pool = this.#score(filters.q, words).filter((hit) => blockedBy(hit.entry, filters) === null);
    const needed = wordsNeeded(words.length, pool);
    const hits = pool.filter((hit) => hit.matched >= needed);
    const position = this.#positionsBy(filters.sort === 'relevance' ? 'stars' : filters.sort);
    const byPosition = (a: Hit<T>, b: Hit<T>) => (position[a.entry.index] as number) - (position[b.entry.index] as number);
    hits.sort(filters.sort === 'relevance' && words.length > 0 ? (a, b) => b.score - a.score || byPosition(a, b) : byPosition);
    return {
      total: hits.length,
      items: hits.slice(offset, offset + limit).map((hit) => hit.entry.tool),
      exact: words.length === 0 || pool.some((hit) => hit.matched === words.length),
    };
  }

  /** Counts per option. Each facet ignores its own selection, so the numbers show what adding an option gives. */
  facets(filters: Filters): FacetCounts {
    const words = queryWords(filters.q);
    // A tool blocked by one facet still counts there. Blocked by two or more, it counts nowhere.
    const pool = this.#score(filters.q, words).flatMap((hit) => {
      const blocked = blockedBy(hit.entry, filters);
      return blocked === 'several' ? [] : [{ ...hit, facets: blocked === null ? FACETS : [blocked] }];
    });
    const needed = Object.fromEntries(
      FACETS.map((facet) => [
        facet,
        wordsNeeded(
          words.length,
          pool.filter((hit) => hit.facets.includes(facet)),
        ),
      ]),
    ) as Record<Facet, number>;
    const counts = Object.fromEntries(FACETS.map((facet) => [facet, {}])) as FacetCounts;
    for (const { entry, matched, facets } of pool) {
      for (const facet of facets) {
        if (matched < needed[facet]) continue;
        const bucket = counts[facet];
        for (const value of facetValues(entry, facet)) bucket[value] = (bucket[value] ?? 0) + 1;
      }
    }
    return counts;
  }

  /** Where each entry stands when the whole index is sorted. Kept, because comparing dates and names is slow. */
  #positionsBy(order: Order): Uint32Array {
    let positions = this.#positions.get(order);
    if (!positions) {
      positions = new Uint32Array(this.#entries.length);
      for (const [position, entry] of this.#entries.toSorted(ORDERS[order]).entries()) positions[entry.index] = position;
      this.#positions.set(order, positions);
    }
    return positions;
  }

  #score(query: string, words: string[]): Hit<T>[] {
    if (this.#last?.query === query) return this.#last.hits;
    let hits: Hit<T>[];
    if (words.length === 0) {
      hits = this.#entries.map((entry) => ({ entry, matched: 0, score: 0 }));
    } else {
      this.#text ??= buildTextIndex(this.#entries);
      hits = scoreAll(this.#entries, this.#text, words, query);
    }
    this.#last = { query, hits };
    return hits;
  }
}

const ENOUGH = 5;

/**
 * One or two words should all match. Longer requests may miss up to half of their words, because
 * people and agents describe the same thing differently. If that finds too little, fewer will do.
 * Ranking puts fuller matches first.
 */
function wordsNeeded(words: number, hits: readonly { matched: number }[]): number {
  const matching = (count: number) => hits.reduce((sum, { matched }) => (matched >= count ? sum + 1 : sum), 0);
  let needed = words < 3 ? words : Math.ceil(words / 2);
  while (needed > 1 && matching(needed) < ENOUGH) needed--;
  return needed;
}

function facetValues(entry: Entry<SearchableTool>, facet: Facet): readonly string[] {
  switch (facet) {
    case 'category':
      return [entry.tool.category];
    case 'interface':
      return entry.tool.interfaces;
    case 'works':
      return entry.tool.worksWith;
    case 'language':
      return entry.tool.language ? [entry.tool.language] : [];
    case 'license':
      return [entry.license];
    case 'activity':
      return [entry.activity];
  }
}

function hasLanguage(entry: Entry<SearchableTool>, wanted: readonly string[]): boolean {
  const language = entry.tool.language?.toLowerCase();
  return language !== undefined && wanted.some((value) => value.toLowerCase() === language);
}

/** Which filter keeps a tool out: none, exactly one facet, or more than can be lifted at once. */
function blockedBy(entry: Entry<SearchableTool>, filters: Filters): Facet | 'several' | null {
  if (entry.tool.stars < filters.minStars) return 'several';
  let blocked: Facet | null = null;
  for (const facet of FACETS) {
    const wanted: readonly string[] = filters[facet];
    if (wanted.length === 0) continue;
    const isWanted =
      facet === 'language' ? hasLanguage(entry, wanted) : facetValues(entry, facet).some((value) => wanted.includes(value));
    if (isWanted) continue;
    if (blocked) return 'several';
    blocked = facet;
  }
  return blocked;
}

function firstFrom(vocabulary: readonly string[], word: string): number {
  let low = 0;
  let high = vocabulary.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((vocabulary[middle] as string) < word) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** Marks where each entry contains a word that starts with `word`, or has it anywhere in its name. */
function findWord({ names, vocabulary, words, nameWords }: TextIndex, word: string): Uint8Array {
  const places = new Uint8Array(names.length);
  for (let at = firstFrom(vocabulary, word); vocabulary[at]?.startsWith(word); at++) {
    const candidate = vocabulary[at] as string;
    const found = words.get(candidate) ?? [];
    const whole = candidate === word;
    for (let i = 0; i < found.length; i += 2) {
      const entry = found[i] as number;
      const place = found[i + 1] as number;
      places[entry] = (places[entry] as number) | place | (whole && place === IN.name ? IN.wholeName : 0);
    }
  }
  if (word.length > 2) {
    for (const [nameWord, entries] of nameWords) {
      if (nameWord.includes(word)) for (const entry of entries) places[entry] = (places[entry] as number) | IN.insideName;
    }
  }
  return places;
}

function scorePlaces(places: number): number {
  let score = 0;
  if (places & IN.wholeName) score += 8;
  else if (places & IN.name) score += 6;
  else if (places & IN.insideName) score += 3;
  if (places & (IN.topics | IN.keywords)) score += 4;
  if (places & IN.description) score += 4;
  if (places & IN.owner) score += 3;
  if (places & IN.labels) score += 3;
  return score;
}

interface Hit<T extends SearchableTool> {
  entry: Entry<T>;
  matched: number;
  score: number;
}

/**
 * How much stars count. At 0.3, a tool with a hundred times the stars scores four times higher, so
 * well-known tools come first among equal matches without burying a small one that fits better.
 */
const POPULARITY = 0.3;

function scoreAll<T extends SearchableTool>(entries: Entry<T>[], text: TextIndex, words: string[], query: string): Hit<T>[] {
  const phrase = normalize(query);
  const isPhrase = phrase.includes(' ', 1);
  const found = words.map((word) => {
    const places = findWord(text, word);
    const frequency = places.reduce((count, place) => (place > 0 ? count + 1 : count), 0);
    return { places, weight: Math.log(1 + entries.length / (1 + frequency)) };
  });
  const hits: Hit<T>[] = [];
  for (const [index, entry] of entries.entries()) {
    let matched = 0;
    let score = 0;
    for (const { places, weight } of found) {
      const place = places[index] as number;
      if (place === 0) continue;
      matched++;
      score += scorePlaces(place) * weight;
    }
    if (matched === 0) continue;
    const name = text.names[index] as string;
    if (name === phrase) score *= 3;
    else if (isPhrase && name.includes(phrase)) score *= 1.4;
    else if (isPhrase && text.descriptions[index]?.includes(phrase)) score *= 1.4;
    score *= (matched / words.length) ** 1.5 * entry.tool.stars ** POPULARITY;
    if (entry.activity === 'dormant') score *= 0.7;
    if (entry.activity === 'archived') score *= 0.5;
    hits.push({ entry, matched, score });
  }
  return hits;
}

type Order = Exclude<Sort, 'relevance'>;
type Compare = (a: Entry<SearchableTool>, b: Entry<SearchableTool>) => number;

const byStars: Compare = (a, b) => b.tool.stars - a.tool.stars;

const ORDERS: Record<Order, Compare> = {
  stars: byStars,
  rising: (a, b) => b.rising - a.rising,
  updated: (a, b) => b.tool.pushedAt.localeCompare(a.tool.pushedAt) || byStars(a, b),
  newest: (a, b) => b.tool.createdAt.localeCompare(a.tool.createdAt) || byStars(a, b),
  name: (a, b) => repoName(a.tool.repo).localeCompare(repoName(b.tool.repo), 'en') || byStars(a, b),
};

/** Reads filters from a query string. Unknown values are dropped and reported, never trusted. */
export function parseFilters(params: URLSearchParams): { filters: Filters; ignored: string[] } {
  const ignored: string[] = [];
  const list = (name: string) =>
    [
      ...new Set(
        params
          .getAll(name)
          .flatMap((value) => value.split(','))
          .map((value) => value.trim())
          .filter(Boolean),
      ),
    ].slice(0, 40);
  const known = <V extends object>(name: string, vocabulary: V) =>
    list(name).filter((value): value is keyof V & string => {
      if (isKeyOf(vocabulary, value)) return true;
      ignored.push(`${name}=${value.slice(0, 40)}`);
      return false;
    });
  const sort = params.get('sort') ?? 'relevance';
  if (!isKeyOf(SORTS, sort)) ignored.push(`sort=${sort.slice(0, 40)}`);
  const stars = Number(params.get('minStars') ?? 0);
  const starsValid = Number.isFinite(stars) && stars >= 0;
  if (!starsValid) ignored.push('minStars');
  return {
    filters: {
      q: (params.get('q') ?? '').trim().slice(0, MAX_QUERY_LENGTH),
      category: known('category', VOCABULARY.category),
      interface: known('interface', VOCABULARY.interface),
      works: known('works', VOCABULARY.works),
      language: list('language').map((value) => value.slice(0, 40)),
      license: known('license', VOCABULARY.license),
      activity: known('activity', VOCABULARY.activity),
      minStars: starsValid ? Math.floor(stars) : 0,
      sort: isKeyOf(SORTS, sort) ? sort : 'relevance',
    },
    ignored,
  };
}

export function filtersToParams(filters: Filters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q) params.set('q', filters.q);
  for (const facet of FACETS) if (filters[facet].length > 0) params.set(facet, filters[facet].join(','));
  if (filters.minStars > 0) params.set('minStars', String(filters.minStars));
  if (filters.sort !== 'relevance') params.set('sort', filters.sort);
  return params;
}
