/** Derives the files the browser and the Worker load from `data/catalog.ndjson`. */

import { mkdir, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { packIndex } from '../src/lib/packed.ts';
import { readCatalog, readMeta } from '../src/lib/read-catalog.ts';

const tools = readCatalog();
const meta = readMeta();
// Cloudflare's free plan allows 20,000 files per deployment, and each tool uses two.
if (tools.length > 9_000) throw new Error(`${tools.length} tools would not fit on the free plan.`);

await mkdir('src/generated', { recursive: true });
await mkdir('public/data', { recursive: true });
const packed = JSON.stringify(packIndex(tools, meta.collectedAt));
const bundled = JSON.stringify({ meta, tools });
await writeFile('public/data/index.json', packed);
await writeFile('src/generated/catalog.json', bundled);

const kb = (text: string) => `${Math.round(gzipSync(text).length / 1024)} KB gzipped`;
console.log(`${tools.length} tools. Browser index: ${kb(packed)}. Worker catalog: ${kb(bundled)}.`);
