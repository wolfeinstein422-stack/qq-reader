import { expect, test, type Page } from '@playwright/test';
import { serveQQ } from './qq';

const STORY = 'reaching-for-home-exalted-si-halo.41752';
const CH20 = '14043619';

/** The text of the line at the top of the screen (a few words), found where the reader draws it. */
const topWords = (page: Page) =>
  page.evaluate(() => {
    const main = document.getElementById('main')!;
    const box = document.querySelector('.chapter-text')!.getBoundingClientRect();
    const top = main.getBoundingClientRect().top;
    // First line whose middle is below the top edge.
    for (let y = top + 2; y < top + 120; y += 4) {
      const r = document.caretRangeFromPoint(box.left + 4, y);
      if (!r || r.startContainer.nodeType !== 3) continue;
      const line = r.getBoundingClientRect();
      if (line.top < top - 2) continue;
      const t = (r.startContainer as Text).data;
      let a = r.startOffset;
      while (a > 0 && !/\s/.test(t[a - 1]!)) a--;
      return t.slice(a, a + 30);
    }
    return '';
  });

/** True if these words are on screen within the top couple of lines. */
const nearTop = (page: Page, want: string) =>
  page.evaluate((want) => {
    const top = document.getElementById('main')!.getBoundingClientRect().top;
    const r = document.createRange();
    const walker = document.createTreeWalker(document.querySelector('.chapter-text')!, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
      for (let i = n.data.indexOf(want); i >= 0; i = n.data.indexOf(want, i + 1)) {
        r.setStart(n, i);
        r.setEnd(n, i + 1);
        const y = r.getBoundingClientRect().top - top;
        if (y > -5 && y < 80) return true;
      }
    }
    return false;
  }, want);

async function scrollTo(page: Page, fraction: number) {
  await page.locator('.chapter-meta').tap(); // the owner's finger on the page (a scroll by a script alone isn't the owner reading)
  await page.evaluate((f) => {
    const main = document.getElementById('main')!;
    main.dispatchEvent(new TouchEvent('touchstart', { touches: [] })); // the finger that scrolls (the tap above brought the menu back; this hides it)
    main.scrollTop = (main.scrollHeight - main.clientHeight) * f;
  }, fraction);
  await page.waitForTimeout(900); // saved a moment after scrolling stops
}

test('leaving mid-chapter and coming back by Continue opens the same line', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/read/${CH20}?r=2`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  await scrollTo(page, 0.4);
  const before = await topWords(page);
  expect(before.length, 'found the words at the top').toBeGreaterThan(3);

  // Somewhere else entirely, then back through the chapter list's Continue card.
  await page.evaluate(() => (location.hash = '#/forums'));
  await page.evaluate((s) => (location.hash = `#/threads/${s}/chapters`), STORY);
  const card = page.locator('.continue-card');
  await expect(card).toContainText('Chapter 20 — The Mission');
  await expect(card).toContainText(/about (3\d|4\d)%/);
  await expect(page.locator('.chapter-row').nth(19).getByLabel('Reading now')).toBeVisible();
  await card.tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  await page.waitForTimeout(500);
  // The line that was partly showing at the top edge is shown whole, so the words may be one line down.
  expect(await nearTop(page, before), `"${before}" at the top (top shows "${await topWords(page)}")`).toBe(true);
  expect(errors).toEqual([]);
});

test('turning the phone keeps the same line at the top', async ({ page }) => {
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/read/${CH20}?r=2`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  await scrollTo(page, 0.6);
  const before = await topWords(page);
  const size = page.viewportSize()!;
  await page.setViewportSize({ width: size.height, height: size.width });
  await page.waitForTimeout(600);
  const sideways = await topWords(page);
  const sidewaysOk = await nearTop(page, before);
  await page.setViewportSize(size);
  await page.waitForTimeout(600);
  const back = await topWords(page);
  expect(sidewaysOk, `sideways: "${before}" near the top (top shows "${sideways}")`).toBe(true);
  expect(await nearTop(page, before), `turned back: "${before}" near the top (top shows "${back}")`).toBe(true);
});

test('press and hold: bookmark with a note, teal stripe, list, and jump back', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/read/${CH20}?r=2`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  await scrollTo(page, 0.5);
  const words = await topWords(page);

  // A real press and hold with a finger, in the middle of the screen.
  // A line of text near the middle of the screen (fonts differ between computers, so the exact middle may be a blank gap).
  const { x, y, gap } = await page.evaluate(() => {
    const main = document.getElementById('main')!.getBoundingClientRect();
    const mid = main.top + main.height / 2;
    const walker = document.createTreeWalker(document.querySelector('.chapter-text')!, NodeFilter.SHOW_TEXT);
    let best: { y: number; d: number; gap: number } | null = null;
    for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
      if (n.data.trim().length < 20) continue;
      const r = document.createRange();
      r.selectNodeContents(n);
      const rects = [...r.getClientRects()];
      if (!rects.length) continue;
      const last = rects[rects.length - 1]!;
      for (const b of rects) {
        const cy = b.top + b.height / 2;
        if (cy < main.top + 60 || cy > main.bottom - 60) continue;
        if (!best || Math.abs(cy - mid) < best.d) best = { y: cy, d: Math.abs(cy - mid), gap: last.bottom + 6 };
      }
    }
    return { x: main.left + main.width / 2, y: best!.y, gap: best!.gap };
  });
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.waitForTimeout(800);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const sheet = page.getByRole('dialog');
  await expect(sheet).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1); // opened once, not twice
  for (const b of await sheet.getByRole('button').all()) {
    expect((await b.boundingBox())!.height, 'buttons big enough to tap').toBeGreaterThanOrEqual(44);
  }
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-bookmark-sheet.png' });
  const quote = (await sheet.locator('.para-quote').textContent())!.replace(/…$/, '').slice(0, 40);
  await sheet.getByRole('textbox').fill('big fight');
  await sheet.getByRole('button', { name: '🔖 Bookmark this paragraph' }).tap();
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('.bookmark-stripe')).toHaveCount(1);
  const stripe = (await page.locator('.bookmark-stripe').boundingBox())!;
  expect(stripe.y, 'stripe beside the held paragraph').toBeLessThan(y + 4);
  expect(stripe.y + stripe.height).toBeGreaterThan(y - 4);
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-bookmark-stripe.png' });

  // Holding the blank gap just after a paragraph takes the next paragraph (below the gap).
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: gap }] });
  await page.waitForTimeout(800);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const gapSheet = page.getByRole('dialog');
  await expect(gapSheet).toBeVisible();
  const gapQuote = (await gapSheet.locator('.para-quote').textContent())!;
  expect(gapQuote.length).toBeGreaterThan(0);
  expect(gapQuote.startsWith(quote), `the next paragraph, not the held one ("${gapQuote.slice(0, 40)}")`).toBe(false);
  await expect(gapSheet.getByRole('button', { name: 'Remove bookmark' })).toHaveCount(0);
  await gapSheet.getByRole('button', { name: 'Cancel' }).tap();
  await expect(gapSheet).toHaveCount(0);

  // To the top of the chapter, then open the list from the top bar.
  await page.evaluate(() => (document.getElementById('main')!.scrollTop = 0));
  await page.getByRole('link', { name: 'Bookmarks' }).tap();
  await expect(page.locator('.bookmark-row')).toHaveCount(1);
  await expect(page.locator('.bookmark-row')).toContainText('big fight');
  await expect(page.locator('.bookmark-row')).toContainText(quote);
  const main = page.locator('#main');
  expect(await main.evaluate((m) => m.scrollWidth <= m.clientWidth + 1), 'list fits the width').toBe(true);
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-bookmarks.png' });
  await page.locator('.bookmark-row .row-main').tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  await page.waitForTimeout(500);
  const top = await topWords(page);
  expect(quote.startsWith(top.slice(0, 15)), `opens at the bookmarked paragraph ("${top}" vs "${quote}")`).toBe(true);
  expect(words.length).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('chapter list with a Continue card and bookmark button fits every size', async ({ page }, info) => {
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/read/${CH20}?r=2`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  await scrollTo(page, 0.3);
  await page.evaluate((s) => (location.hash = `#/threads/${s}/chapters`), STORY);
  await expect(page.locator('.continue-card')).toBeVisible();
  expect(await page.locator('#main').evaluate((m) => m.scrollWidth <= m.clientWidth + 1), 'fits the width').toBe(true);
  const btn = (await page.getByRole('link', { name: /^Bookmarks/ }).boundingBox())!;
  expect(btn.height).toBeGreaterThanOrEqual(40);
  if (info.project.name === 'owner') await page.screenshot({ path: 'test-results/screens/owner-continue.png' });
});

test('leaving right after scrolling to the end still saves (✓ on that chapter)', async ({ page }) => {
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/read/${CH20}?r=2`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  await page.waitForTimeout(300);
  await page.locator('#main').tap({ position: { x: 20, y: 300 } }); // the owner touches the page
  await page.evaluate((s) => {
    const main = document.getElementById('main')!;
    main.scrollTop = main.scrollHeight;
    setTimeout(() => (location.hash = `#/threads/${s}/chapters`), 50); // leave well within the save delay
  }, STORY);
  await expect(page.locator('.chapter-row')).toHaveCount(21);
  await expect(page.locator('.chapter-row').nth(19).getByLabel('Read')).toBeVisible();
});

test('changing text size, font and spacing keeps the same line at the top (step 2.3)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/read/${CH20}?r=2`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  await scrollTo(page, 0.5);
  const before = await topWords(page);
  expect(before.length, 'found the words at the top').toBeGreaterThan(3);
  // Opened mid-chapter (a tap would first scroll the page up to the header's button).
  await page.getByRole('button', { name: 'Text settings' }).dispatchEvent('click');
  const bigger = page.getByRole('button', { name: 'Bigger text' });
  const smaller = page.getByRole('button', { name: 'Smaller text' });
  const steps: [string, () => Promise<void>][] = [
    ['bigger x3', async () => { for (let i = 0; i < 3; i++) await bigger.tap(); }],
    ['largest', async () => { while (await bigger.isEnabled()) await bigger.tap(); }],
    ['serif', () => page.getByRole('radio', { name: 'Serif' }).tap()],
    ['loose', () => page.getByRole('radio', { name: 'Loose' }).tap()],
    ['smallest', async () => { while (await smaller.isEnabled()) await smaller.tap(); }],
    ['mono + tight', async () => { await page.getByRole('radio', { name: 'Mono' }).tap(); await page.getByRole('radio', { name: 'Tight' }).tap(); }],
  ];
  for (const [name, act] of steps) {
    await act();
    await page.waitForTimeout(400);
    expect(await nearTop(page, before), `${name}: "${before}" near the top (top shows "${await topWords(page)}")`).toBe(true);
  }
  await page.getByRole('button', { name: 'Done' }).tap();
  // Settings stay after the app is closed and opened again.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  const st = await page.evaluate(() => {
    const c = getComputedStyle(document.querySelector('.content')!);
    return { size: c.fontSize, family: c.fontFamily };
  });
  expect(st.size).toBe('12px');
  expect(st.family).toMatch(/mono/i);
  expect(errors).toEqual([]);
});

test('text panel and Settings page fit every size; buttons big enough to tap (step 2.3)', async ({ page }, info) => {
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/read/${CH20}?r=2`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  await page.getByRole('button', { name: 'Text settings' }).tap();
  const check = () =>
    page.evaluate(() => {
      const out: string[] = [];
      if (document.scrollingElement!.scrollWidth > innerWidth) out.push('page scrolls sideways');
      for (const el of document.querySelectorAll<HTMLElement>('.step-btn, .seg-btn, .aa-btn, .icon-btn')) {
        const r = el.getBoundingClientRect();
        if (!r.width || el.closest('.sidebar-layer:not(.open)')) continue; // the closed side bar waits off screen
        if (r.height < 44 || r.width < 44) out.push(`too small to tap: ${el.textContent} ${Math.round(r.width)}×${Math.round(r.height)}`);
        if (r.right > innerWidth + 1 || r.left < -1) out.push(`off screen: ${el.textContent}`);
      }
      const sheet = document.querySelector('.text-sheet')?.getBoundingClientRect();
      if (sheet && sheet.top < 0) out.push('panel taller than the screen');
      return out;
    });
  expect(await check()).toEqual([]);
  await page.screenshot({ path: info.outputPath('text-panel.png') });
  await page.getByRole('button', { name: 'Done' }).tap();
  await page.evaluate(() => (location.hash = '#/settings'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
  expect(await check()).toEqual([]);
  await page.screenshot({ path: info.outputPath('settings-page.png') });
});

test('mid-chapter: a tap brings back the header (held at the top) and the bottom menu; Aa works from there (step 2.3)', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/read/${CH20}?r=2`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  await expect(page.locator('.bottom-nav')).toHaveCount(0);
  await scrollTo(page, 0.5);
  const before = await topWords(page);
  const header = page.locator('.topbar');
  const mainTop = await page.evaluate(() => document.getElementById('main')!.getBoundingClientRect().top);
  expect((await header.boundingBox())!.y, 'header scrolled away').toBeLessThan(mainTop - 20);
  // Tap the middle of the screen, on the text.
  const size = page.viewportSize()!;
  await page.touchscreen.tap(size.width / 2, size.height / 2);
  await expect(page.locator('.bottom-nav')).toBeVisible();
  await expect.poll(async () => Math.round((await header.boundingBox())!.y)).toBe(Math.round(mainTop));
  expect(await nearTop(page, before), 'same text still at the top (under the header)').toBeTruthy();
  await page.screenshot({ path: info.outputPath('bars-shown.png') });
  // Aa from the header that came back: opens without jumping to the start of the chapter.
  await page.getByRole('button', { name: 'Text settings' }).click({ noWaitAfter: true });
  await expect(page.getByRole('dialog', { name: 'Text settings' })).toBeVisible();
  const scrolled = await page.evaluate(() => document.getElementById('main')!.scrollTop);
  expect(scrolled, 'still mid-chapter').toBeGreaterThan(2000);
  await page.getByRole('button', { name: 'Done' }).tap();
  // Tap again: both go away; the text stays where it was.
  await page.touchscreen.tap(size.width / 2, size.height / 2);
  await expect(page.locator('.bottom-nav')).toHaveCount(0);
  expect(await nearTop(page, before), `"${before}" still near the top`).toBe(true);
  expect(errors).toEqual([]);
});

test('Settings page with every option changed fits; hidden pictures show a tap line; spoilers open (step 2.3)', async ({ page }, info) => {
  await serveQQ(page);
  await page.goto('/#/settings');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
  await page.getByRole('switch', { name: /Hide pictures/ }).tap();
  await page.getByRole('radio', { name: 'Hidden' }).tap();
  await expect(page.getByText('Not shown at all.')).toBeVisible();
  await page.getByRole('radio', { name: 'Open' }).tap();
  await page.getByRole('switch', { name: /Always show bottom menu/ }).tap();
  const problems = await page.evaluate(() => {
    const out: string[] = [];
    if (document.scrollingElement!.scrollWidth > innerWidth) out.push('page scrolls sideways');
    const main = document.getElementById('main')!;
    if (main.scrollWidth > main.clientWidth + 1) out.push('content scrolls sideways');
    for (const el of document.querySelectorAll<HTMLElement>('.seg-btn, .set-switch, .step-btn')) {
      const r = el.getBoundingClientRect();
      if (r.height < 44) out.push(`too small to tap: ${el.textContent}`);
    }
    return out;
  });
  expect(problems).toEqual([]);
  await page.screenshot({ path: info.outputPath('settings-all.png'), fullPage: true });
  await page.evaluate((s) => (location.hash = `#/threads/${s}/page-1`), STORY);
  await expect(page.locator('.post').first()).toBeVisible();
  await expect(page.locator('.bottom-nav'), 'always show bottom menu').toBeVisible();
  const pics = await page.locator('.post .c-img').count();
  const lines = await page.locator('.post .pic-hidden:visible').count();
  expect(pics, 'no pictures downloaded').toBe(0);
  expect(lines, 'the sample thread has pictures outside spoilers').toBeGreaterThan(0);
  {
    await page.locator('.post .pic-hidden:visible').first().tap();
    await expect(page.locator('.post .c-img')).toHaveCount(1);
  }
  // Spoilers set to always open.
  expect(await page.locator('.c-spoiler').count()).toBeGreaterThan(0);
  expect(await page.locator('.c-spoiler:not([open])').count()).toBe(0);
});

test('changing text size on the Settings page, then Back: the same line, not the old pixel spot (0.5 review)', async ({ page }) => {
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/read/${CH20}?r=2`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  await scrollTo(page, 0.5);
  const before = await topWords(page);
  await page.evaluate(() => (location.hash = '#/settings'));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');
  for (let i = 0; i < 6; i++) await page.getByRole('button', { name: 'Bigger text' }).tap();
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  await page.waitForTimeout(900);
  expect(await nearTop(page, before), `"${before}" near the top (top shows "${await topWords(page)}")`).toBe(true);
  // And the saved spot is that line too (Continue goes back to it).
  await page.evaluate((s) => (location.hash = `#/threads/${s}/chapters`), STORY);
  await page.locator('.continue-card').tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  await page.waitForTimeout(600);
  expect(await nearTop(page, before), `Continue: "${before}" near the top (top shows "${await topWords(page)}")`).toBe(true);
});

test('header and menu brought back by a tap stay when the phone is turned; a finger scroll hides them (0.5 crash check)', async ({ page }) => {
  await serveQQ(page);
  await page.goto(`/#/threads/${STORY}/read/${CH20}?r=2`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chapter 20 — The Mission');
  await scrollTo(page, 0.5);
  const size = page.viewportSize()!;
  await page.touchscreen.tap(8, size.height / 2); // the page margin, as the crash check does
  await expect(page.locator('.bottom-nav')).toBeVisible();
  await page.setViewportSize({ width: size.height, height: size.width });
  await page.waitForTimeout(800);
  await expect(page.locator('.bottom-nav'), 'still shown after turning').toBeVisible();
  await page.setViewportSize(size);
  await page.waitForTimeout(800);
  await expect(page.locator('.bottom-nav'), 'still shown after turning back').toBeVisible();
  // The owner's finger scrolling on hides them.
  await page.evaluate(() => { const m = document.getElementById('main')!; m.dispatchEvent(new TouchEvent('touchstart', { touches: [] })); m.scrollTop += 400; });
  await expect(page.locator('.bottom-nav')).toHaveCount(0);
});
