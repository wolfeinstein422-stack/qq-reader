import { expect, test } from '@playwright/test';
import { serveQQ } from './qq';

test('thread page fits the screen, scrolls the long story, spoilers open on tap', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto('/#/threads/reaching-for-home-exalted-si-halo.41752/page-1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reaching for home (Exalted SI/Halo)');
  await expect(page.locator('article.post')).toHaveCount(27);
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-thread.png' });

  const problems = await page.evaluate(() => {
    const out: string[] = [];
    const main = document.getElementById('main')!;
    if (main.scrollWidth > main.clientWidth + 1) out.push(`content scrolls sideways (${main.scrollWidth})`);
    for (const img of document.querySelectorAll<HTMLImageElement>('.c-img')) {
      if (img.getBoundingClientRect().width > main.clientWidth) out.push('picture wider than screen');
    }
    return out;
  });
  expect(problems).toEqual([]);

  // Scroll right through the very long page.
  const total = await page.evaluate(async () => {
    const main = document.getElementById('main')!;
    // Off-screen posts get their real height only when drawn, so keep going until the end stops moving.
    for (let i = 0; i < 400 && main.scrollTop + main.clientHeight < main.scrollHeight - 2; i++) {
      main.scrollTop += main.clientHeight * 5;
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    }
    return main.scrollTop + main.clientHeight >= main.scrollHeight - 2;
  });
  expect(total, 'reached the end of the page').toBe(true);

  const spoiler = page.locator('details.c-spoiler').first();
  await spoiler.locator('summary').scrollIntoViewIfNeeded();
  await spoiler.locator('summary').tap();
  await expect(spoiler).toHaveAttribute('open', '');
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-spoiler.png' });

  // Chat thread on the newest page with page buttons at the bottom.
  await page.goto('/#/threads/fanfic-search-thread.953/page-30');
  await expect(page.getByText('#871')).toBeVisible();
  const bottom = page.getByRole('navigation', { name: 'Pages' }).last();
  await bottom.scrollIntoViewIfNeeded();
  await expect(bottom.getByRole('link', { name: 'Previous page' })).toBeVisible();
  for (const box of [await bottom.getByRole('link', { name: 'Previous page' }).boundingBox(), await bottom.getByRole('button', { name: /Go to page/ }).boundingBox()]) {
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-chat-bottom.png' });
  expect(errors).toEqual([]);
});

test('Back from another page returns to the same post in a long story', async ({ page }) => {
  await serveQQ(page);
  await page.goto('/#/threads/reaching-for-home-exalted-si-halo.41752/page-1');
  await expect(page.locator('article.post')).toHaveCount(27);
  // Read down to chapter 15, a little into it.
  const target = page.locator('article.post').nth(14);
  const id = (await target.getAttribute('id'))!;
  for (let i = 0; i < 4; i++) {
    // Posts get their real height as they're drawn, so aim a few times.
    await page.evaluate((pid) => {
      const main = document.getElementById('main')!;
      const el = document.getElementById(pid)!;
      main.scrollTop += el.getBoundingClientRect().top - main.getBoundingClientRect().top + 300;
    }, id);
    await page.waitForTimeout(150);
  }
  const topBefore = await page.evaluate((pid) => document.getElementById(pid)!.getBoundingClientRect().top, id);
  expect(topBefore, 'test reached chapter 15').toBeLessThan(0);
  // Open the forum, then come back.
  await page.evaluate(() => (location.hash = '#/forums/creative-writing.19'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Creative Writing');
  await page.goBack();
  await expect(page.locator('article.post')).toHaveCount(27);
  await page.waitForTimeout(300);
  const topAfter = await page.evaluate((pid) => document.getElementById(pid)!.getBoundingClientRect().top, id);
  expect(Math.abs(topAfter - topBefore), `chapter 15 back at the same spot (${topBefore} → ${topAfter})`).toBeLessThan(8);
});
