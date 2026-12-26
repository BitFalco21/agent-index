import { writeFile } from 'node:fs/promises';
import type { CatalogMeta, Tool } from '../../src/lib/catalog.ts';

export async function saveCatalog(tools: readonly Tool[], collectedAt: string): Promise<void> {
  const meta: CatalogMeta = { collectedAt, total: tools.length };
  await writeFile('data/catalog.ndjson', `${tools.map((tool) => JSON.stringify(tool)).join('\n')}\n`);
  await writeFile('data/meta.json', `${JSON.stringify(meta, null, 2)}\n`);
}
