import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { serveQQ } from './qq';

const STORY = 'reaching-for-home-exalted-si-halo.41752';
const touch = (page: Page) => page.evaluate(() => document.getElementById('main')!.dispatchEvent(new TouchEvent('touchstart', { touches: [] })));
/** Scrolls until a chapter's top is `px` above the top of the screen. */
async function into(page: Page, chapter: string, px: number) {
  await touch(page);
  for (let i = 0; i < 200; i++) {
    const done = await page.evaluate(([name, px]) => {
      const m = document.getElementById('main')!;
      const el = [...document.querySelectorAll('.flow-chapter')].find((x) => x.querySelector('h2')!.textContent!.startsWith(`${name} `));
      if (!el) return void (m.scrollTop += 2500);
      const off = el.getBoundingClientRect().top - m.getBoundingClientRect().top + Number(px);
      m.scrollTop += off;
      return Math.abs(off) < 2;
    }, [chapter, px] as const);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
    if (done) return;
  }
  throw new Error(`never reached ${chapter}`);
}
/** The words at the top of the screen, and where they sit. */
const top = (page: Page) => page.evaluate(() => {
  const t = document.getElementById('main')!.getBoundingClientRect().top;
  for (let y = t + 60; y < t + 300; y += 4) {
    const r = document.caretRangeFromPoint(30, y);
    if (r?.startContainer.nodeType !== 3 || !r.startContainer.parentElement!.closest('.chapter-text')) continue;
    const words = (r.startContainer as Text).data.slice(r.startOffset, r.startOffset + 40);
    if (words.length > 20) return { words, y: r.getBoundingClientRect().top - t };
  }
  throw new Error('no text at the top');
});
/** How far below the top of the screen these words are now. */
const yOf = (page: Page, words: string) => page.evaluate((words) => {
  const w = document.createTreeWalker(document.querySelector('.flow')!, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) {
    const i = n.data.indexOf(words);
    if (i < 0) continue;
    const r = document.createRange();
    r.setStart(n, i);
    r.setEnd(n, i + 1);
    return r.getBoundingClientRect().top - document.getElementById('main')!.getBoundingClientRect().top;
  }
  return NaN;
}, words);

test('reader mode: chapters follow on, the spot is saved per chapter, Back and Continue return to it', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/chapters`);
  await page.getByRole('link', { name: 'Reader mode' }).tap();
  await expect(page.getByRole('heading', { level: 2 }).first()).toContainText('Chapter 1 ');
  await into(page, 'Chapter 2', 300);
  await page.screenshot({ path: info.outputPath('middle.png') });
  await into(page, 'Chapter 2', -300);
  await page.waitForTimeout(200);
  await page.touchscreen.tap(200, 700); // the header comes back
  await page.waitForTimeout(200);
  await page.screenshot({ path: info.outputPath('seam.png') });
  await page.touchscreen.tap(200, 700);
  await into(page, 'Chapter 5', 1500);
  expect(await page.evaluate(() => { const m = document.getElementById('main')!; return m.scrollWidth - m.clientWidth; })).toBeLessThan(2);
  await page.waitForTimeout(900);
  expect(page.url()).toContain('/read/');
  // Chapters far above aren't laid out, and kept their height.
  expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.flow-chapter')].slice(0, 3).map((e) => e.style.contentVisibility))).toEqual(['hidden', 'hidden', 'hidden']);
  const loaded = await page.locator('.flow-chapter').count();
  expect(loaded, 'only a little ahead is loaded').toBeLessThan(9);

  // Away and Back: the same paragraph in the same place.
  const before = await top(page);
  await page.evaluate((s) => (location.hash = `#/threads/${s}/bookmarks`), STORY);
  await expect(page.locator('.flow-chapter')).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole('heading', { level: 2 }).first()).toContainText('Chapter 5');
  await page.waitForTimeout(800);
  expect(Math.abs((await yOf(page, before.words)) - before.y)).toBeLessThan(8);

  // Story page: chapters scrolled past are read, and Continue carries on in reader mode.
  await page.evaluate((s) => (location.hash = `#/threads/${s}/chapters`), STORY);
  await expect(page.locator('.continue-card')).toContainText('Chapter 5');
  await expect(page.getByLabel('Read', { exact: true })).toHaveCount(4);
  await page.locator('.continue-card').tap();
  await expect(page.locator('.flow-chapter').first()).toContainText('Chapter 5');
  expect(errors).toEqual([]);
});

test('reader mode: changing the text size or turning the phone keeps the line; find and bookmarks work in a later chapter', async ({ page }) => {
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/read/13937046?r=1&m=all`);
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeVisible();
  await into(page, 'Chapter 3', 1200);
  await page.waitForTimeout(900);
  const { words } = await top(page);
  const near = async () => {
    await page.waitForTimeout(700);
    const y = await yOf(page, words);
    expect(y > -80 && y < 220, `"${words}" is ${y}px below the top`).toBe(true);
  };
  await page.touchscreen.tap(200, 400); // brings the header back
  await page.getByRole('button', { name: 'Text settings' }).tap();
  await page.getByRole('button', { name: 'Bigger text' }).tap();
  await near();
  await page.getByRole('button', { name: 'Done' }).tap();
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.height, height: size.width });
  await near();
  await page.setViewportSize(size);
  await near();

  await page.evaluate(() => {
    const m = document.getElementById('main')!;
    const el = [...document.querySelectorAll('.flow-chapter .content > *')].find((x) => x.getBoundingClientRect().top > m.getBoundingClientRect().top + 150 && x.textContent!.trim())!;
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 5 }));
  });
  await page.getByRole('button', { name: /bookmark/i }).first().tap();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('qq.bookmarks') ?? '[]'));
  expect(saved).toHaveLength(1);
  expect(saved[0].chapter).toContain('Chapter 3');
  await expect(page.locator('.flow-chapter').nth(2).locator('.bookmark-stripe')).toHaveCount(1);

  // Find looks through every loaded chapter, also those far above that aren't drawn.
  await into(page, 'Chapter 5', 400);
  const word = await page.evaluate(() => [...document.querySelector('.flow-chapter .chapter-text')!.textContent!.matchAll(/[A-Za-z]{9,}/g)][5]![0]);
  await page.touchscreen.tap(200, 500);
  await page.getByRole('button', { name: 'Find in page' }).tap();
  await page.locator('.findbar-input').fill(word);
  await expect(page.locator('.findbar-count')).toContainText(/^1 of/);
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => {
    const r = document.querySelector('.flow-chapter')!.getBoundingClientRect();
    return r.top < innerHeight && r.bottom > 0;
  }), 'the match in chapter 1 is on screen').toBe(true);
});

test('reader mode: a short last chapter gets its ✓ at the bottom of the page', async ({ page }) => {
  await serveQQ(page);
  await page.route('https://forum.questionablequesting.com/threads/*/reader/**', async (r) => {
    // The last chapter cut down to one line.
    const html = readFileSync('tests/fixtures/qq/thread-story.html', 'utf8');
    const i = html.indexOf('data-content="post-14049590"');
    const body = html.slice(0, i) + html.slice(i).replace(/(<div class="bbWrapper">)[\s\S]*?(<\/article>)/, '$1The end.</div>$2');
    await r.fulfill({ status: 200, contentType: 'text/html', headers: { 'access-control-allow-origin': 'http://127.0.0.1:4173', 'access-control-allow-credentials': 'true' }, body });
  });
  await page.goto(`/#/threads/${STORY}/read/14043619?r=2&m=all`);
  await expect(page.locator('.flow-chapter')).toHaveCount(1);
  await touch(page);
  await expect.poll(() => page.evaluate(() => { const m = document.getElementById('main')!; m.scrollTop = m.scrollHeight; return document.querySelectorAll('.flow-end').length; })).toBe(1);
  await page.evaluate(() => { const m = document.getElementById('main')!; m.scrollTop = m.scrollHeight; });
  expect(await page.evaluate(() => document.querySelector('#post-14049590')!.getBoundingClientRect().height)).toBeLessThan(400);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('qq.reading') ?? JSON.stringify(localStorage))).toContain('14049590');
  await page.evaluate((s) => (location.hash = `#/threads/${s}/chapters`), STORY);
  await expect(page.getByLabel('Read', { exact: true })).toHaveCount(2);
  await expect(page.locator('.continue-card')).toContainText('Chapter 21');
});
