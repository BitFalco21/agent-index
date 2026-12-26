# Contributing

## Add or correct a tool

Add an entry to `data/include.json`. `repo` and `id` are required. The `id` is GitHub's permanent number for the repository, so an entry can't end up on a different project after a rename. Find it at `https://api.github.com/repos/owner/name`, on the first `"id"` line. Anything else you set overrides the automatic label.

```json
{ "repo": "owner/name", "id": 123456789, "category": "memory", "interfaces": ["mcp", "library"] }
```

Valid values are in `src/lib/taxonomy.ts`. A tool needs an open-source license, an English description and a real use for agents. It can have fewer than 300 stars if you add it here.

If GitHub can't detect a project's license but it has one, set `license` to its SPDX identifier and link to the license file in your pull request.

`data/reviewed.tsv` holds the reviewed category of every project, or `none` for one that is not a tool. Its columns are separated by tabs: GitHub ID, category, name, and optional search words that the project's own description lacks. A reviewed project is listed even if its description never mentions agents. An entry in `data/include.json` wins over it. A project in neither gets a guess, learned from the reviewed ones, and `npm run classify` prints those so that someone can review them and add a line.

To remove a tool, add it to `data/exclude.json` with its `repo`, `id` and a `reason`. It stays out even if it is renamed.

Don't edit `data/catalog.ndjson` by hand, because the next refresh would overwrite it.

## Change the code

- Filters are defined once, in `src/lib/taxonomy.ts`. The site, API, MCP server and API schema all follow it.
- The content security policy forbids inline scripts and styles. Keep both in files.
- Everything in the catalog was written by strangers. Use `textContent`, never `innerHTML`, and clean new text fields in `scripts/lib/clean.ts`.
- If you change a listing rule, add a case to `tests/unit/rules.test.ts`.

Run the checks listed in the README before opening a pull request. The maintainer reviews every pull request before it is merged.
