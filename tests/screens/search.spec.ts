import { expect, test } from '@playwright/test';
import { serveQQ } from './qq';

test('Search QQ: box, menus, Filters panel and results fit the screen', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto('/#/search');
  const box = page.getByLabel('Search words');
  await expect(box).toBeVisible();
  const sideways = () => page.evaluate(() => document.getElementById('main')!.scrollWidth > document.getElementById('main')!.clientWidth + 1);
  expect(await sideways()).toBe(false);
  await page.getByRole('button', { name: /Filters/ }).tap();
  await expect(page.getByText('Search titles only')).toBeVisible();
  expect(await sideways()).toBe(false);
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-search-filters.png', fullPage: true });
  await page.getByRole('button', { name: /Filters/ }).tap();
  await box.fill('long road');
  await box.press('Enter');
  await expect(page.getByText('The Long Road Quest')).toBeVisible();
  expect(await sideways()).toBe(false);
  const row = page.locator('.result-row .row-main').first();
  expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-search-results.png' });
  expect(errors).toEqual([]);
});
