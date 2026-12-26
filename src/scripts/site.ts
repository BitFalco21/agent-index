/** Behaviour every page shares: theme, copy buttons and the search dialog. */
import { repoName, repoOwner, toolPath } from '../lib/catalog.ts';
import { formatCompact, plural } from '../lib/format.ts';
import { EMPTY_FILTERS } from '../lib/search.ts';
import { prepareIndex, searchIndex } from './index-client.ts';

document.querySelector('[data-theme-toggle]')?.addEventListener('click', () => {
  const root = document.documentElement;
  const systemDark = matchMedia('(prefers-color-scheme: dark)').matches;
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : systemDark;
  root.dataset.theme = dark ? 'light' : 'dark';
  try {
    localStorage.setItem('theme', root.dataset.theme);
  } catch {
    // The choice just won't be remembered.
  }
});

for (const code of document.querySelectorAll<HTMLElement>('[data-template]')) {
  code.textContent = (code.dataset.template ?? '').replaceAll('{origin}', location.origin);
}

document.addEventListener('click', async (event) => {
  const button = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('[data-copy]') : null;
  const text = button?.parentElement?.querySelector('code')?.textContent;
  if (!button || !text) return;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied';
  } catch {
    button.textContent = 'Press Ctrl C';
    const code = button.parentElement?.querySelector('code');
    if (code) getSelection()?.selectAllChildren(code);
  }
  setTimeout(() => (button.textContent = 'Copy'), 1800);
});

// Reaching for a search box or a filtered link is a good sign that the index is needed next.
const wantsIndex = (event: Event) => {
  if (event.target instanceof Element && event.target.closest('form[action="/tools"], a[href^="/tools?"], [data-open-search]')) {
    document.removeEventListener('focusin', wantsIndex);
    document.removeEventListener('pointerover', wantsIndex);
    prepareIndex();
  }
};
document.addEventListener('focusin', wantsIndex);
document.addEventListener('pointerover', wantsIndex, { passive: true });

const dialog = document.querySelector<HTMLDialogElement>('#search');
const input = dialog?.querySelector('input');
const list = dialog?.querySelector('ul');
const status = dialog?.querySelector('.status');

if (/Mac|iPhone|iPad/.test(navigator.userAgent)) {
  for (const key of document.querySelectorAll('[data-shortcut]')) key.textContent = '⌘ K';
}

if (dialog && input && list && status) {
  let selected = -1;

  const select = (next: number) => {
    const options = [...list.children];
    selected = options.length === 0 ? -1 : (next + options.length) % options.length;
    for (const [i, option] of options.entries()) option.setAttribute('aria-selected', String(i === selected));
    const current = options[selected];
    if (current) {
      input.setAttribute('aria-activedescendant', current.id);
      current.scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  };

  const update = async () => {
    const query = input.value.trim();
    if (!query) {
      list.replaceChildren();
      input.setAttribute('aria-expanded', 'false');
      status.textContent = 'Search by name, or by what you need: “postgres”, “browser automation”, “memory”.';
      select(-1);
      return;
    }
    try {
      const { items, total, exact } = await searchIndex({ ...EMPTY_FILTERS, q: query }, 0, 7);
      if (input.value.trim() !== query) return;
      list.replaceChildren(
        ...items.map((tool, i) => {
          const option = document.createElement('li');
          option.id = `result-${i}`;
          option.role = 'option';
          option.dataset.href = toolPath(tool.repo);
          const name = document.createElement('strong');
          name.textContent = repoName(tool.repo);
          const stars = document.createElement('span');
          stars.textContent = `${repoOwner(tool.repo)}, ${formatCompact(tool.stars)} stars`;
          const description = document.createElement('small');
          description.textContent = tool.description;
          option.append(name, stars, description);
          return option;
        }),
      );
      input.setAttribute('aria-expanded', String(items.length > 0));
      status.textContent =
        total === 0
          ? 'Nothing matches. Try fewer or simpler words.'
          : `${plural(total, exact ? 'match' : 'partial match', exact ? 'matches' : 'partial matches')}. Press Enter to open, or Ctrl Enter to see all.`;
      select(items.length > 0 ? 0 : -1);
    } catch {
      status.textContent = 'The index could not be loaded. Check your connection, or press Enter to try the full page.';
    }
  };

  const open = () => {
    if (dialog.open) return;
    dialog.showModal();
    input.select();
    void update();
  };
  const follow = (option: Element | undefined) => {
    const href = option instanceof HTMLElement ? option.dataset.href : undefined;
    if (href) location.assign(href);
  };

  document.querySelector('[data-open-search]')?.addEventListener('click', open);
  dialog.querySelector('[data-close-search]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
  input.addEventListener('input', () => void update());
  input.addEventListener('keydown', (event) => {
    // Enter also confirms a word while typing Chinese, Japanese or Korean.
    if (event.isComposing) return;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      select(selected + (event.key === 'ArrowDown' ? 1 : -1));
    } else if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && selected >= 0) {
      event.preventDefault();
      follow(list.children[selected]);
    } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      input.form?.requestSubmit();
    }
  });
  list.addEventListener('click', (event) => {
    if (event.target instanceof Element) follow(event.target.closest('[role=option]') ?? undefined);
  });
  document.addEventListener('keydown', (event) => {
    const typing = event.target instanceof Element && event.target.closest('input, textarea, select');
    if ((event.key === 'k' && (event.ctrlKey || event.metaKey)) || (event.key === '/' && !typing)) {
      event.preventDefault();
      const field = document.querySelector<HTMLInputElement>('[data-page-search]');
      if (event.key === '/' && field) field.focus();
      else open();
    }
  });
}
