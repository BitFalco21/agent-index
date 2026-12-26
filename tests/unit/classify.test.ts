import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, expect, test } from 'vitest';

const folder = mkdtempSync(join(tmpdir(), 'agent-index-'));
afterAll(() => rmSync(folder, { recursive: true }));

const candidate = (id: number, repo: string, extra = {}) => ({
  id,
  repo,
  ownerId: null,
  description: 'An MCP server that lets AI agents query Postgres',
  homepage: '',
  stars: 400,
  forks: 20,
  archived: false,
  createdAt: '2026-01-01T00:00:00Z',
  pushedAt: '2026-12-01T00:00:00Z',
  language: null,
  license: 'MIT',
  release: null,
  topics: [],
  readme: '',
  ...extra,
});

test('follows a repository by its ID, and trusts hand-written corrections, then reviews, then guesses', () => {
  const write = (path: string, value: unknown) => writeFileSync(join(folder, path), JSON.stringify(value));
  for (const name of ['data', '.cache']) mkdirSync(join(folder, name));
  write('data/exclude.json', [{ repo: 'bad/old-name', id: 1 }]);
  write('data/include.json', [
    { repo: 'good/tool', id: 2, category: 'memory' },
    { repo: 'taken/name', id: 3 },
    { repo: 'good/silent', id: 5 },
  ]);
  writeFileSync(
    join(folder, 'data/reviewed.tsv'),
    '2\tdata\tgood/tool\n6\tdata\tplain/tool\tsql query\n9\tmodels\tquiet/runner\n7\tnone\ta/course\n',
  );
  write('.cache/candidates.json', {
    collectedAt: '2026-12-26T00:00:00Z',
    candidates: [
      candidate(1, 'bad/new-name'),
      candidate(2, 'good/renamed', { stars: 5 }),
      candidate(4, 'taken/name', { stars: 5 }),
      candidate(5, 'good/silent', { description: '' }),
      candidate(6, 'plain/tool'),
      candidate(7, 'a/course'),
      candidate(9, 'quiet/runner', { description: 'Get up and running with large models' }),
      candidate(8, 'plain/unreviewed'),
    ],
  });
  execFileSync('node', [resolve('scripts/classify.ts')], { cwd: folder, stdio: 'ignore' });
  const listed = readFileSync(join(folder, 'data/catalog.ndjson'), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
  expect(listed.map(({ repo, category }) => [repo, category])).toEqual([
    ['good/renamed', 'memory'],
    ['plain/tool', 'data'],
    ['plain/unreviewed', 'data'],
    ['quiet/runner', 'models'],
  ]);
  expect(listed.map(({ keywords }) => keywords)).toEqual([[], ['sql', 'query'], [], []]);
});
