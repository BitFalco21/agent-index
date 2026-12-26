import type { APIRoute } from 'astro';
import { DATA_NOTICE } from '../lib/present.ts';
import { readCatalog, readMeta } from '../lib/read-catalog.ts';

export const GET: APIRoute = () => Response.json({ ...readMeta(), notice: DATA_NOTICE, tools: readCatalog() });
