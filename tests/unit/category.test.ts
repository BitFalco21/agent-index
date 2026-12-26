import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Candidate } from '../../scripts/lib/candidate.ts';
import { learnCategories, parseReviews } from '../../scripts/lib/category.ts';
import type { Category } from '../../src/lib/taxonomy.ts';

const project = (repo: string, description: string) => ({ repo, description, topics: [], readme: '' }) as unknown as Candidate;

describe('reviewed categories', () => {
  it('reads every line of the real file', () => {
    const text = readFileSync('data/reviewed.tsv', 'utf8');
    expect(parseReviews(text).size).toBe(text.trim().split('\n').length);
  });
  it('refuses a category that does not exist', () => {
    expect(() => parseReviews('12\tnonsense\ta/b\n')).toThrow('Bad review');
    expect(() => parseReviews('12\tconstructor\ta/b\n')).toThrow('Bad review');
    expect(() => parseReviews('x\tdata\ta/b\n')).toThrow('Bad review');
  });
});

describe('guessing the category of a new project', () => {
  const guess = learnCategories([
    [project('a/pg', 'Query Postgres databases with SQL'), 'data'],
    [project('a/duck', 'SQL analytics for warehouses'), 'data'],
    [project('a/click', 'Browser automation with Playwright'), 'browsers'],
    [project('a/tabs', 'Control Chrome from an agent'), 'browsers'],
  ] satisfies [Candidate, Category][]);
  it('follows the words of similar projects', () => {
    expect(guess(project('b/lite', 'SQL queries for SQLite databases'))).toBe('data');
    expect(guess(project('b/web', 'Playwright browser for agents'))).toBe('browsers');
  });
  it('copes with hostile text', () => {
    const started = performance.now();
    guess({ ...project('b/x', '('.repeat(50_000)), readme: '<('.repeat(50_000) });
    expect(performance.now() - started).toBeLessThan(1000);
  });
});
