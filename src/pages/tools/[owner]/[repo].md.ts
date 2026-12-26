import type { APIRoute } from 'astro';
import { type Tool, toolId } from '../../../lib/catalog.ts';
import { toMarkdown } from '../../../lib/present.ts';
import { readCatalog, readMeta } from '../../../lib/read-catalog.ts';

export function getStaticPaths() {
  return readCatalog().map((tool) => {
    const [owner, repo] = toolId(tool.repo).split('/');
    return { params: { owner, repo }, props: { tool } };
  });
}

export const GET: APIRoute<{ tool: Tool }> = ({ props }) => new Response(toMarkdown(props.tool, readMeta().collectedAt));
