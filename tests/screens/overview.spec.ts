import { expect, test } from '@playwright/test';
import { serveQQ } from './qq';

test('story overview fits the screen; the long description unfolds; a tag opens its list', async ({ page }, info) => {
  await serveQQ(page);
  await page.goto('/#/threads/reaching-for-home-exalted-si-halo.41752');
  await expect(page.locator('.chapter-row')).toHaveCount(21);
  const wide = await page.evaluate(() => [...document.querySelectorAll('.chapters-page *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 && !e.closest('.story-tabs, .folded')).length);
  expect(wide).toBe(0);
  await page.screenshot({ path: info.outputPath('overview.png') });
  const text = page.locator('.story-about-text');
  const folded = (await text.boundingBox())!.height;
  await page.getByRole('button', { name: 'Show more' }).tap();
  expect((await text.boundingBox())!.height).toBeGreaterThan(folded);
  await page.getByRole('link', { name: 'Stories tagged halo' }).tap();
  await expect(page.getByRole('button', { name: 'Remove tag halo' })).toBeVisible();
  await expect(page.locator('.thread-row').first()).toBeVisible();
});
