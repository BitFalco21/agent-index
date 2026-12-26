import { licenseKind, logoUrl, repoName, repoOwner, toolId, toolPath } from '../lib/catalog.ts';
import { formatDate, formatNumber } from '../lib/format.ts';
import type { SearchableTool } from '../lib/search.ts';
import { CATEGORIES, INTERFACES, LICENSE_KINDS, WORKS_WITH } from '../lib/taxonomy.ts';
import { compareHref, MAX_COMPARE, readCompare, writeCompare } from './compare-list.ts';
import { findTools } from './index-client.ts';

const table = document.querySelector<HTMLElement>('[data-compare-table]');
const empty = document.querySelector<HTMLElement>('[data-compare-empty]');
const message = document.querySelector<HTMLElement>('[data-compare-message]');
const howTo = message?.textContent ?? '';

const labels = (keys: readonly string[], vocabulary: Record<string, { label: string }>) =>
  keys.map((key) => vocabulary[key]?.label ?? key).join(', ') || 'None noted';

const FACTS: [string, (tool: SearchableTool) => string][] = [
  ['Description', (tool) => tool.description],
  ['Stars', (tool) => formatNumber(tool.stars)],
  ['Category', (tool) => CATEGORIES[tool.category].label],
  ['Used as', (tool) => labels(tool.interfaces, INTERFACES)],
  ['Mentions', (tool) => labels(tool.worksWith, WORKS_WITH)],
  ['Language', (tool) => tool.language ?? 'Not detected'],
  ['License', (tool) => `${tool.license}, ${LICENSE_KINDS[licenseKind(tool.license)].label.toLowerCase()}`],
  ['Last push', (tool) => (tool.archived ? 'Archived' : formatDate(tool.pushedAt))],
  ['Created', (tool) => formatDate(tool.createdAt)],
];

function cell(tag: 'th' | 'td', text: string, scope?: 'row' | 'col'): HTMLTableCellElement {
  const element = document.createElement(tag);
  element.textContent = text;
  if (scope) element.scope = scope;
  return element;
}

function build(tools: SearchableTool[], remove: (repo: string) => void): HTMLTableElement {
  const element = document.createElement('table');
  element.className = 'comparison';
  const corner = document.createElement('td');
  const head = element.createTHead().insertRow();
  head.append(corner);
  for (const tool of tools) {
    const th = cell('th', '', 'col');
    const link = document.createElement('a');
    link.href = toolPath(tool.repo);
    link.textContent = repoName(tool.repo);
    const owner = document.createElement('small');
    owner.textContent = repoOwner(tool.repo);
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Remove';
    button.setAttribute('aria-label', `Remove ${repoName(tool.repo)}`);
    button.addEventListener('click', () => remove(tool.repo));
    if (tool.ownerId) {
      const logo = document.createElement('img');
      logo.className = 'logo';
      logo.width = logo.height = 48;
      logo.alt = '';
      logo.referrerPolicy = 'no-referrer';
      logo.src = logoUrl(tool.ownerId, 96);
      th.append(logo);
    }
    th.append(link, owner, button);
    head.append(th);
  }
  const body = element.createTBody();
  const mostStars = Math.max(...tools.map((tool) => tool.stars));
  for (const [label, read] of FACTS) {
    const row = body.insertRow();
    row.append(cell('th', label, 'row'));
    for (const tool of tools) {
      const td = cell('td', read(tool));
      if (label === 'Stars' && tools.length > 1 && tool.stars === mostStars) td.className = 'best';
      row.append(td);
    }
  }
  return element;
}

async function show(): Promise<void> {
  if (!table || !empty || !message) return;
  const fromUrl = new URLSearchParams(location.search).get('repos');
  const wanted = (fromUrl === null ? readCompare() : fromUrl.split(',')).map(toolId).filter(Boolean).slice(0, MAX_COMPARE);
  if (wanted.length === 0) {
    table.replaceChildren();
    message.textContent = howTo;
    empty.hidden = false;
    return;
  }
  if (table.childElementCount === 0) message.textContent = 'Loading the tools…';
  try {
    const chosen = await findTools([...new Set(wanted)]);
    empty.hidden = chosen.length > 1;
    if (chosen.length < 2)
      message.textContent =
        chosen.length === 0 ? 'None of those repositories are in the index.' : 'Add at least one more tool to compare.';
    table.replaceChildren(
      ...(chosen.length > 0
        ? [
            build(chosen, (repo) => {
              const rest = chosen.map((tool) => tool.repo).filter((item) => item !== repo);
              writeCompare(rest);
              history.replaceState(null, '', compareHref(rest));
              void show();
              document.querySelector<HTMLElement>('[data-compare-table]')?.focus();
            }),
          ]
        : []),
    );
  } catch {
    empty.hidden = false;
    message.textContent = 'The index could not be loaded. Check your connection and reload the page.';
  }
}

void show();
