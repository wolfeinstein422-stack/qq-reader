import { expect, test, type Page } from '@playwright/test';
import { serveQQ } from './qq';

const wide = (page: Page) => page.evaluate(() => { const m = document.getElementById('main')!; return m.scrollWidth - m.clientWidth; });

test('Library find and sort fit; Back from a story keeps what was typed', async ({ page }, info) => {
  await serveQQ(page);
  await page.addInitScript(() => {
    const e = (n: number, title: string, author: string) => ({ key: String(n), id: `s.${n}`, title, author, added: 1000 - n });
    localStorage.setItem('qq.library', JSON.stringify([e(41752, 'Reaching for home (Exalted SI/Halo)', 'Yzarc'), e(2, 'A Second Story', 'WriterTwo'), e(3, 'Zero Hour', 'WriterOne')].map((x) => (x.key === '41752' ? { ...x, id: 'reaching-for-home-exalted-si-halo.41752' } : x))));
  });
  await page.goto('/#/library');
  await expect(page.locator('.library-row')).toHaveCount(3);
  expect(await wide(page)).toBeLessThan(1);
  await page.screenshot({ path: info.outputPath('library.png') });
  await page.getByRole('textbox', { name: 'Find in your Library' }).fill('halo');
  await expect(page.locator('.library-row')).toHaveCount(1);
  await page.getByRole('link', { name: 'Chapters' }).tap();
  await expect(page.locator('.chapter-row').first()).toBeVisible();
  await page.goBack();
  await expect(page.locator('.library-row')).toHaveCount(1);
});

test('Look: colours and margins fit', async ({ page }, info) => {
  await serveQQ(page);
  await page.goto('/#/settings');
  await page.getByRole('radio', { name: 'Purple' }).tap();
  await page.getByRole('radio', { name: 'Pure black' }).tap();
  expect(await wide(page)).toBeLessThan(1);
  await page.screenshot({ path: info.outputPath('look.png') });
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(0, 0, 0)');
  const width = async (m: string) => {
    await page.goto('/#/settings');
    await page.getByRole('radio', { name: m }).tap();
    await page.goto('/#/threads/reaching-for-home-exalted-si-halo.41752/read/13937046?r=1');
    await expect(page.locator('.chapter-text')).toBeVisible();
    expect(await wide(page)).toBeLessThan(1);
    await page.screenshot({ path: info.outputPath(`${m}.png`) });
    return (await page.locator('.chapter-text').boundingBox())!.width;
  };
  const [narrow, wideText] = [await width('Narrow'), await width('Wide')];
  expect(narrow - wideText).toBe(48);
});
