/** Turns `.cache/candidates.json` into `data/catalog.ndjson`, which the site, API and MCP server are built from. */
import { readFile } from 'node:fs/promises';
import type { Tool } from '../src/lib/catalog.ts';
import type { Category, Interface } from '../src/lib/taxonomy.ts';
import type { Candidate } from './lib/candidate.ts';
import { learnCategories, parseReviews } from './lib/category.ts';
import { cleanDescription, cleanHomepage } from './lib/clean.ts';
import { findInstallCommands } from './lib/install.ts';
import { interfacesOf, judge, worksWithOf } from './lib/rules.ts';
import { saveCatalog } from './lib/save.ts';

/** Entries are matched by GitHub's permanent ID, because a name can be changed or taken over. */
interface Entry {
  repo: string;
  id: number;
}

interface Include extends Entry {
  description?: string;
  license?: string;
  category?: Category;
  interfaces?: Interface[];
}

const readJson = async <T>(path: string): Promise<T> => JSON.parse(await readFile(path, 'utf8')) as T;

const { collectedAt, candidates } = await readJson<{ collectedAt: string; candidates: Candidate[] }>('.cache/candidates.json');
const includes = new Map((await readJson<Include[]>('data/include.json')).map((entry) => [entry.id, entry]));
const excludes = await readJson<Entry[]>('data/exclude.json');
const excluded = new Set<number | string | null>(excludes.flatMap((entry) => [entry.id, entry.repo.toLowerCase()]));

const reviews = parseReviews(await readFile('data/reviewed.tsv', 'utf8'));
const reviewOf = ({ id }: Candidate) => (id === null ? undefined : reviews.get(id));
const guessCategory = learnCategories(
  candidates.flatMap((candidate): [Candidate, Category][] => {
    const review = reviewOf(candidate);
    return review && review.category !== 'none' ? [[candidate, review.category]] : [];
  }),
);

const tools = new Map<string, Tool>();
const guessed: string[] = [];
const rejected: Record<string, number> = {};
const reject = (reason: string) => {
  rejected[reason] = (rejected[reason] ?? 0) + 1;
};

for (const candidate of candidates) {
  const id = candidate.repo.toLowerCase();
  const include = candidate.id === null ? undefined : includes.get(candidate.id);
  if (excluded.has(candidate.id) || excluded.has(id)) {
    reject('excluded by hand');
    continue;
  }
  const review = reviewOf(candidate);
  if (review?.category === 'none' && !include) {
    reject('reviewed, not a tool');
    continue;
  }
  const verdict = judge(candidate, collectedAt, include?.license);
  // A person or a review saw what the project does, even if its description never mentions agents.
  const vouched = include
    ? verdict.listed || verdict.reason !== 'license'
    : review && !verdict.listed && verdict.reason === 'no agent use';
  if (!verdict.listed && !vouched) {
    reject(verdict.reason);
    continue;
  }
  const description = include?.description ?? cleanDescription(candidate.description);
  if (description.length < 10) {
    console.warn(`  ${candidate.repo} is in data/include.json but has no description on GitHub. Write one there.`);
    reject('no description');
    continue;
  }
  let category = include?.category ?? review?.category;
  if (!category || category === 'none') {
    category = guessCategory(candidate);
    guessed.push(`${category}\t${candidate.repo}`);
  }
  const install = findInstallCommands(candidate.readme, candidate.repo);
  tools.set(id, {
    id: candidate.id,
    repo: candidate.repo,
    ownerId: candidate.ownerId ?? null,
    description,
    category,
    interfaces: include?.interfaces ?? interfacesOf(candidate, install),
    keywords: review?.keywords ?? [],
    worksWith: worksWithOf(candidate),
    topics: candidate.topics.filter((topic) => /^[a-z0-9-]{1,50}$/.test(topic)).slice(0, 12),
    stars: candidate.stars,
    forks: candidate.forks,
    language: candidate.language,
    license: include?.license ?? candidate.license ?? 'Unknown',
    homepage: cleanHomepage(candidate.homepage, candidate.repo),
    createdAt: candidate.createdAt.slice(0, 10),
    pushedAt: candidate.pushedAt.slice(0, 10),
    archived: candidate.archived,
    release: candidate.release
      ? { tag: candidate.release.tag.replace(/[^\w.@/+-]/g, '').slice(0, 40), at: candidate.release.at?.slice(0, 10) ?? null }
      : null,
    install,
  });
}

const sorted = [...tools.values()].sort((a, b) => (a.repo.toLowerCase() < b.repo.toLowerCase() ? -1 : 1));

// A refresh that loses a lot of entries is more likely a GitHub problem than a real change.
const previous = await readFile('data/catalog.ndjson', 'utf8').then(
  (text) => text.trim().split('\n').length,
  () => 0,
);
if (sorted.length < previous * 0.8 && !process.argv.includes('--force')) {
  throw new Error(`Only ${sorted.length} tools, down from ${previous}. Pass --force if that is intended.`);
}

await saveCatalog(sorted, collectedAt);
console.log(`Listed ${sorted.length} of ${candidates.length} candidates. Left out:`, rejected);
if (guessed.length > 0) console.log(`Guessed the category of ${guessed.length} new tools:\n  ${guessed.join('\n  ')}`);
