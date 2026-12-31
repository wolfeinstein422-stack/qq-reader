// Volume buttons, the home screen button and links from other apps, app lock switch.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from './app';
import { memoryChecks, setChecksForTest } from './checks/native';
import { openLaunchRoute } from './checks/store';
import { saveSpot } from './reading/store';
import { setPhoneForTest } from './phone';
import { resetSettingsForTest, setSettings } from './settings';

const READ = '#/threads/reaching-for-home-exalted-si-halo.41752/read/13937046?r=1';
beforeEach(() => {
  resetSettingsForTest();
  location.hash = '';
});
afterEach(async () => {
  cleanup();
  await new Promise((r) => setTimeout(r, 50)); // Preact tidies up a moment later
  setPhoneForTest(null);
  setChecksForTest(null);
});

it('volume buttons are only taken while reading, only when switched on, and turn the page', async () => {
  const told: boolean[] = [];
  let press: (down: boolean) => void = () => undefined;
  setPhoneForTest({ native: true, volumeKeys: async (on) => void told.push(on), onVolume: (fn) => ((press = fn), () => undefined) });
  location.hash = READ;
  render(<App />);
  await waitFor(() => expect(document.querySelector('.chapter-text')).toBeTruthy());
  expect(told).toEqual([]);
  setSettings({ volumeKeys: true });
  await waitFor(() => expect(told).toEqual([true]));
  const m = document.getElementById('main')!;
  const by = vi.fn();
  m.scrollBy = by as never;
  Object.defineProperty(m, 'clientHeight', { value: 1000 });
  press(true);
  press(false);
  expect(by.mock.calls.map((c) => c[0].top)).toEqual([880, -880]);
  fireEvent.click(screen.getByRole('button', { name: 'Text settings' }));
  await waitFor(() => expect(document.querySelector('.sheet-layer')).toBeTruthy());
  press(true); // a sheet is open
  expect(by).toHaveBeenCalledTimes(2);
  location.hash = '#/library';
  await waitFor(() => expect(told).toEqual([true, false]));
});

it('the home screen button opens the last story at its spot, or the Library if there is none', async () => {
  const c = memoryChecks();
  setChecksForTest(c);
  c.route = '#/last';
  await openLaunchRoute();
  expect(location.hash).toBe('#/library');
  const spot = { post: '13937046', group: 1, story: 'S', chapter: 'C', para: 0, snippet: '', pct: 5 };
  saveSpot({ ...spot, thread: 'old.1', offset: 5 });
  await new Promise((r) => setTimeout(r, 5));
  saveSpot({ ...spot, thread: 'new.2', offset: 7 });
  c.route = '#/last';
  await openLaunchRoute();
  expect(location.hash).toBe('#/threads/new.2/read/13937046?o=7');
});

it('a QQ link opens its page; other addresses never do', async () => {
  const c = memoryChecks();
  setChecksForTest(c);
  c.link = 'https://forum.questionablequesting.com/threads/some-story.123/page-4#post-55';
  await openLaunchRoute();
  expect(location.hash).toBe('#/threads/some-story.123/post-55');
  for (const bad of ['https://evil.example/threads/x.1/', 'javascript:alert(1)', 'https://forum.questionablequesting.com/help/terms/']) {
    c.link = bad;
    await openLaunchRoute();
    expect(location.hash).toBe('#/threads/some-story.123/post-55');
  }
});

it('the app lock switch only moves once the phone agreed', async () => {
  let agree = false;
  setPhoneForTest({ native: true, lockOn: async () => false, setLock: async () => agree });
  location.hash = '#/settings';
  render(<App />);
  const sw = () => screen.getByRole('switch', { name: /Lock the app/ });
  fireEvent.click(sw());
  await new Promise((r) => setTimeout(r, 10));
  expect(sw().getAttribute('aria-checked')).toBe('false');
  agree = true;
  fireEvent.click(sw());
  await waitFor(() => expect(sw().getAttribute('aria-checked')).toBe('true'));
});
