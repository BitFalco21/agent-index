import type { APIRoute } from 'astro';
import { toolPath } from '../lib/catalog.ts';
import { readCatalog, readMeta } from '../lib/read-catalog.ts';
import { CATEGORIES, keysOf } from '../lib/taxonomy.ts';

export const GET: APIRoute = ({ site }) => {
  const paths = [
    '/',
    '/tools',
    '/agents',
    '/about',
    ...keysOf(CATEGORIES).map((key) => `/category/${key}`),
    ...readCatalog().map((tool) => toolPath(tool.repo)),
  ];
  const updated = readMeta().collectedAt.slice(0, 10);
  const urls = site ? paths.map((path) => `<url><loc>${new URL(path, site).href}</loc><lastmod>${updated}</lastmod></url>`) : [];
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>\n`,
  );
};
