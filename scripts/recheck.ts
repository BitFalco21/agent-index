/**
 * Removes listed tools that GitHub has taken down, that another repository has replaced under the
 * same name, or whose package is reported as malware. Quick enough to run every day.
 */
import { readCatalog, readMeta } from '../src/lib/read-catalog.ts';
import { chunk, graphql, mapLimit } from './lib/github.ts';
import { findMalware, type Package, packageOf } from './lib/malware.ts';
import { saveCatalog } from './lib/save.ts';

const tools = readCatalog();
const removed = new Map<string, string>();

await mapLimit(chunk(tools, 100), 2, async (batch) => {
  const fields = batch.map(({ repo }, i) => {
    const [owner = '', name = ''] = repo.split('/');
    return `r${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) { databaseId isDisabled }`;
  });
  type Answer = Record<string, { databaseId: number; isDisabled: boolean } | null>;
  const data = await graphql<Answer>(`query { ${fields.join('\n')} }`);
  batch.forEach(({ repo, id }, i) => {
    const found = data[`r${i}`];
    if (!found) removed.set(repo, 'no longer on GitHub');
    else if (found.isDisabled) removed.set(repo, 'disabled by GitHub');
    else if (found.databaseId !== id) removed.set(repo, 'replaced by another repository');
  });
});
// More likely a GitHub problem than a real change.
if (removed.size > tools.length * 0.03) throw new Error(`${removed.size} tools seem to be gone. Nothing was changed.`);

const users = new Map<string, { entry: Package; repos: string[] }>();
for (const { repo, install } of tools) {
  for (const command of install) {
    const entry = packageOf(command);
    if (!entry) continue;
    const key = `${entry.ecosystem} ${entry.name}`;
    const known = users.get(key) ?? { entry, repos: [] };
    known.repos.push(repo);
    users.set(key, known);
  }
}
const packages = [...users.values()];
const malware = new Set(await findMalware(packages.map(({ entry }) => entry)));
for (const { entry, repos } of packages) {
  if (malware.has(entry)) for (const repo of repos) removed.set(repo, `${entry.name} is reported as malware`);
}

console.log(`Checked ${tools.length} tools and ${packages.length} packages. Removed ${removed.size}.`);
for (const [repo, reason] of removed) console.log(`  ${repo}: ${reason}`);
if (removed.size > 0) {
  await saveCatalog(
    tools.filter(({ repo }) => !removed.has(repo)),
    readMeta().collectedAt,
  );
}
