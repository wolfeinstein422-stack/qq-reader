import { expect, test, type Page } from '@playwright/test';
import { serveQQ } from './qq';

const TABS = ['Forums', 'Library', 'History', 'Account'];
const TEAL = 'rgb(45, 212, 191)';

async function open(page: Page, errors: string[]) {
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(e.message));
  await serveQQ(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Forums');
}

test('menu opens every page and the theme is dark with teal highlight', async ({ page }) => {
  const errors: string[] = [];
  await open(page, errors);

  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe('rgb(18, 20, 23)');

  for (const label of TABS) {
    const btn = page.getByRole('button', { name: label });
    await btn.tap();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(label);
    await expect(btn).toHaveAttribute('aria-current', 'page');
    await expect(btn).toHaveCSS('color', TEAL);
  }
  expect(errors, 'no errors in the page').toEqual([]);
});

test('layout fits the phone screen', async ({ page }, info) => {
  const errors: string[] = [];
  await open(page, errors);
  const vp = page.viewportSize()!;

  const problems = await page.evaluate(() => {
    const out: string[] = [];
    const se = document.scrollingElement!;
    if (se.scrollWidth > innerWidth) out.push(`page scrolls sideways (${se.scrollWidth}px)`);
    const main = document.getElementById('main')!;
    if (main.scrollWidth > main.clientWidth) out.push('content scrolls sideways');
    for (const l of document.querySelectorAll<HTMLElement>('.nav-label')) {
      if (l.scrollWidth > l.clientWidth) out.push(`label cut off: ${l.textContent}`);
    }
    return out;
  });
  expect(problems).toEqual([]);

  const nav = await page.getByRole('navigation', { name: 'Main menu' }).boundingBox();
  expect(nav).not.toBeNull();
  expect(Math.round(nav!.y + nav!.height)).toBe(vp.height); // sits on the bottom edge
  expect(nav!.width).toBe(vp.width);

  for (const label of TABS) {
    const box = (await page.getByRole('button', { name: label }).boundingBox())!;
    expect(box.height, `${label} tall enough to tap`).toBeGreaterThanOrEqual(48);
    expect(box.width, `${label} wide enough to tap`).toBeGreaterThanOrEqual(48);
  }

  if (info.project.name === 'owner') {
    await page.screenshot({ path: 'test-results/screens/owner-forums.png' });
  }
  expect(errors).toEqual([]);
});

test('Back goes to the previous page', async ({ page }) => {
  const errors: string[] = [];
  await open(page, errors);
  await page.getByRole('button', { name: 'Library' }).tap();
  await page.getByRole('button', { name: 'Account' }).tap();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Account');
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Library');
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Forums');
  expect(errors).toEqual([]);
});

test('page is protected against scripts from elsewhere', async ({ page }) => {
  await page.goto('/');
  const csp = await page.locator('meta[http-equiv="Content-Security-Policy"]').getAttribute('content');
  expect(csp).toContain("script-src 'self'");
  expect(csp).toContain("object-src 'none'");
  const ran = await page.evaluate(() => {
    const s = document.createElement('script');
    s.textContent = 'window.__injected = true';
    document.body.appendChild(s);
    return (window as unknown as { __injected?: boolean }).__injected === true;
  });
  expect(ran, 'an inserted inline script must be blocked').toBe(false);
});
