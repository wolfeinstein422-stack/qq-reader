import { expect, test } from '@playwright/test';
import { serveQQ } from './qq';

test('Account page (logged in) fits, and Log out asks first', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page, { loggedIn: true });
  await page.goto('/#/account');
  await expect(page.getByText('Apr 27, 2014')).toBeVisible();
  await expect(page.locator('img.profile-pic')).toBeVisible();
  const logOut = page.getByRole('button', { name: 'Log out' });
  await logOut.scrollIntoViewIfNeeded();
  expect((await logOut.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  const sideways = await page.evaluate(() => document.getElementById('main')!.scrollWidth > document.getElementById('main')!.clientWidth + 1);
  expect(sideways).toBe(false);
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-account.png' });
  await logOut.tap();
  const box = page.getByRole('alertdialog');
  await expect(box).toContainText('Are you sure?');
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-logout-ask.png' });
  await box.getByRole('button', { name: 'Cancel' }).tap();
  await expect(box).toHaveCount(0);
  // Logged-in Forums page shows the extra section and no log-in line.
  await page.getByRole('button', { name: 'Forums' }).tap();
  await expect(page.getByText('Test Members Only')).toBeVisible();
  await expect(page.getByText('Log in to see more sections')).toHaveCount(0);
  expect(errors).toEqual([]);
});
