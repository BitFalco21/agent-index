import { defineConfig } from 'astro/config';

// Set SITE_URL when deploying so canonical links, the sitemap and social cards are absolute.
const site = process.env.SITE_URL;

export default defineConfig({
  ...(site && { site }),
  output: 'static',
  trailingSlash: 'never',
  build: { format: 'file', inlineStylesheets: 'never' },
  devToolbar: { enabled: false },
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  // The content security policy forbids inline code, so nothing may be inlined.
  vite: { build: { assetsInlineLimit: 0 } },
});
