import { describe, expect, it } from 'vitest';
import { packIndex, unpackIndex } from '../../src/lib/packed.ts';
import {
  EMPTY_FILTERS,
  filtersToParams,
  parseFilters,
  queryWords,
  type SearchableTool,
  SearchIndex,
} from '../../src/lib/search.ts';

const NOW = '2026-12-26T00:00:00Z';
const make = (repo: string, description: string, extra: Partial<SearchableTool> = {}): SearchableTool => ({
  repo,
  description,
  category: 'developer',
  interfaces: ['mcp'],
  worksWith: [],
  topics: [],
  keywords: [],
  stars: 100,
  language: 'TypeScript',
  license: 'MIT',
  ownerId: null,
  createdAt: '2026-01-01',
  pushedAt: '2026-12-20',
  archived: false,
  ...extra,
});

const tools = [
  make('acme/web-scraper', 'Scrape websites into Markdown', { category: 'web', stars: 900 }),
  make('acme/postgres-mcp', 'Query PostgreSQL databases', { category: 'data', language: 'Python', stars: 5000 }),
  make('old/scraper', 'A web scraper for websites', { category: 'web', stars: 950, archived: true, license: 'GPL-3.0' }),
  make('acme/memory', 'Long-term memory for agents', {
    category: 'memory',
    interfaces: ['mcp', 'library'],
    pushedAt: '2025-01-01',
    worksWith: ['cursor', 'crewai'],
  }),
];
const index = new SearchIndex(tools, NOW);
const find = (query: Partial<typeof EMPTY_FILTERS>) => index.search({ ...EMPTY_FILTERS, ...query });
const names = (query: Partial<typeof EMPTY_FILTERS>) => find(query).items.map((tool) => tool.repo);

describe('search', () => {
  it('matches different forms of a word', () => {
    expect(names({ q: 'scraping' })).toContain('acme/web-scraper');
    expect(names({ q: 'scrapers' })).toContain('acme/web-scraper');
  });
  it('ignores filler words in a plain-language request', () => {
    expect(queryWords('I want a tool to scrape the web')).toEqual(['scrap', 'web']);
  });
  it('ranks a maintained project above an archived one', () => {
    expect(names({ q: 'scrape websites' })[0]).toBe('acme/web-scraper');
  });
  it('falls back to partial matches and says so', () => {
    const result = find({ q: 'postgres unicorn' });
    expect(result.exact).toBe(false);
    expect(result.items[0]?.repo).toBe('acme/postgres-mcp');
  });
  it('puts a well-known tool first among equal matches, but a better match above both', () => {
    const memory = (repo: string, stars: number, description = 'Long-term memory') => make(repo, description, { stars });
    const some = new SearchIndex([memory('a/small', 400), memory('a/known', 40_000), memory('a/memory', 4000)], NOW);
    const found = some.search({ ...EMPTY_FILTERS, q: 'memory' }).items.map((tool) => tool.repo);
    expect(found).toEqual(['a/memory', 'a/known', 'a/small']);
  });
  it('widens a longer request that finds too little', () => {
    expect(names({ q: 'postgres unicorn rainbow glitter' })).toEqual(['acme/postgres-mcp']);
  });
  it('searches the reviewed words of a tool', () => {
    const some = new SearchIndex([make('a/seven', 'Fresh docs', { keywords: ['library', 'documentation'] })], NOW);
    expect(some.search({ ...EMPTY_FILTERS, q: 'library documentation' }).total).toBe(1);
  });
  it('knows other names for the same thing', () => {
    expect(queryWords('PostgreSQL on k8s')).toEqual(queryWords('postgres on kubernetes'));
  });
  it('returns nothing for nonsense', () => {
    expect(find({ q: 'zzzqqq' }).total).toBe(0);
  });
  it('treats special characters as text', () => {
    for (const q of ['.*', '(((', '\\', '<script>', "'; drop", '%00']) expect(() => find({ q })).not.toThrow();
  });
  it('combines filters, and widens within one', () => {
    expect(names({ category: ['web', 'data'] })).toHaveLength(3);
    expect(names({ category: ['web', 'data'], language: ['Python'] })).toEqual(['acme/postgres-mcp']);
    expect(names({ activity: ['archived'] })).toEqual(['old/scraper']);
    expect(names({ activity: ['dormant'] })).toEqual(['acme/memory']);
    expect(names({ license: ['copyleft'] })).toEqual(['old/scraper']);
    expect(names({ minStars: 1000 })).toEqual(['acme/postgres-mcp']);
  });
  it('pages without gaps', () => {
    const pages = [0, 2].flatMap((offset) => index.search(EMPTY_FILTERS, offset, 2).items);
    expect(new Set(pages).size).toBe(tools.length);
  });
  it('counts what choosing another option would give', () => {
    const counts = index.facets({ ...EMPTY_FILTERS, category: ['web'] });
    expect(counts.category).toEqual({ web: 2, data: 1, memory: 1 });
    expect(counts.interface).toEqual({ mcp: 2 });
  });
  it('gives counts that agree with partial matches', () => {
    const filters = { ...EMPTY_FILTERS, q: 'postgres unicorn' };
    expect(index.facets(filters).category.data).toBe(index.search(filters).total);
  });
});

describe('filters in the address', () => {
  it('survives a round trip', () => {
    const filters = {
      ...EMPTY_FILTERS,
      q: 'c++ & more',
      category: ['web' as const, 'data' as const],
      minStars: 500,
      sort: 'stars' as const,
    };
    expect(parseFilters(filtersToParams(filters)).filters).toEqual(filters);
  });
  it('drops unknown values and reports them', () => {
    const { filters, ignored } = parseFilters(
      new URLSearchParams('category=web,nope&sort=__proto__&minStars=-4&interface=constructor'),
    );
    expect(filters.category).toEqual(['web']);
    expect(filters.interface).toEqual([]);
    expect(filters.sort).toBe('relevance');
    expect(ignored).toEqual(expect.arrayContaining(['category=nope', 'interface=constructor', 'minStars']));
  });
  it('limits the length of a query', () => {
    expect(parseFilters(new URLSearchParams({ q: 'a'.repeat(5000) })).filters.q).toHaveLength(200);
  });
});

it('packs and unpacks the browser index without loss', () => {
  expect(unpackIndex(JSON.parse(JSON.stringify(packIndex(tools, NOW))))).toEqual(tools);
});

describe('spelling', () => {
  const index = new SearchIndex([make('acme/cafe', 'Orders coffee'), make('acme/naïve-bayes', 'Classifies text')], NOW);
  it('ignores accents', () => {
    expect(index.search({ ...EMPTY_FILTERS, q: 'café' }).items.map((tool) => tool.repo)).toEqual(['acme/cafe']);
    expect(index.search({ ...EMPTY_FILTERS, q: 'naive' }).items.map((tool) => tool.repo)).toEqual(['acme/naïve-bayes']);
  });
  it('ignores the capitalization of languages', () => {
    expect(index.search({ ...EMPTY_FILTERS, language: ['typescript'] }).total).toBe(2);
    expect(index.facets({ ...EMPTY_FILTERS, language: ['typescript'] }).category).toEqual({ developer: 2 });
  });
  it('finds words inside names', () => {
    const inside = new SearchIndex([make('acme/autobrowser', 'Clicks for you'), make('acme/other', 'Does more')], NOW);
    expect(inside.search({ ...EMPTY_FILTERS, q: 'browser' }).items.map((tool) => tool.repo)).toEqual(['acme/autobrowser']);
  });
});
