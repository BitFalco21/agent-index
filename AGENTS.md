# Working on Agent Index

Notes for contributors and coding agents. `README.md` covers setup, deployment and where things live.

Prefer less code and few dependencies. Write plainly, for people who may not be developers.

## Check every change

```sh
npm run build && npm run lint && npm run check && npm test && npm run test:e2e
```

- Look at interface changes in light and dark, on a wide screen and on a phone.
- Stop `npm run preview` before building in the same folder. It can crash when `dist` is replaced.

## Design

- A framed column with hairlines, bold tight Libre Franklin, near-black or off-white, and one violet accent.
- Pill-shaped controls, isometric category icons (`src/lib/icons.ts`) and project logos from GitHub.
- Links that leave the site open in a new tab and show an arrow. Links to GitHub show its logo.

## Rules that are easy to break

- The content security policy in `public/_headers` forbids inline scripts and styles. Don't loosen it.
- Text from repositories is untrusted. Set it with `textContent`, clean it with `scripts/lib/clean.ts`, and keep `DATA_NOTICE` in what agents receive.
- Install commands are quoted, never run.
- The site, the API and the MCP server share `src/lib/search.ts`, so their results always match.
- In the browser, search runs in `src/scripts/search-worker.ts`. Keep heavy work off the main thread.
- MCP inputs are strict objects. A misspelled filter must fail, not return the whole catalog.
- Cloudflare's free plan allows about 10 ms of processing per request and 20,000 files per deployment. Each tool uses two files.
- The Worker does its slow work while it starts, which isn't billed. Cloudflare forbids responses, timers and random values there, so try such changes with `npm run preview`.
- Correct a tool's category in `data/reviewed.tsv` and its other labels in `data/include.json`, not in `data/catalog.ndjson`, which is generated.
- Entries in `data/include.json`, `data/exclude.json` and `data/reviewed.tsv` are matched by GitHub's permanent `id`, because names can be changed or taken over.
- Limit every repeat in a pattern that reads text from strangers. Unlimited ones can hang the refresh or the Worker.
