import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from './app';
import type { CNode } from './qq/content';
import {
  DEFAULTS, MAX_SIZE, MIN_SIZE, TEXT_CHANGED, TEXT_WILL_CHANGE,
  applySettings, clean, getSettings, resetSettingsForTest, setSettings,
} from './settings';

const STORY = 'reaching-for-home-exalted-si-halo.41752';
const CH20 = '14043619';
const css = (k: string) => document.documentElement.style.getPropertyValue(k);

beforeEach(() => {
  location.hash = '';
  resetSettingsForTest();
  document.documentElement.removeAttribute('style');
});
afterEach(cleanup);

describe('Text settings (step 2.3)', () => {
  it('starts at the defaults and puts them on the page', () => {
    expect(getSettings()).toEqual(DEFAULTS);
    applySettings();
    expect(css('--read-size')).toBe('16px');
    expect(css('--read-font')).toContain('sans-serif');
    expect(css('--read-spacing')).toBe('1.65');
  });

  it('saves on the phone and comes back after the app restarts', () => {
    setSettings({ size: 22, font: 'serif', spacing: 'loose' });
    resetSettingsForTest(); // as if the app was closed and opened again
    expect(getSettings()).toEqual({ ...DEFAULTS, size: 22, font: 'serif', spacing: 'loose' });
    applySettings();
    expect(css('--read-size')).toBe('22px');
    expect(css('--read-font')).toContain('serif');
    expect(css('--read-spacing')).toBe('1.95');
  });

  it('extremes: size stays between the lowest and highest; damaged saved data falls back to defaults', () => {
    expect(setSettings({ size: 999 }).size).toBe(MAX_SIZE);
    expect(setSettings({ size: -5 }).size).toBe(MIN_SIZE);
    expect(clean({ size: Number.NaN, font: 'comic', spacing: 7 })).toEqual(DEFAULTS);
    expect(clean(null)).toEqual(DEFAULTS);
    expect(clean('junk')).toEqual(DEFAULTS);
    localStorage.setItem('qq.settings', '{not json');
    resetSettingsForTest();
    expect(getSettings()).toEqual(DEFAULTS);
  });

  it('tells the reader before and after the text rewraps (so it keeps the line); nothing if unchanged', () => {
    const got: string[] = [];
    const a = () => got.push(`before:${css('--read-size')}`);
    const b = () => got.push(`after:${css('--read-size')}`);
    window.addEventListener(TEXT_WILL_CHANGE, a);
    window.addEventListener(TEXT_CHANGED, b);
    applySettings();
    setSettings({ size: 17 });
    setSettings({ size: 17 });
    window.removeEventListener(TEXT_WILL_CHANGE, a);
    window.removeEventListener(TEXT_CHANGED, b);
    expect(got).toEqual(['before:16px', 'after:17px']);
  });

  it('Aa in the reader opens the panel; buttons change the text; − / + stop at the ends; Done closes', async () => {
    location.hash = `#/threads/${STORY}/read/${CH20}?r=2`;
    render(<App />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Chapter 20 — The Mission'));
    fireEvent.click(screen.getByRole('button', { name: 'Text settings' }));
    const panel = screen.getByRole('dialog', { name: 'Text settings' });
    fireEvent.click(screen.getByRole('button', { name: 'Bigger text' }));
    expect(css('--read-size')).toBe('17px');
    fireEvent.click(screen.getByRole('radio', { name: 'Serif' }));
    expect(screen.getByRole('radio', { name: 'Serif' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('radio', { name: 'Tight' }));
    expect(css('--read-spacing')).toBe('1.4');
    setSettings({ size: MAX_SIZE });
    await waitFor(() => expect((screen.getByRole('button', { name: 'Bigger text' }) as HTMLButtonElement).disabled).toBe(true));
    setSettings({ size: MIN_SIZE });
    await waitFor(() => expect((screen.getByRole('button', { name: 'Smaller text' }) as HTMLButtonElement).disabled).toBe(true));
    expect(panel.textContent).toContain(String(MIN_SIZE));
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    // The chapter is still there (not reloaded from QQ).
    expect(document.querySelector('.chapter-text')?.textContent?.length).toBeGreaterThan(1000);
  });

  it('thread pages have Aa too, next to Continue / Chapters', async () => {
    location.hash = `#/threads/${STORY}/page-1`;
    render(<App />);
    await screen.findByRole('link', { name: 'Chapters' });
    fireEvent.click(screen.getByRole('button', { name: 'Text settings' }));
    expect(screen.getByRole('dialog', { name: 'Text settings' })).toBeTruthy();
  });

  it('side bar → Settings opens the Settings page with the same controls and a sample', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Open side menu' }));
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    await waitFor(() => expect(location.hash).toBe('#/settings'));
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Settings'));
    fireEvent.click(screen.getByRole('radio', { name: 'Mono' }));
    expect(getSettings().font).toBe('mono');
    expect(document.querySelector('.set-sample')?.textContent).toContain('quick brown fox');
  });
});

describe('Hide pictures and spoilers (step 2.3 piece 2)', () => {
  const PIC: CNode = { t: 'img', src: 'https://example.com/a.png', alt: 'a.png' };
  const SPOIL: CNode = { t: 'spoiler', title: 'Secret', c: ['Hidden words'] };
  const INLINE: CNode = { t: 'ispoiler', c: ['surprise'] };
  const show = async () => {
    const { Content } = await import('./components/Content');
    return render(<Content content={['Before ', PIC, SPOIL, 'Inline ', INLINE, ' after.']} />).container;
  };
  const visibleText = (c: Element) => {
    // What a person sees: leave out anything hidden.
    const copy = c.cloneNode(true) as Element;
    copy.querySelectorAll('[hidden]').forEach((e) => e.remove());
    copy.querySelectorAll('details:not([open]) > :not(summary)').forEach((e) => e.remove());
    return copy.textContent;
  };

  it('defaults: pictures shown, spoilers folded (as before)', async () => {
    const c = await show();
    expect(c.querySelector('img.c-img')).toBeTruthy();
    expect((c.querySelector('details') as HTMLDetailsElement).open).toBe(false);
    expect(visibleText(c)).not.toContain('surprise');
  });

  it('hide pictures: a "tap to show" line, no picture downloaded until tapped; tapping shows just that one', async () => {
    setSettings({ pictures: 'tap' });
    const c = await show();
    expect(c.querySelector('img')).toBeNull();
    const btn = screen.getByRole('button', { name: /Picture — tap to show/ });
    expect(btn.hasAttribute('data-no-text')).toBe(true);
    fireEvent.click(btn);
    expect(c.querySelector('img.c-img')?.getAttribute('src')).toBe('https://example.com/a.png');
  });

  it('spoilers always open; spoilers hidden; switching back to folded', async () => {
    setSettings({ spoilers: 'open' });
    const c = await show();
    expect((c.querySelector('details') as HTMLDetailsElement).open).toBe(true);
    expect(visibleText(c)).toContain('Hidden words');
    expect(visibleText(c)).toContain('surprise');
    setSettings({ spoilers: 'hidden' });
    await waitFor(() => expect(visibleText(c)).not.toContain('Spoiler'));
    expect(visibleText(c)).not.toContain('surprise');
    expect(visibleText(c)).toBe('Before Inline  after.');
    setSettings({ spoilers: 'folded' });
    await waitFor(() => expect(visibleText(c)).toContain('Spoiler: Secret'));
  });

  it('the words counted for reading spots are the same whatever the settings', async () => {
    const { textMap } = await import('./reading/textPos');
    const texts: string[] = [];
    for (const change of [{}, { spoilers: 'open' }, { spoilers: 'hidden' }, { pictures: 'tap' }, { spoilers: 'folded', pictures: 'show' }] as const) {
      setSettings(change);
      cleanup();
      const c = await show();
      texts.push(textMap(c).text);
    }
    expect(new Set(texts).size).toBe(1);
  });

  it('Settings page: switches and spoiler choice; damaged values fall back', async () => {
    location.hash = '#/settings';
    render(<App />);
    fireEvent.click(await screen.findByRole('switch', { name: /Hide pictures/ }));
    expect(getSettings().pictures).toBe('tap');
    fireEvent.click(screen.getByRole('radio', { name: 'Hidden' }));
    expect(getSettings().spoilers).toBe('hidden');
    fireEvent.click(screen.getByRole('switch', { name: /Always show bottom menu/ }));
    expect(getSettings().alwaysMenu).toBe(true);
    expect(clean({ spoilers: 'gone', pictures: 'maybe', alwaysMenu: 'yes' })).toMatchObject({ spoilers: 'folded', pictures: 'show', alwaysMenu: false });
  });
});

describe('Bottom menu while reading (step 2.3 piece 3)', () => {
  const nav = () => document.querySelector('.bottom-nav');
  it('hidden in a chapter and on thread pages; shown on other pages; tap on the text brings it back, tap again hides', async () => {
    location.hash = `#/threads/${STORY}/read/${CH20}?r=2`;
    render(<App />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Chapter 20 — The Mission'));
    expect(nav()).toBeNull();
    const para = document.querySelector('.chapter-text p, .chapter-text .content')!;
    fireEvent.click(para);
    await waitFor(() => expect(nav()).not.toBeNull());
    expect(document.querySelector('.app')!.classList.contains('bars-shown')).toBe(true);
    fireEvent.click(para);
    await waitFor(() => expect(nav()).toBeNull());
    // Taps meant for something else don't count.
    fireEvent.click(screen.getByRole('button', { name: 'Text settings' }));
    expect(nav()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(nav()).toBeNull();
    // Leaving for a non-reading page: menu is back; coming back: hidden again.
    location.hash = '#/forums';
    await waitFor(() => expect(nav()).not.toBeNull());
    location.hash = `#/threads/${STORY}/page-1`;
    await screen.findByRole('link', { name: 'Chapters' });
    expect(nav()).toBeNull();
  });

  it('scrolling on with a finger after the tap hides them again; the app\'s own scrolling doesn\'t', async () => {
    location.hash = `#/threads/${STORY}/read/${CH20}?r=2`;
    render(<App />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Chapter 20 — The Mission'));
    fireEvent.click(document.querySelector('.chapter-text .content')!);
    await waitFor(() => expect(nav()).not.toBeNull());
    const m = document.getElementById('main')!;
    m.scrollTop = 500; // e.g. the line put back after the phone turned
    fireEvent.scroll(m);
    await new Promise((r) => setTimeout(r, 50));
    expect(nav()).not.toBeNull();
    fireEvent.touchStart(m);
    m.scrollTop = 1000;
    fireEvent.scroll(m);
    await waitFor(() => expect(nav()).toBeNull());
  });

  it('"Always show bottom menu" keeps it on screen while reading', async () => {
    setSettings({ alwaysMenu: true });
    location.hash = `#/threads/${STORY}/read/${CH20}?r=2`;
    render(<App />);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Chapter 20 — The Mission'));
    expect(nav()).not.toBeNull();
  });
});

describe('0.5 review fixes', () => {
  it('tap to show a picture that is also a link: shows it, doesn\'t follow the link', async () => {
    setSettings({ pictures: 'tap' });
    const { Content } = await import('./components/Content');
    location.hash = '#/forums';
    const linked: CNode = { t: 'a', href: '', route: '#/threads/x.1', c: [{ t: 'img', src: 'https://example.com/b.png', alt: '' }] } as CNode;
    const { container } = render(<Content content={[linked]} />);
    const btn = screen.getByRole('button', { name: /Picture — tap to show/ });
    const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
    btn.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    await waitFor(() => expect(container.querySelector('img.c-img')).toBeTruthy());
    expect(location.hash).toBe('#/forums');
  });

  it('a tap on the words of an opened inline spoiler toggles the bars like any text', async () => {
    const { isTextTap } = await import('./readingBars');
    const main = document.createElement('main');
    main.className = 'screen';
    main.innerHTML = '<span class="ispoiler shown"><span class="ispoiler-c">open words</span></span><span class="ispoiler"><span data-no-text>■■■■</span></span>';
    document.body.appendChild(main);
    try {
      expect(isTextTap(main.querySelector('.ispoiler-c'))).toBe(true);
      expect(isTextTap(main.querySelector('[data-no-text]'))).toBe(false);
    } finally {
      main.remove();
    }
  });

  it('the version, as on the Releases page, shows in Settings and the side menu', async () => {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
    const shown = version.replace(/\.0$/, '');
    location.hash = '#/settings';
    render(<App />);
    expect(await screen.findByText(`QQ Reader version ${shown}`)).toBeTruthy();
    expect(screen.getByText(`Version ${shown}`).closest('.sidebar')).toBeTruthy();
  });

  it('highlight colour, pure black and side margins: applied at once and remembered; damaged values fall back', async () => {
    location.hash = '#/settings';
    render(<App />);
    fireEvent.click(await screen.findByRole('radio', { name: 'Purple' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Pure black' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Wide' }));
    const root = document.documentElement;
    expect(root.style.getPropertyValue('--accent')).toBe('#a78bfa');
    expect(root.style.getPropertyValue('--accent-soft')).toBe('#a78bfa24');
    expect(root.style.getPropertyValue('--read-margin')).toBe('32px');
    expect(root.classList.contains('black')).toBe(true);
    expect(JSON.parse(localStorage.getItem('qq.settings')!)).toMatchObject({ accent: 'purple', black: true, margins: 'wide' });
    fireEvent.click(screen.getByRole('radio', { name: 'Dark grey' }));
    expect(root.classList.contains('black')).toBe(false);
    expect(clean({ accent: 'red;}', black: 'yes', margins: 99, librarySort: 'x' })).toMatchObject({ accent: 'teal', black: false, margins: 'normal', librarySort: 'read' });
  });
});
