import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

/** Fails a test on any script error or blocked resource, which also proves the security policy fits. */
test.beforeEach(async ({ page }) => {
  // Logos come from GitHub. Tests shouldn't depend on it.
  await page.route('https://avatars.githubusercontent.com/**', (route) =>
    route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg"/>' }),
  );
  page.on('pageerror', (error) => {
    // Chrome cancels page transitions when the emulated phone screen changes size.
    if (error.message.includes('Transition was')) return;
    throw error;
  });
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('404')) throw new Error(message.text());
  });
});

const names = (page: Page) => page.locator('[data-results] h3 a');
const summary = (page: Page) => page.locator('[data-summary]');

test('home leads to a search', async ({ page }) => {
  await page.goto('/');
  await page.locator('#home-q').fill('browser automation');
  await page.getByRole('main').getByRole('button', { name: 'Search' }).click();
  await expect(page).toHaveURL(/\/tools\?q=browser/);
  await expect(page.locator('#q')).toHaveValue('browser automation');
  await expect(summary(page)).toContainText('tools');
  await expect(names(page).first()).toBeVisible();
});

test('filters combine, live in the address and survive the back button', async ({ page, isMobile }) => {
  await page.goto('/tools');
  await expect(page.locator('[data-more]')).toBeVisible();
  const all = await summary(page).textContent();
  if (isMobile) await page.getByRole('button', { name: 'Filters' }).click();
  await page.locator('input[name=interface][value=mcp]').check();
  await page.locator('input[name=category][value=memory]').check();
  if (isMobile) await page.getByRole('button', { name: 'Show results' }).click();
  await expect(page).toHaveURL(/category=memory&interface=mcp/);
  await expect(page.locator('[data-chips] li')).toHaveCount(3);
  await expect(summary(page)).not.toHaveText(all ?? '');
  await page.goBack();
  await expect(page).not.toHaveURL(/category/);
  await expect(page.locator('input[name=category][value=memory]')).not.toBeChecked();
  await page.getByRole('button', { name: 'Remove filter: MCP server' }).click();
  await expect(summary(page)).toHaveText(all ?? '');
});

test('shows more results and an empty state', async ({ page }) => {
  await page.goto('/tools');
  await expect(names(page)).toHaveCount(40);
  await page.locator('[data-more]').click();
  await expect(names(page)).toHaveCount(80);
  await page.locator('#q').fill('zzzqqqxxx');
  await expect(page.getByRole('heading', { name: 'Nothing matches all of that' })).toBeVisible();
  await page.locator('[data-empty] [data-clear]').click();
  await expect(names(page)).toHaveCount(40);
});

test('keeps the first rows on a plain visit and never shows wrong ones on a filtered link', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/data/index.json', async (route) => {
    await held;
    await route.continue();
  });
  let answer = () => {};
  const heldApi = new Promise<void>((resolve) => {
    answer = resolve;
  });
  await page.route('**/api/v1/tools?*', async (route) => {
    await heldApi;
    await route.continue();
  });
  await page.goto('/tools?category=memory');
  await expect(page.locator('[data-chips] li').first()).toBeVisible();
  await expect(names(page).first()).toBeHidden();
  await expect(summary(page)).toHaveText('Loading the index…');
  await expect(summary(page)).toBeVisible();

  // The API shows the first rows while the index still downloads. The index then keeps them.
  answer();
  await expect(names(page)).toHaveCount(40);
  await expect(page.locator('[data-slot=category]').filter({ hasText: 'Memory and knowledge' })).toHaveCount(40);
  const fromApi = await names(page).allTextContents();
  const total = await summary(page).textContent();
  const count = page.locator('#filters label', { has: page.locator('[name=interface][value=mcp]') }).locator('[data-count]');
  const before = await count.textContent();
  release();
  await expect(count).not.toHaveText(before ?? '');
  expect(await names(page).allTextContents()).toEqual(fromApi);
  await expect(summary(page)).toHaveText(total ?? '');

  await page.goto('/tools?utm_source=somewhere');
  await names(page)
    .first()
    .evaluate((link) => link.setAttribute('data-original', ''));
  await page.waitForLoadState('networkidle');
  await expect(names(page).first()).toHaveAttribute('data-original', '');
  await expect(names(page).first()).toBeVisible();
});

test('a filtered link still works when the API does not', async ({ page }) => {
  await page.route('**/api/v1/tools?*', (route) => route.fulfill({ status: 200, contentType: 'text/html', body: 'Not JSON' }));
  await page.goto('/tools?q=postgres');
  await expect(names(page).first()).toBeVisible();
  await expect(summary(page)).toContainText('tools');
});

test('the home graphic follows the category under the pointer', async ({ page, isMobile }) => {
  test.skip(isMobile, 'It only shows on wide screens');
  await page.goto('/');
  const label = page.locator('[data-dots-label]');
  const card = page.locator('[data-dots-card]');
  await page.locator('[data-category=memory]').hover();
  await expect(label).toHaveText('Memory and knowledge');
  await expect(card.locator('[data-card-title]')).toHaveAttribute('href', '/category/memory');
  await expect(card.locator('li a')).toHaveCount(3);

  await page.locator('h1').hover();
  await page.waitForTimeout(3600);
  await expect(label).toHaveText('Memory and knowledge');

  const box = await page.locator('[data-dots]').boundingBox();
  if (!box) throw new Error('The disc is missing');
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.2);
  const first = page.locator('.categories [data-category]').first();
  await expect(label).toHaveText((await first.locator('strong').textContent()) ?? '');
  const target = (await first.getAttribute('href')) ?? '';
  await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.2);
  await expect(page).toHaveURL(target);
});

test('GitHub links open in a new tab, from the list and from a tool page', async ({ page, context }) => {
  await context.route('https://github.com/**', (route) => route.fulfill({ contentType: 'text/html', body: 'GitHub' }));
  const opened = async (click: () => Promise<void>) => {
    const [tab] = await Promise.all([context.waitForEvent('page'), click()]);
    return tab.url();
  };
  await page.goto('/tools?q=playwright+mcp');
  const link = page.getByRole('link', { name: 'playwright-mcp on GitHub (opens in a new tab)', exact: true }).first();
  const href = await link.getAttribute('href');
  expect(href).toMatch(/^https:\/\/github\.com\/[\w.-]+\/playwright-mcp$/i);
  expect(await opened(() => link.click())).toBe(href);
  await expect(page).toHaveURL(/\/tools\?q=/);

  await page.goto('/tools/microsoft/playwright-mcp');
  const button = page.getByRole('link', { name: 'View on GitHub (opens in a new tab)' });
  expect(await opened(() => button.click())).toBe('https://github.com/microsoft/playwright-mcp');
});

test('compares tools', async ({ page }) => {
  await page.goto('/tools?q=browser');
  await expect(summary(page)).toContainText('tools');
  await page.locator('[data-compare]').nth(0).check();
  await expect(page.locator('[data-tray]')).toContainText('Add one more');
  await page.locator('[data-compare]').nth(1).check();
  await page.locator('[data-tray-link]').click();
  const columns = page.locator('.comparison thead th');
  await expect(columns).toHaveCount(2);

  const message = page.locator('[data-compare-message]');
  await page
    .getByRole('button', { name: /^Remove/ })
    .first()
    .click();
  await expect(columns).toHaveCount(1);
  await expect(message).toContainText('at least one more');
  await page.getByRole('button', { name: /^Remove/ }).click();
  await expect(columns).toHaveCount(0);
  await expect(message).toContainText('Pick two to four');

  await page.goto('/compare?repos=no/such-repo');
  await expect(message).toContainText('None of those');
});

test('the search dialog works from the keyboard', async ({ page }) => {
  await page.goto('/about');
  await page.keyboard.press('Control+k');
  const input = page.getByRole('combobox', { name: 'Search tools' });
  await expect(input).toBeFocused();
  await input.fill('playwright mcp');
  await expect(page.getByRole('option').first()).toHaveAttribute('aria-selected', 'true');
  await input.press('ArrowDown');
  await expect(page.getByRole('option').nth(1)).toHaveAttribute('aria-selected', 'true');
  await input.press('ArrowUp');
  await input.press('Enter');
  await expect(page).toHaveURL('/tools/microsoft/playwright-mcp');
});

test('a tool has a page, a Markdown version and a remembered theme', async ({ page, request }) => {
  await page.goto('/tools/microsoft/playwright-mcp');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('playwright-mcp');
  await page.getByRole('button', { name: 'Switch between light and dark' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const markdown = await request.get('/tools/microsoft/playwright-mcp.md');
  expect(markdown.headers()['content-type']).toContain('text/markdown');
  expect(await markdown.text()).toContain('# microsoft/playwright-mcp');
});

test('reads without JavaScript', async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto('/category/memory');
  expect(await page.locator('main li h3').count()).toBeGreaterThan(20);
  await page.goto('/tools');
  await expect(page.locator('main li h3').first()).toBeVisible();
});

test('machine-readable files and headers are in place', async ({ request }) => {
  for (const path of ['/llms.txt', '/openapi.json', '/catalog.json', '/robots.txt', '/sitemap.xml']) {
    expect((await request.get(path)).status(), path).toBe(200);
  }
  const headers = (await request.get('/')).headers();
  expect(headers['content-security-policy']).toContain("default-src 'none'");
  expect(headers['content-security-policy']).not.toContain('unsafe');
  expect((await request.get('/no-such-page')).status()).toBe(404);
});

test('a project named like a Markdown file still gets a web page', async ({ request }) => {
  const type = async (path: string) => (await request.get(path)).headers()['content-type'];
  expect(await type('/tools/agentsmd/agents.md')).toContain('text/html');
  expect(await type('/tools/agentsmd/agents.md.md')).toBe('text/markdown; charset=utf-8');
});

for (const path of [
  '/',
  '/tools',
  '/tools/microsoft/playwright-mcp',
  '/agents',
  '/about',
  '/category/memory',
  '/compare?repos=microsoft/playwright-mcp,browser-use/browser-use',
]) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`${path} is accessible and fits the screen, ${colorScheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
      await page.goto(path);
      if (path === '/tools') await expect(names(page)).toHaveCount(40);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      expect(
        violations.map(
          ({ id, nodes }) =>
            `${id}: ${nodes
              .slice(0, 3)
              .map((node) => node.target)
              .join(' | ')}`,
        ),
      ).toEqual([]);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }
}
