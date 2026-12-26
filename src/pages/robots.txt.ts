import type { APIRoute } from 'astro';

export const GET: APIRoute = ({ site }) =>
  new Response(
    `# Agents and crawlers are welcome. Start with /llms.txt, or use /mcp and /api/v1/tools.\nUser-agent: *\nAllow: /\n${site ? `\nSitemap: ${new URL('/sitemap.xml', site).href}\n` : ''}`,
  );
