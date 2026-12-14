import { expect, test } from '@playwright/test';
import { serveQQ } from './qq';

// Background checks and alerts (steps 3.5–3.6): the Settings card and the Library bell fit and are tappable.
test('Settings: background checks card fits; Library card bell is tappable', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto('/#/settings');
  await page.getByRole('switch', { name: /Check in the background/ }).tap();
  await expect(page.getByRole('switch', { name: /Wi-Fi only/ })).toBeVisible();
  const width = page.viewportSize()!.width;
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  for (const name of ['2 h', '6 h', '12 h', '24 h']) {
    const box = (await page.getByRole('radio', { name, exact: true }).boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(36);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
  }
  await page.getByRole('button', { name: 'Check now' }).scrollIntoViewIfNeeded();
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-settings-checks.png', fullPage: false });

  await page.goto('/#/threads/reaching-for-home-exalted-si-halo.41752/chapters');
  await page.getByRole('button', { name: '+ Add to Library' }).tap();
  await page.goto('/#/library');
  const bell = page.getByRole('button', { name: /Alerts for new chapters of/ });
  const box = (await bell.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(40);
  expect(box.x + box.width).toBeLessThanOrEqual(width);
  await bell.tap();
  await expect(bell).toHaveAttribute('aria-pressed', 'false');
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-library-bell.png' });
  expect(errors).toEqual([]);
});
