import { expect, test } from '@playwright/test';
import { serveQQ } from './qq';

test('Forum filters: buttons, panel and chips fit the screen', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto('/#/forums/creative-writing.19');
  const sideways = () => page.evaluate(() => document.getElementById('main')!.scrollWidth > document.getElementById('main')!.clientWidth + 1);
  await page.getByRole('button', { name: /Filters/ }).tap();
  await expect(page.getByLabel('Prefix')).toBeVisible();
  expect(await sideways()).toBe(false);
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-forum-filters.png' });
  await page.getByLabel('Prefix').selectOption('1');
  await page.getByRole('button', { name: 'Apply' }).tap();
  await expect(page.getByText('Prefix: Quest ✕')).toBeVisible();
  expect(await sideways()).toBe(false);
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-forum-chips.png' });
  expect(errors).toEqual([]);
});
