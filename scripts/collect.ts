/**
 * Finds candidate repositories on GitHub and saves the raw facts to `.cache/candidates.json`.
 * Nothing is judged here: `classify.ts` decides what gets listed.
 *
 * Searching returns only IDs, because one repository often appears under many topics. Each unique
 * repository is then read once.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { Candidate } from './lib/candidate.ts';
import { chunk, graphql, mapLimit } from './lib/github.ts';
import { fillLicenses } from './lib/licenses.ts';
import { MIN_STARS, SEARCHES } from './lib/sources.ts';

const DETAILS_BATCH = 25;
const README_CHARS = 14_000;

interface SearchPage {
  search: {
    repositoryCount: number;
    pageInfo: { hasNextPage: boolean; endCursor: string | null };
    nodes: ({ id?: string } | null)[];
  };
}

interface Blob {
  text?: string | null;
}

interface RepoNode {
  databaseId: number | null;
  nameWithOwner?: string;
  owner: { avatarUrl: string; createdAt?: string };
  description: string | null;
  homepageUrl: string | null;
  stargazerCount: number;
  forkCount: number;
  isArchived: boolean;
  isFork: boolean;
  isMirror: boolean;
  createdAt: string;
  pushedAt: string | null;
  primaryLanguage: { name: string } | null;
  licenseInfo: { spdxId: string | null } | null;
  latestRelease: { tagName: string; publishedAt: string | null } | null;
  repositoryTopics: { nodes: { topic: { name: string } }[] };
  a: Blob | null;
  b: Blob | null;
  c: Blob | null;
}

const SEARCH = `query ($q: String!, $after: String) {
  search(type: REPOSITORY, query: $q, first: 100, after: $after) {
    repositoryCount
    pageInfo { hasNextPage endCursor }
    nodes { ... on Repository { id } }
  }
}`;

const DETAILS = `query ($ids: [ID!]!) {
  nodes(ids: $ids) {
    ... on Repository {
      databaseId nameWithOwner owner { avatarUrl ... on User { createdAt } ... on Organization { createdAt } } description homepageUrl stargazerCount forkCount isArchived isFork isMirror createdAt pushedAt
      primaryLanguage { name }
      licenseInfo { spdxId }
      latestRelease { tagName publishedAt }
      repositoryTopics(first: 20) { nodes { topic { name } } }
      a: object(expression: "HEAD:README.md") { ... on Blob { text } }
      b: object(expression: "HEAD:readme.md") { ... on Blob { text } }
      c: object(expression: "HEAD:README.rst") { ... on Blob { text } }
    }
  }
}`;

const ids = new Set<string>();

/** GitHub returns at most 1,000 results per query, so larger result sets are split by star count. */
async function searchRange(base: string, low: number, high: number | null): Promise<void> {
  const q = `${base} ${high === null ? `stars:>=${low}` : `stars:${low}..${high}`} fork:false`;
  let after: string | null = null;
  do {
    const { search }: SearchPage = await graphql<SearchPage>(SEARCH, { q, after });
    if (after === null && search.repositoryCount > 1000 && (high === null || high > low)) {
      const mid = high === null ? low * 3 : Math.floor((low + high) / 2);
      await Promise.all([searchRange(base, low, mid), searchRange(base, mid + 1, high)]);
      return;
    }
    for (const node of search.nodes) if (node?.id) ids.add(node.id);
    after = search.pageInfo.hasNextPage ? search.pageInfo.endCursor : null;
  } while (after);
}

async function addNamed(): Promise<void> {
  const include = JSON.parse(await readFile('data/include.json', 'utf8')) as { repo: string; id: number }[];
  await mapLimit(chunk(include, 50), 2, async (batch) => {
    const fields = batch.map(({ repo }, i) => {
      const [owner = '', name = ''] = repo.split('/');
      return `r${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { id databaseId }`;
    });
    const data = await graphql<Record<string, { id: string; databaseId: number } | null>>(`query { ${fields.join('\n')} }`);
    batch.forEach(({ repo, id }, i) => {
      const node = data[`r${i}`];
      if (node?.databaseId === id) ids.add(node.id);
      else console.warn(`  data/include.json: ${repo} ${node ? 'is now a different repository' : 'was not found'}`);
    });
  });
}

function toCandidate(node: RepoNode | null): Candidate | null {
  if (!node?.nameWithOwner || node.isFork || node.isMirror) return null;
  return {
    id: node.databaseId,
    repo: node.nameWithOwner,
    ownerId: Number(/\/u\/(\d+)/.exec(node.owner.avatarUrl)?.[1]) || null,
    ownerSince: node.owner.createdAt ?? null,
    description: node.description ?? '',
    homepage: node.homepageUrl ?? '',
    stars: node.stargazerCount,
    forks: node.forkCount,
    archived: node.isArchived,
    createdAt: node.createdAt,
    pushedAt: node.pushedAt ?? node.createdAt,
    language: node.primaryLanguage?.name ?? null,
    license: node.licenseInfo?.spdxId ?? null,
    release: node.latestRelease ? { tag: node.latestRelease.tagName, at: node.latestRelease.publishedAt } : null,
    topics: node.repositoryTopics.nodes.map((entry) => entry.topic.name),
    readme: (node.a?.text ?? node.b?.text ?? node.c?.text ?? '').slice(0, README_CHARS),
  };
}

const started = Date.now();
const elapsed = () => `${Math.round((Date.now() - started) / 1000)}s`;

console.log(`Searching GitHub: ${SEARCHES.length} queries, ${MIN_STARS}+ stars`);
let finished = 0;
await mapLimit(SEARCHES, 6, async (base) => {
  await searchRange(base, MIN_STARS, null);
  if (++finished % 10 === 0) console.log(`  ${finished}/${SEARCHES.length} queries, ${ids.size} repositories, ${elapsed()}`);
});
await addNamed();

const batches = chunk([...ids], DETAILS_BATCH);
console.log(`Reading ${ids.size} repositories in ${batches.length} batches`);
let read = 0;
const results = await mapLimit(batches, 6, async (batch) => {
  const data = await graphql<{ nodes: (RepoNode | null)[] }>(DETAILS, { ids: batch });
  if (++read % 50 === 0) console.log(`  ${read}/${batches.length} batches, ${elapsed()}`);
  return data.nodes.map(toCandidate);
});

const candidates = results
  .flat()
  .filter((candidate) => candidate !== null)
  .sort((a, b) => a.repo.localeCompare(b.repo, 'en'));

console.log(`Recognized ${await fillLicenses(candidates)} licenses that GitHub could not name`);

await mkdir('.cache', { recursive: true });
await writeFile('.cache/candidates.json', JSON.stringify({ collectedAt: new Date().toISOString(), candidates }));
console.log(`Saved ${candidates.length} candidates in ${elapsed()}`);
