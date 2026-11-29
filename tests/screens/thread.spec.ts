import { expect, test } from '@playwright/test';
import { serveQQ } from './qq';

test('thread page fits the screen, scrolls the long story, spoilers open on tap', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto('/#/threads/reaching-for-home-exalted-si-halo.41752');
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
    for (let i = 0; i < 60 && main.scrollTop + main.clientHeight < main.scrollHeight - 2; i++) {
      main.scrollTop += main.clientHeight * 3;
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
