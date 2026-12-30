import { expect, test } from '@playwright/test';
import { serveQQ } from './qq';

const STORY = 'reaching-for-home-exalted-si-halo.41752';

test('chapter list and reader fit the screen; a long chapter scrolls to the end; Next works', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/page-1`);
  await page.getByRole('link', { name: 'Chapters' }).tap();
  await expect(page.locator('.chapter-row')).toHaveCount(21);
  const sideways = () => page.evaluate(() => {
    const main = document.getElementById('main')!;
    return main.scrollWidth > main.clientWidth + 1 ? `content scrolls sideways (${main.scrollWidth})` : '';
  });
  expect(await sideways()).toBe('');
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-chapters.png' });

  // Chapter 20 is the longest (~7.5k words).
  await page.getByText('Chapter 20 — The Mission').tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  expect(await sideways()).toBe('');
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-reader-top.png' });
  const reached = await page.evaluate(async () => {
    const main = document.getElementById('main')!;
    for (let i = 0; i < 400 && main.scrollTop + main.clientHeight < main.scrollHeight - 2; i++) {
      main.scrollTop += main.clientHeight * 3;
      await new Promise((r) => requestAnimationFrame(() => r(null)));
    }
    return main.scrollTop + main.clientHeight >= main.scrollHeight - 2;
  });
  expect(reached, 'reached the end of the chapter').toBe(true);
  const nav = page.getByRole('navigation', { name: 'Chapters' });
  await expect(nav).toBeInViewport();
  for (const name of ['‹ Previous', 'Chapters', 'Next ›']) {
    const box = await nav.getByRole('link', { name }).boundingBox();
    expect(box!.height, `${name} is big enough to tap`).toBeGreaterThanOrEqual(44);
  }
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-reader-bottom.png' });
  await nav.getByRole('link', { name: 'Next ›' }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 21 — The Spartan-IVs');
  expect(await page.evaluate(() => document.getElementById('main')!.scrollTop), 'next chapter starts at the top').toBe(0);
  expect(errors).toEqual([]);
});

test('Back from the chapter list returns to the same spot in a long chapter', async ({ page }) => {
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/read/14043619?r=2`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  // Read about half-way down.
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => {
      const main = document.getElementById('main')!;
      main.scrollTop = (main.scrollHeight - main.clientHeight) / 2;
    });
    await page.waitForTimeout(150);
  }
  const spot = () => page.evaluate(() => {
    // The first paragraph showing at the top of the screen, and where it sits.
    const main = document.getElementById('main')!;
    const top = main.getBoundingClientRect().top;
    const ps = [...document.querySelectorAll('.chapter .content > *')];
    const i = ps.findIndex((p) => p.getBoundingClientRect().bottom > top);
    return { i, y: ps[i]!.getBoundingClientRect().top - top };
  });
  const before = await spot();
  expect(before.i, 'test is part-way into the chapter').toBeGreaterThan(5);
  // Leave from mid-chapter (the top bar's button scrolls away with the text, so use the address).
  await page.evaluate((s) => (location.hash = `#/threads/${s}/chapters`), STORY);
  await expect(page.locator('.chapter-row')).toHaveCount(21);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  await page.waitForTimeout(400);
  const after = await spot();
  expect(after.i, `same paragraph at the top (${before.i} → ${after.i})`).toBe(before.i);
  expect(Math.abs(after.y - before.y), `same place (${before.y} → ${after.y})`).toBeLessThan(8);
});
