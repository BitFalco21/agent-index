<div align="center">
  <img src="public/favicon.svg" width="72" alt="">
  <h1>Agent Index</h1>
  <p><strong>Find the right open-source tool for your AI agent.</strong></p>
  <p>
    <a href="https://agent-index.open-tools.workers.dev"><strong>Open the site</strong></a> ·
    <a href="#connect-your-agent">Connect your agent</a> ·
    <a href="#run-it">Run it</a> ·
    <a href="#deploy-for-free">Deploy</a> ·
    <a href="#how-it-works">How it works</a> ·
    <a href="CONTRIBUTING.md">Contribute</a>
  </p>
</div>

[![The Agent Index homepage, with a search box and a disc where each dot is a tool](.github/homepage.png)](https://agent-index.open-tools.workers.dev)

Agent Index is a searchable directory of more than 7,000 open-source tools for AI agents. It covers MCP servers, agent frameworks, skills, browsers, sandboxes, memory and more.

## What you get

**For people:** a fast site with search, filters, side-by-side comparison and full keyboard support, in light and dark.

**For agents:** the same data through an MCP server, a JSON API, Markdown pages and `llms.txt`.

**For privacy:** no accounts, cookies, analytics or ads.

> [!WARNING]
> Being listed doesn't mean a project is safe. Automatic checks remove known malware and suspicious projects, but some can slip through. Check a repository before you run it.

## Connect your agent

In Claude Code:

```sh
claude mcp add --transport http agent-index https://agent-index.open-tools.workers.dev/mcp
```

In any other MCP client, add `https://agent-index.open-tools.workers.dev/mcp` as a remote (HTTP) server. It's free, read-only and needs no key.

Then ask for what you need, such as "find me a tool for long-term memory". You can also use the [JSON API](https://agent-index.open-tools.workers.dev/openapi.json) or [`llms.txt`](https://agent-index.open-tools.workers.dev/llms.txt).

## Run it

You need Node 22.23.4 or newer.

```sh
npm install
npm run dev        # site only, at http://localhost:4321
```

The API and MCP server run in a Cloudflare Worker. To run everything together, as in production:

```sh
npm run build
npm run preview    # http://localhost:8787
claude mcp add --transport http agent-index-local http://localhost:8787/mcp
```

## Deploy for free

The site fits Cloudflare's free Workers plan. Pages are static files, and only `/api/*` and `/mcp` run code.

```sh
npx wrangler login
SITE_URL=https://your-domain.example npm run build
npm run deploy
```

On your own domain, Cloudflare can block AI agents and crawlers. This site is made for them, so go to **Security > Settings**, filter by **Bot traffic**, allow all AI crawlers and agents, and keep Bot Fight Mode off.

To deploy from GitHub Actions, set the repository variable `SITE_URL` and the secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. The catalog then refreshes and redeploys every Monday. On the other days, a short check removes tools that GitHub has taken down or whose package is reported as malware.

## How it works

```
GitHub ──collect──▶ .cache/candidates.json ──classify──▶ data/catalog.ndjson
                                                              │
                                    ┌─────────────────────────┴──────────┐
                              static pages                        Worker: /api, /mcp
```

| Path                                     | What it holds                                         |
| ---------------------------------------- | ----------------------------------------------------- |
| `data/catalog.ndjson`                    | The catalog, one tool per line                        |
| `data/include.json`, `data/exclude.json` | Hand-made additions, corrections and removals         |
| `data/reviewed.tsv`                      | Reviewed categories and search words, by GitHub ID    |
| `scripts/lib/sources.ts`                 | What gets searched on GitHub                          |
| `scripts/lib/rules.ts`                   | What gets listed, and how it is labelled              |
| `scripts/lib/category.ts`                | Guesses the category of projects not yet reviewed     |
| `scripts/recheck.ts`                     | The daily safety check                                |
| `src/lib/taxonomy.ts`                    | Every filter and its meaning                          |
| `src/lib/search.ts`                      | The search engine shared by the site, the API and MCP |
| `src/scripts/search-worker.ts`           | Runs that engine in the browser, on its own thread    |
| `worker/`                                | The API and MCP server                                |

To refresh the data yourself, sign in with `gh auth login` or set `GITHUB_TOKEN`, then run `npm run refresh`. It takes about 10 to 15 minutes, and pauses by itself if your hourly GitHub allowance runs out.

## Check your changes

```sh
npm run lint && npm run check && npm test
npm run build && npm run test:e2e
```

## Contribute

See [CONTRIBUTING.md](CONTRIBUTING.md) to add or correct a tool, and [SECURITY.md](SECURITY.md) to report a vulnerability.

The code is under the [MIT license](LICENSE). Descriptions belong to the projects they describe.
