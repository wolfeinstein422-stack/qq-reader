import { expect, test } from '@playwright/test';
import { serveQQ } from './qq';

const STORY = 'reaching-for-home-exalted-si-halo.41752';

test('find in page: bar fits, matches are lit up, the current one is brought into view', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/read/14043619?r=2`); // the longest chapter
  await page.getByRole('button', { name: 'Find in page' }).tap();
  const box = page.getByRole('searchbox', { name: 'Find in page' });
  await expect(box).toBeFocused();
  await box.fill('the');
  await expect(page.locator('.findbar-count')).toHaveText(/^1 of \d+$/);
  // Every button on the bar is on screen and big enough to tap, at every phone size.
  for (const name of ['Previous match', 'Next match', 'Close search']) {
    const b = await page.getByRole('button', { name }).boundingBox();
    expect(b!.x + b!.width, `${name} is on screen`).toBeLessThanOrEqual(page.viewportSize()!.width);
    expect(b!.height).toBeGreaterThanOrEqual(44);
  }
  // The phone's browser can light up matches.
  expect(await page.evaluate(() => (CSS as any).highlights?.has('qq-find'))).toBe(true);
  // Jump to the last match: it is on screen, below the search bar.
  await page.getByRole('button', { name: 'Previous match' }).tap();
  await expect(page.locator('.findbar-count')).toHaveText(/^(\d+) of \1$/);
  const where = await page.evaluate(() => {
    const r = [...(CSS as any).highlights.get('qq-find-current')][0] as Range;
    const bar = document.querySelector('.findbar')!.getBoundingClientRect();
    const box = r.getBoundingClientRect();
    return { top: box.top, barBottom: bar.bottom, height: innerHeight };
  });
  expect(where.top).toBeGreaterThan(where.barBottom);
  expect(where.top).toBeLessThan(where.height);
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-find.png' });
  await page.getByRole('button', { name: 'Close search' }).tap();
  await expect(page.getByRole('search')).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => (CSS as any).highlights.has('qq-find'))).toBe(false);
  expect(errors).toEqual([]);
});
