/** Downloads and searches the index on its own thread, so that typing and scrolling never wait for it. */
import { toolId } from '../lib/catalog.ts';
import { type PackedIndex, unpackIndex } from '../lib/packed.ts';
import { type FacetCounts, type Filters, type SearchableTool, SearchIndex, type SearchResult } from '../lib/search.ts';

export interface Answers {
  prepare: null;
  search: SearchResult<SearchableTool> & { collectedAt: string; counts: FacetCounts | null };
  find: SearchableTool[];
}
export type Question =
  | { kind: 'prepare' }
  | { kind: 'search'; filters: Filters; offset: number; limit: number; withCounts: boolean }
  | { kind: 'find'; repos: string[] };
export type Reply = { id: number; answer: Answers[keyof Answers] } | { id: number; failed: true };

interface Loaded {
  index: SearchIndex<SearchableTool>;
  byId: Map<string, SearchableTool>;
  collectedAt: string;
}
let loading: Promise<Loaded> | undefined;

async function load(): Promise<Loaded> {
  const response = await fetch('/data/index.json');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const packed = (await response.json()) as PackedIndex;
  const tools = unpackIndex(packed);
  return {
    index: new SearchIndex(tools, packed.collectedAt).warmUp(),
    byId: new Map(tools.map((tool) => [toolId(tool.repo), tool])),
    collectedAt: packed.collectedAt,
  };
}

async function answer(question: Question): Promise<Answers[keyof Answers]> {
  loading ??= load();
  const { index, byId, collectedAt } = await loading;
  switch (question.kind) {
    case 'prepare':
      return null;
    case 'search': {
      const { filters, offset, limit, withCounts } = question;
      return { ...index.search(filters, offset, limit), collectedAt, counts: withCounts ? index.facets(filters) : null };
    }
    case 'find':
      return question.repos.flatMap((repo) => byId.get(toolId(repo)) ?? []);
  }
}

addEventListener('message', async ({ data: { id, question } }: MessageEvent<{ id: number; question: Question }>) => {
  let reply: Reply;
  try {
    reply = { id, answer: await answer(question) };
  } catch {
    // The next question tries the download again.
    loading = undefined;
    reply = { id, failed: true };
  }
  postMessage(reply);
});
