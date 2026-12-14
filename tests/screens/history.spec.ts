import { expect, test } from '@playwright/test';
import { serveQQ } from './qq';

// History (step 3.4): long titles wrap, ✕ and Clear are big enough to tap, nothing spills sideways.
test('History list fits the screen and is tappable', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto('/#/forums');
  await page.evaluate(() => {
    const now = Date.now();
    const list = [
      { id: 'reaching-for-home-exalted-si-halo.41752', title: 'Reaching for home (Exalted SI/Halo)', story: true, page: 1, at: now - 60_000 },
      { id: 'fanfic-search-thread.953', title: 'Fanfic search thread — ask here for recs, with a very long title that has to wrap onto more lines', story: false, page: 30, at: now - 7_200_000 },
      { id: 'x.12', title: 'Superlongwordwithoutanyspacesatalltoseethatitwrapsinsteadofspilling', story: false, page: 1, at: now - 9 * 86_400_000 },
    ];
    localStorage.setItem('qq.history', JSON.stringify(list));
  });
  await page.goto('/#/history');
  await expect(page.getByText('3 recent')).toBeVisible();
  const width = page.viewportSize()!.width;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  for (const b of await page.getByRole('button', { name: /from History/ }).all()) {
    const box = (await b.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(40);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-history.png' });
  await page.getByRole('button', { name: 'Clear history' }).tap();
  await page.getByRole('button', { name: 'Clear', exact: true }).tap();
  await expect(page.getByText('Your reading history')).toBeVisible();
  expect(errors).toEqual([]);
});
