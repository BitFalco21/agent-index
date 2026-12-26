/** The live list on /tools. The address bar always holds the full state, so every view can be shared. */
import { repoName } from '../lib/catalog.ts';
import { formatNumber, plural } from '../lib/format.ts';
import type { toSummary } from '../lib/present.ts';
import { type RowTool, rowText } from '../lib/row.ts';
import {
  EMPTY_FILTERS,
  FACETS,
  type Facet,
  type FacetCounts,
  type Filters,
  filtersToParams,
  PAGE_SIZE,
  parseFilters,
  type SearchResult,
} from '../lib/search.ts';
import { isKeyOf, SORTS } from '../lib/taxonomy.ts';
import { compareHref, MAX_COMPARE, readCompare, writeCompare } from './compare-list.ts';
import { prepareIndex, searchIndex } from './index-client.ts';

function need<T extends Element>(selector: string, root: ParentNode = document): T {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
}

const search = need<HTMLInputElement>('#q');
const form = need<HTMLFormElement>('#filters');
const sort = need<HTMLSelectElement>('[data-sort]');
const results = need<HTMLOListElement>('[data-results]');
const summary = need<HTMLElement>('[data-summary]');
const chips = need<HTMLElement>('[data-chips]');
const empty = need<HTMLElement>('[data-empty]');
const more = need<HTMLButtonElement>('[data-more]');
const template = need<HTMLTemplateElement>('#row-template');
const sheet = need<HTMLDialogElement>('#filter-sheet');
const filterHome = need<HTMLElement>('[data-filter-home]');
const filterCount = need<HTMLElement>('[data-filter-count]');
const tray = need<HTMLElement>('[data-tray]');

let filters: Filters = parseFilters(new URLSearchParams(location.search)).filters;
let compared = readCompare();
let shown = 0;
let ready = false;
/** The number of the latest request, so that slower, older answers are dropped. */
let latest = 0;
let previewed = 0;

function renderRow(tool: RowTool, collectedAt: string): DocumentFragment {
  const row = template.content.cloneNode(true) as DocumentFragment;
  const text = rowText(tool, collectedAt);
  const slot = (name: string) => need<HTMLElement>(`[data-slot="${name}"]`, row);
  need<HTMLElement>('[class*="row"]', row).dataset.repo = tool.repo;
  need<HTMLAnchorElement>('[data-slot="link"]', row).href = text.href;
  need<HTMLAnchorElement>('[data-slot="github"]', row).href = text.github;
  slot('github-name').textContent = text.name;
  if (text.logo) need<HTMLImageElement>('[data-slot="logo"]', row).src = text.logo;
  slot('name').textContent = text.name;
  slot('owner').textContent = text.owner;
  slot('stars').textContent = text.stars;
  slot('stars-wrap').title = text.starsFull;
  slot('description').textContent = text.description;
  slot('category').textContent = text.category;
  slot('interfaces').textContent = text.interfaces;
  slot('language').textContent = text.language;
  slot('language').hidden = !text.language;
  slot('license').textContent = text.license;
  slot('updated').textContent = text.updated;
  slot('updated').dataset.activity = text.activity;
  slot('compare-name').textContent = ` ${text.name}`;
  need<HTMLInputElement>('[data-compare]', row).checked = compared.includes(tool.repo);
  return row;
}

function fillControls(): void {
  if (search.value.trim() !== filters.q) search.value = filters.q;
  sort.value = filters.sort;
  for (const input of form.querySelectorAll('input')) {
    input.checked =
      input.name === 'minStars'
        ? Number(input.value) === filters.minStars
        : (filters[input.name as Facet] as string[]).includes(input.value);
  }
}

function renderChips(): void {
  const active = FACETS.flatMap((facet) => filters[facet].map((value) => ({ facet, value })));
  const items = active.map(({ facet, value }) => {
    const input = form.querySelector<HTMLInputElement>(`input[name="${facet}"][value="${CSS.escape(value)}"]`);
    const label = input?.parentElement?.querySelector('span')?.textContent ?? value;
    return chip(label, () => ({ ...filters, [facet]: (filters[facet] as string[]).filter((item) => item !== value) }));
  });
  if (filters.minStars > 0) items.push(chip(`${formatNumber(filters.minStars)}+ stars`, () => ({ ...filters, minStars: 0 })));
  filterCount.hidden = items.length === 0;
  filterCount.textContent = String(items.length);
  if (items.length > 1) {
    const reset = chip('Clear all', () => ({ ...EMPTY_FILTERS, q: filters.q, sort: filters.sort }));
    reset.querySelector('button')?.classList.add('reset');
    items.push(reset);
  }
  chips.replaceChildren(...items);
}

function chip(label: string, next: () => Filters): HTMLLIElement {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  if (label !== 'Clear all') button.setAttribute('aria-label', `Remove filter: ${label}`);
  button.addEventListener('click', () => {
    apply(next());
    search.focus({ preventScroll: true });
  });
  item.append(button);
  return item;
}

function renderCounts(counts: FacetCounts): void {
  for (const list of form.querySelectorAll<HTMLElement>('[data-facet]')) {
    const bucket = counts[list.dataset.facet as Facet];
    for (const item of list.children) {
      const count = bucket[item.querySelector('input')?.value ?? ''] ?? 0;
      item.classList.toggle('none', count === 0);
      const label = item.querySelector('[data-count]');
      if (label) label.textContent = formatNumber(count);
    }
  }
}

type Page = SearchResult<RowTool> & { collectedAt: string };

interface ApiPage {
  total: number;
  matchedEveryWord: boolean;
  collectedAt: string;
  tools: (ReturnType<typeof toSummary> & { ownerId: number | null })[];
}

function showPage({ total, items, exact, collectedAt }: Page, append: boolean): void {
  const rows = document.createDocumentFragment();
  for (const tool of items) rows.append(renderRow(tool, collectedAt));
  if (append) {
    const firstNew = rows.querySelector('a');
    results.append(rows);
    firstNew?.focus({ preventScroll: true });
  } else {
    results.replaceChildren(rows);
  }
  shown = append ? shown + items.length : items.length;
  delete summary.dataset.loading;
  document.documentElement.classList.remove('filtering');
  summary.textContent =
    exact || total === 0
      ? plural(total, 'tool')
      : `No exact match. ${plural(total, 'tool matches', 'tools match')} some of your words`;
  empty.hidden = total > 0;
  more.hidden = shown >= total;
  more.textContent = `Show ${Math.min(PAGE_SIZE, total - shown)} more of ${formatNumber(total)}`;
}

async function render(append = false): Promise<void> {
  const request = ++latest;
  fillControls();
  renderChips();
  if (!ready) {
    summary.textContent = 'Loading the index…';
    summary.dataset.loading = '';
  }
  try {
    const page = await searchIndex(filters, append ? shown : 0, PAGE_SIZE, !append || !ready);
    ready = true;
    if (request !== latest) return;
    if (page.counts) renderCounts(page.counts);
    if (request !== previewed) showPage(page, append);
  } catch {
    if (request !== latest) return;
    delete summary.dataset.loading;
    document.documentElement.classList.remove('filtering');
    more.hidden = true;
    if (request === previewed) return;
    results.replaceChildren();
    summary.textContent = 'The live index could not be loaded. Check your connection and reload the page.';
  }
}

async function preview(): Promise<void> {
  const request = latest;
  const params = filtersToParams(filters);
  params.set('limit', String(PAGE_SIZE));
  // If this fails, the index follows anyway.
  const page = await fetch(`/api/v1/tools?${params}`)
    .then((response) => (response.ok ? (response.json() as Promise<ApiPage>) : null))
    .catch(() => null);
  if (!page || ready || request !== latest) return;
  const { total, matchedEveryWord, collectedAt, tools } = page;
  previewed = request;
  const items = tools.map((tool) => ({ ...tool, pushedAt: tool.lastPush, archived: tool.activity === 'archived' }));
  showPage({ total, items, exact: matchedEveryWord, collectedAt }, false);
}

function apply(next: Filters, { replace = false } = {}): void {
  filters = next;
  const query = filtersToParams(filters).toString().replaceAll('%2C', ',');
  const url = `${location.pathname}${query ? `?${query}` : ''}`;
  if (replace) history.replaceState(null, '', url);
  else history.pushState(null, '', url);
  void render();
}

function readControls(): Filters {
  const values = new FormData(form);
  const next = { ...filters, minStars: Number(values.get('minStars') ?? 0) };
  for (const facet of FACETS) {
    const listed = new Set([...form.querySelectorAll<HTMLInputElement>(`input[name="${facet}"]`)].map((input) => input.value));
    // Keeps values that came from a shared link but have no checkbox, such as a rare language.
    const unlisted = (filters[facet] as string[]).filter((value) => !listed.has(value));
    Object.assign(next, { [facet]: [...(values.getAll(facet) as string[]), ...unlisted] });
  }
  return next;
}

search.addEventListener('input', () => apply({ ...filters, q: search.value.trim() }, { replace: true }));
need('#search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  search.blur();
});
form.addEventListener('change', () => apply(readControls()));
sort.addEventListener('change', () => apply({ ...filters, sort: isKeyOf(SORTS, sort.value) ? sort.value : 'relevance' }));
more.addEventListener('click', () => void render(true));
window.addEventListener('popstate', () => {
  filters = parseFilters(new URLSearchParams(location.search)).filters;
  void render();
});
for (const button of document.querySelectorAll('[data-clear]')) {
  button.addEventListener('click', () => apply({ ...EMPTY_FILTERS }));
}
for (const button of form.querySelectorAll<HTMLButtonElement>('[data-expand]')) {
  const label = button.textContent ?? '';
  button.addEventListener('click', () => {
    const isShort = button.previousElementSibling?.classList.toggle('short') ?? false;
    button.textContent = isShort ? label : 'Show fewer';
    button.setAttribute('aria-expanded', String(!isShort));
  });
}

need('[data-open-filters]').addEventListener('click', () => {
  need('[data-sheet-body]', sheet).append(form);
  sheet.showModal();
});
need('[data-close-filters]').addEventListener('click', () => sheet.close());
sheet.addEventListener('close', () => {
  filterHome.append(form);
  scrollTo({ top: 0 });
});
matchMedia('(min-width: 60.01rem)').addEventListener('change', () => sheet.close());

function renderTray(): void {
  tray.hidden = compared.length === 0;
  need('[data-tray-text]', tray).textContent =
    compared.length === 1
      ? `${repoName(compared[0] ?? '')} picked. Add one more.`
      : compared.length === MAX_COMPARE
        ? `${MAX_COMPARE} picked, the most you can compare`
        : `${compared.length} picked`;
  const link = need<HTMLAnchorElement>('[data-tray-link]', tray);
  link.href = compareHref(compared);
  link.toggleAttribute('aria-disabled', compared.length < 2);
  for (const box of results.querySelectorAll<HTMLInputElement>('[data-compare]')) {
    const repo = box.closest<HTMLElement>('[data-repo]')?.dataset.repo ?? '';
    box.checked = compared.includes(repo);
    box.disabled = !box.checked && compared.length >= MAX_COMPARE;
  }
}
results.addEventListener('change', (event) => {
  const box = event.target;
  if (!(box instanceof HTMLInputElement) || !box.matches('[data-compare]')) return;
  const repo = box.closest<HTMLElement>('[data-repo]')?.dataset.repo;
  if (!repo) return;
  compared = box.checked ? [...compared, repo].slice(0, MAX_COMPARE) : compared.filter((item) => item !== repo);
  writeCompare(compared);
  renderTray();
});
need('[data-tray-clear]').addEventListener('click', () => {
  compared = [];
  writeCompare(compared);
  renderTray();
});

if (filtersToParams(filters).size === 0) {
  shown = results.children.length;
  document.documentElement.classList.remove('filtering');
  fillControls();
  renderTray();
  if (document.readyState === 'complete') prepareIndex();
  else addEventListener('load', prepareIndex, { once: true });
} else {
  void render();
  void preview();
}
// Going back can restore this page as it was, while the picks changed on the compare page.
window.addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  compared = readCompare();
  renderTray();
});
new MutationObserver(renderTray).observe(results, { childList: true });
