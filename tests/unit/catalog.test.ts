/** Checks the committed data, so a bad refresh or pull request fails before it is published. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { stripInvisible } from '../../scripts/lib/clean.ts';
import { toolId } from '../../src/lib/catalog.ts';
import { readCatalog, readMeta } from '../../src/lib/read-catalog.ts';
import { CATEGORIES, INTERFACES, isKeyOf, WORKS_WITH } from '../../src/lib/taxonomy.ts';

const tools = readCatalog();

describe('catalog', () => {
  it('has as many tools as it says', () => {
    expect(tools).toHaveLength(readMeta().total);
  });
  it('lists every repository once', () => {
    expect(new Set(tools.map((tool) => toolId(tool.repo))).size).toBe(tools.length);
  });
  it('contains only valid entries', () => {
    const problems = tools.flatMap((tool) => {
      const checks: [string, boolean][] = [
        ['repo', /^[\w.-]+\/[\w.-]+$/.test(tool.repo)],
        ['category', isKeyOf(CATEGORIES, tool.category)],
        ['interfaces', tool.interfaces.length > 0 && tool.interfaces.every((key) => isKeyOf(INTERFACES, key))],
        ['worksWith', tool.worksWith.every((key) => isKeyOf(WORKS_WITH, key))],
        ['description', tool.description.length >= 10 && tool.description === stripInvisible(tool.description)],
        ['homepage', tool.homepage === null || /^https?:\/\//.test(tool.homepage)],
        ['dates', !Number.isNaN(Date.parse(tool.createdAt)) && !Number.isNaN(Date.parse(tool.pushedAt))],
        ['install', tool.install.every((command) => !/[;&|`$<>\\]/.test(command))],
      ];
      return checks.filter(([, ok]) => !ok).map(([name]) => `${tool.repo}: ${name}`);
    });
    expect(problems).toEqual([]);
  });
  it.each(['include', 'exclude'])('has a well-formed %s list', (name) => {
    const entries = JSON.parse(readFileSync(`data/${name}.json`, 'utf8')) as { repo: string; id: number }[];
    const ids = entries.map((entry) => toolId(entry.repo));
    expect(ids.filter((id) => !/^[\w.-]+\/[\w.-]+$/.test(id))).toEqual([]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(entries.filter((entry) => !Number.isSafeInteger(entry.id))).toEqual([]);
    expect(new Set(entries.map((entry) => entry.id)).size).toBe(entries.length);
  });
});
