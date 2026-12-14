import { expect, test } from '@playwright/test';
import { serveQQ } from './qq';

const STORY = 'reaching-for-home-exalted-si-halo.41752';

test('save whole story, then the Library: everything fits and is big enough to tap', async ({ page }, info) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/chapters`);
  const save = page.getByRole('button', { name: '⬇ Save whole story' });
  await expect(save).toBeVisible();
  await expect(page.getByText('Include pictures')).toBeVisible();
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-save-panel.png' });
  await save.tap();
  // In the browser preview pages are fetched one a second, so this takes a few seconds.
  await expect(page.getByText(/⬇ Saved for offline ·/)).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('.chapter-mark.saved').first()).toBeVisible();

  await page.goto('/#/library');
  const row = page.locator('.saved-row');
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Reaching for home (Exalted SI/Halo)');
  await expect(row).toContainText('22 of 22 ch');
  const sideways = await page.evaluate(() => {
    const main = document.getElementById('main')!;
    return main.scrollWidth > main.clientWidth + 1;
  });
  expect(sideways, 'Library scrolls sideways').toBe(false);
  for (const b of [row.getByRole('button', { name: 'Get new chapters' }), row.getByRole('button', { name: /Delete saved copy/ }), page.getByRole('button', { name: 'Delete all saved' })]) {
    const box = (await b.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(40);
    expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
  }
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-library.png' });
  expect(errors).toEqual([]);
});

test('reader: "Save chapter for offline" sits under the chapter heading and turns into "Saved"', async ({ page }, info) => {
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/read/13937063?r=1`);
  const save = page.getByRole('button', { name: '⬇ Save chapter for offline' });
  await expect(save).toBeVisible();
  expect((await save.boundingBox())!.height).toBeGreaterThanOrEqual(40);
  await save.tap();
  await expect(page.getByText('⬇ Saved for offline reading')).toBeVisible({ timeout: 15_000 });
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-reader-saved.png' });
});
