/** Build-time only: reads the catalog from disk. */
import { readFileSync } from 'node:fs';
import type { CatalogMeta, Tool } from './catalog.ts';

let tools: Tool[] | undefined;
let meta: CatalogMeta | undefined;

export function readCatalog(): Tool[] {
  tools ??= readFileSync('data/catalog.ndjson', 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as Tool);
  return tools;
}

export function readMeta(): CatalogMeta {
  meta ??= JSON.parse(readFileSync('data/meta.json', 'utf8')) as CatalogMeta;
  return meta;
}
