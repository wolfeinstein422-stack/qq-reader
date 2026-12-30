import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { serveQQ } from './qq';

const STORY = 'reaching-for-home-exalted-si-halo.41752';

/** How far the post's top edge sits below the top of the screen. */
const topOf = (page: Page, id: string) =>
  page.evaluate((id) => document.getElementById(`post-${id}`)!.getBoundingClientRect().top - document.getElementById('main')!.getBoundingClientRect().top, id);
const follow = (page: Page, hash: string) => page.evaluate((h) => (location.hash = h), hash);
const loaded = async (page: Page) => {
  await expect(page.locator('article.post')).toHaveCount(27);
  await page.waitForTimeout(700);
};

test('a link to a post opens with that post at the top, wherever it is on the page', async ({ page }) => {
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/page-1`);
  await loaded(page);
  const ids = await page.evaluate(() => [...document.querySelectorAll('article.post')].map((p) => p.id.slice(5)));
  const off: string[] = [];
  for (const i of [1, 9, 18, 24]) {
    for (const hash of [`#/threads/${STORY}/post-${ids[i]}`, `#/posts/${ids[i]}`]) {
      await follow(page, '#/forums');
      await follow(page, hash);
      await loaded(page);
      const y = await topOf(page, ids[i]!);
      const atEnd = await page.evaluate(() => { const m = document.getElementById('main')!; return m.scrollTop + m.clientHeight >= m.scrollHeight - 2; });
      if (!(Math.abs(y - 8) < 3 || (atEnd && y > 0))) off.push(`${hash}: ${Math.round(y)}px`);
    }
  }
  expect(off).toEqual([]);
});

test('Back to a page opened by a post link returns to where you were reading', async ({ page }) => {
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/page-1`);
  await loaded(page);
  const ids = await page.evaluate(() => [...document.querySelectorAll('article.post')].map((p) => p.id.slice(5)));
  await follow(page, `#/posts/${ids[3]}`);
  await loaded(page);
  await page.evaluate((id) => document.getElementById(`post-${id}`)!.scrollIntoView(), ids[12]!);
  await page.waitForTimeout(400);
  const before = await topOf(page, ids[12]!);
  await follow(page, '#/forums');
  await page.goBack();
  await loaded(page);
  expect(Math.abs((await topOf(page, ids[12]!)) - before)).toBeLessThan(5);
});

test('tapping a link inside a chapter opens the post it points to, not the top of its page', async ({ page }) => {
  const target = '14015434';
  await serveQQ(page);
  // The saved chapters hold no link to a post, so one is written into chapter 1 the way people paste them (page number + post).
  const start = '<div class="bbWrapper"><h1 class="bbc-header"><b>Chapter 1 ';
  const html = readFileSync('tests/fixtures/qq/thread-story.html', 'utf8');
  expect(html.split(start).length).toBe(2);
  const body = html.replace(start, start.replace('<h1', `<a href="https://forum.questionablequesting.com/threads/${STORY}/page-1#post-${target}">See this post</a><br /><h1`));
  await page.route(/questionablequesting\.com\/(threads\/reaching-for-home[^/]*|posts)\/(?!threadmarks)/, (r) =>
    r.fulfill({ status: 200, contentType: 'text/html', headers: { 'access-control-allow-origin': 'http://127.0.0.1:4173', 'access-control-allow-credentials': 'true' }, body }),
  );
  await page.goto(`/#/threads/${STORY}/read/13937046?t=1`);
  const link = page.getByRole('link', { name: 'See this post' });
  await link.tap();
  await loaded(page);
  expect(Math.abs((await topOf(page, target)) - 8)).toBeLessThan(3);

  // The same link again, from the top of the page it opened: back to the post.
  await page.evaluate(() => (document.getElementById('main')!.scrollTop = 0));
  await page.waitForTimeout(200);
  await link.tap();
  await page.waitForTimeout(800);
  expect(Math.abs((await topOf(page, target)) - 8)).toBeLessThan(3);

  // Back: the chapter again.
  await page.goBack();
  await expect(page.locator('.chapter-text')).toBeVisible();
});
