import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { App } from './app';
import { AWAKE_MS, setKeepOnForTest } from './keepAwake';
import { setSettings } from './settings';

const CHAPTER = '#/threads/reaching-for-home-exalted-si-halo.41752/read/13937046?r=1';
let told: boolean[];
beforeEach(() => {
  told = [];
  setKeepOnForTest((on) => told.push(on));
});
afterEach(async () => {
  vi.useRealTimers();
  cleanup();
  await new Promise((r) => setTimeout(r, 50)); // Preact runs a closed page's clean-up a moment later
  setKeepOnForTest(null);
});
const goTo = async (hash: string) => {
  location.hash = hash;
  await act(() => void window.dispatchEvent(new HashChangeEvent('hashchange')));
};

describe('Keep the screen on while reading', () => {
  it('on while reading a chapter, off on other pages', async () => {
    location.hash = '#/settings';
    render(<App />);
    expect(told).toEqual([]);
    await goTo(CHAPTER);
    expect(told).toEqual([true]);
    await goTo('#/library');
    expect(told).toEqual([true, false]);
  });

  it('ten minutes without a touch: the phone may sleep; a touch starts it again, telling the phone only on changes', () => {
    vi.useFakeTimers();
    location.hash = CHAPTER;
    render(<App />);
    act(() => void vi.advanceTimersByTime(1));
    expect(told).toEqual([true]);
    act(() => void vi.advanceTimersByTime(AWAKE_MS - 1000));
    fireEvent.touchStart(window);
    act(() => void vi.advanceTimersByTime(AWAKE_MS - 1000));
    expect(told).toEqual([true]);
    act(() => void vi.advanceTimersByTime(2000));
    expect(told).toEqual([true, false]);
    fireEvent.touchStart(window);
    expect(told).toEqual([true, false, true]);
  });

  it('the switch in Settings turns it off, and is remembered', async () => {
    location.hash = '#/settings';
    render(<App />);
    const sw = await screen.findByRole('switch', { name: /Keep the screen on/ });
    expect(sw.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(sw);
    expect(JSON.parse(localStorage.getItem('qq.settings')!).keepAwake).toBe(false);
    await goTo(CHAPTER);
    expect(told).toEqual([]);
    act(() => void setSettings({ keepAwake: true }));
    expect(told).toEqual([true]);
  });
});
