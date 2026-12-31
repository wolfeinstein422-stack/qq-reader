// Shelves, hidden threads, reading log, followed authors, search in a story: they fit at every phone size.
import { expect, test, type Page } from '@playwright/test';
import { serveQQ } from './qq';

const STORY = 'reaching-for-home-exalted-si-halo.41752';
const fits = async (page: Page) => expect(await page.evaluate(() => { const m = document.getElementById('main')!; return m.scrollWidth - m.clientWidth; })).toBeLessThan(1);

test.beforeEach(async ({ page }) => {
  await serveQQ(page);
  await page.addInitScript(() => {
    if (localStorage.getItem('qq.library')) return;
    const d = new Date();
    const day = (back: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() - back).toLocaleDateString('sv');
    localStorage.setItem('qq.library', JSON.stringify([
      { id: 'reaching-for-home-exalted-si-halo.41752', title: 'Reaching for home (Exalted SI/Halo)', author: 'Yzarc', added: 3, shelf: 'reading', shelfAt: 1, note: 'Slow start, gets good after chapter 5' },
      { id: 's.2', title: 'A Second Story', author: 'WriterTwo', added: 2, shelf: 'finished', shelfAt: Date.now() },
    ]));
    localStorage.setItem('qq.log', JSON.stringify(Object.fromEntries([0, 1, 2, 3, 8, 9, 15].map((b) => [day(b), { s: 900 + b * 400, c: 2, k: ['41752'] }]))));
    localStorage.setItem('qq.follow', JSON.stringify([{ id: 'writer-one.11', name: 'WriterOne' }, { id: 'writer-two.22', name: 'WriterTwo' }]));
    localStorage.setItem('qq.hidden', JSON.stringify({ tags: ['crossover', 'quest'], authors: ['WriterNine'] }));
  });
});

test('shelves and the shelf sheet', async ({ page }, info) => {
  await page.goto('/#/library');
  await expect(page.locator('.library-row')).toHaveCount(2);
  await fits(page);
  await page.screenshot({ path: info.outputPath('shelves.png') });
  await page.getByRole('button', { name: 'Shelf and note for A Second Story' }).tap();
  await expect(page.getByRole('dialog')).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: info.outputPath('sheet.png') });
});

test('settings, log, authors', async ({ page }, info) => {
  await page.goto('/#/settings');
  await fits(page);
  await page.screenshot({ path: info.outputPath('settings.png') });
  for (const [name, h] of [['Forum lists', 'forum'], ['Links', 'links'], ['Backup', 'backup']] as const) {
    await page.getByRole('heading', { name, exact: true }).evaluate((e) => e.scrollIntoView());
    await page.screenshot({ path: info.outputPath(`${h}.png`) });
  }
  await page.goto('/#/log');
  await fits(page);
  await page.screenshot({ path: info.outputPath('log.png') });
  await page.goto('/#/authors');
  await fits(page);
  await page.screenshot({ path: info.outputPath('authors.png') });
});

test('a saved story: search in it', async ({ page }, info) => {
  await page.goto(`/#/threads/${STORY}/read/13937046?r=1`);
  await page.getByRole('button', { name: /Save chapter/ }).tap();
  await expect(page.getByText('⬇ Saved for offline reading')).toBeVisible({ timeout: 20_000 });
  await page.goto(`/#/threads/${STORY}/chapters`);
  await page.getByRole('link', { name: '🔍 Search story' }).scrollIntoViewIfNeeded();
  await fits(page);
  await page.screenshot({ path: info.outputPath('story.png') });
  await page.getByRole('link', { name: '🔍 Search story' }).tap();
  await page.getByRole('searchbox', { name: 'Find in this story' }).fill('blood ape');
  const hits = page.locator('.story-search .row a');
  await expect(hits.first()).toBeVisible();
  await fits(page);
  await page.screenshot({ path: info.outputPath('search.png') });
  const words = await hits.first().locator('mark').textContent();
  await hits.first().tap();
  await expect(page.locator('.chapter-text')).toBeVisible();
  // The line with the match is near the top of the screen.
  await expect.poll(() => page.evaluate((w) => {
    const walk = document.createTreeWalker(document.querySelector('.chapter-text')!, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode() as Text | null; n; n = walk.nextNode() as Text | null) {
      const i = n.data.indexOf(w);
      if (i < 0) continue;
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + w.length);
      const y = r.getBoundingClientRect().top - document.getElementById('main')!.getBoundingClientRect().top;
      return y >= 0 && y < 60;
    }
    return false;
  }, words!)).toBe(true);
  await page.goBack();
  await expect(hits.first()).toBeVisible();
});
