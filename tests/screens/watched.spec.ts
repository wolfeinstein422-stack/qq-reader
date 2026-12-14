import { expect, test } from '@playwright/test';
import { serveQQ } from './qq';

// Watched threads (step 3.2): fits, switch and filter are tappable, New badges show.
test('Watched threads list fits the screen and is tappable', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page, { loggedIn: true });
  await page.goto('/#/library/watched');
  await expect(page.getByText(/Only threads with new posts \(3\)/)).toBeVisible();
  await expect(page.locator('.badge.new')).toHaveCount(3);
  const width = page.viewportSize()!.width;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  for (const name of ['My stories', 'Watched threads']) {
    const box = (await page.getByRole('link', { name }).boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(40);
  }
  const mark = (await page.getByRole('button', { name: 'Mark this page read' }).boundingBox())!;
  expect(mark.height).toBeGreaterThanOrEqual(36);
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-watched.png' });
  await page.getByText(/Only threads with new posts/).tap();
  await expect(page.locator('.thread-row')).toHaveCount(3);
  await page.getByRole('button', { name: 'Mark this page read' }).tap();
  await expect(page.locator('.badge.new')).toHaveCount(0);
  await page.getByRole('link', { name: 'My stories' }).tap();
  await expect(page.getByText('Start your Library')).toBeVisible();
  expect(errors).toEqual([]);
});
