import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from './app';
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
    expect(getSettings()).toEqual({ size: 22, font: 'serif', spacing: 'loose' });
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
    location.hash = `#/threads/${STORY}`;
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
