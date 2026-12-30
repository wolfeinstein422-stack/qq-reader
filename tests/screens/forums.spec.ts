import { expect, test, type Page } from '@playwright/test';
import { serveQQ } from './qq';

function watch(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function fits(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    const main = document.getElementById('main')!;
    if (document.scrollingElement!.scrollWidth > innerWidth) out.push('page scrolls sideways');
    if (main.scrollWidth > main.clientWidth + 1) out.push(`content scrolls sideways (${main.scrollWidth} > ${main.clientWidth})`);
    for (const el of document.querySelectorAll<HTMLElement>('.icon-btn, .pager-btn, .pager-label, .sidebar-item, .login-line')) {
      const r = el.getBoundingClientRect();
      if (r.width && (r.height < 44 || r.width < 44)) out.push(`too small to tap: ${el.className} ${Math.round(r.width)}×${Math.round(r.height)}`);
    }
    return out;
  });
}

test('Forums page and a forum\'s thread list fit the screen', async ({ page }, info) => {
  const errors = watch(page);
  await serveQQ(page);
  await page.goto('/');
  await expect(page.getByText('Creative Writing').first()).toBeVisible();
  await expect(page.getByText('Log in to see more sections')).toBeVisible();
  expect(await fits(page)).toEqual([]);
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-forums-list.png' });

  await page.getByRole('link', { name: /^Creative Writing/ }).first().tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Creative Writing');
  await expect(page.getByText('Fanfic Search Thread')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Page 1 of 143. Go to page…' }).first()).toBeVisible();
  expect(await fits(page)).toEqual([]);
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-forum.png' });

  // Back returns to the Forums page.
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Forums');
  expect(errors).toEqual([]);
});

test('side bar opens from the menu button, holds favourites, and closes', async ({ page }, info) => {
  const errors = watch(page);
  await serveQQ(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Add Creative Writing to favourites' }).tap();
  await page.getByRole('button', { name: 'Open side menu' }).tap();
  const side = page.getByRole('complementary', { name: 'Side menu' });
  await expect(side.getByText('Creative Writing')).toBeVisible();
  await expect(side.getByText('Log in')).toBeVisible();
  await expect.poll(async () => (await side.boundingBox())!.x, 'side bar slides fully in').toBeGreaterThanOrEqual(0);
  const box = (await side.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-sidebar.png' });
  await page.getByRole('button', { name: 'Close side menu' }).tap();
  await expect(page.locator('.sidebar-layer.open')).toHaveCount(0);
  // Favourite is still there after a reload (kept on the phone).
  await page.reload();
  await page.getByRole('button', { name: 'Open side menu' }).tap();
  await expect(side.getByText('Creative Writing')).toBeVisible();
  expect(errors).toEqual([]);
});

test('thread list: long titles and tags fit; a tag tap filters, a tap elsewhere on the row opens the thread', async ({ page }, info) => {
  await serveQQ(page, { loggedIn: true });
  await page.goto('/#/forums/creative-writing.19');
  const row = page.locator('.thread-row', { hasText: 'Reaching for home' });
  await expect(row).toBeVisible();
  expect(await fits(page)).toEqual([]);
  await page.screenshot({ path: info.outputPath('top.png') });
  await row.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('rows.png') });
  await row.getByRole('link', { name: 'Stories tagged halo' }).tap();
  await expect(page.getByRole('button', { name: 'Remove tag halo' })).toBeVisible();
  await page.goBack();
  await row.tap({ position: { x: 30, y: 30 } });
  await expect(page.locator('.chapter-row')).toHaveCount(21);
});
