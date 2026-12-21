import { expect, test } from '@playwright/test';
import { serveQQ } from './qq';

test('member card and full profile fit the screen; the page underneath stays put', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto('/#/threads/reaching-for-home-exalted-si-halo.41752/post-13974781');
  await expect(page.locator('article.post')).toHaveCount(27);
  await page.waitForTimeout(700);
  const scroll = () => page.evaluate(() => document.getElementById('main')!.scrollTop);
  const before = await scroll();
  const name = page.locator('#post-13974781 .post-by');
  expect((await name.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await name.tap();
  const card = page.getByRole('dialog');
  await expect(card).toContainText('1,295');
  await expect(card.getByRole('button', { name: 'View full profile' })).toBeInViewport();
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-member-card.png' });
  await card.getByRole('button', { name: 'Close' }).tap();
  await expect(card).toHaveCount(0);
  expect(await scroll()).toBe(before);
  await name.tap();
  await card.getByRole('button', { name: 'View full profile' }).tap();
  await expect(page.getByRole('link', { name: /All posts/ })).toBeVisible();
  expect(await page.evaluate(() => { const m = document.getElementById('main')!; return m.scrollWidth - m.clientWidth; })).toBeLessThanOrEqual(1);
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-member.png' });
  expect(errors).toEqual([]);
});
