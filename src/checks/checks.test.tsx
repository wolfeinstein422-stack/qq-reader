// Background checks and alerts (steps 3.5–3.6), app side. The phone side is
// Java (android/…/checks/, tested by CheckLogicTest); here a stand-in plays it.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { App } from '../app';
import { addToLibrary, removeFromLibrary } from '../library/store';
import { isRoute } from '../routes';
import { memoryChecks, setChecksForTest } from './native';
import { buildConfig, CHECK_DEFAULTS, checkSettings, openLaunchRoute, refreshResults, resetChecksForTest, setCheckSettings, syncChecks } from './store';

const STORY = 'reaching-for-home-exalted-si-halo.41752';
const TITLE = 'Reaching for home (Exalted SI/Halo)';
let fake: ReturnType<typeof memoryChecks>;

beforeEach(() => {
  fake = memoryChecks();
  setChecksForTest(fake);
  resetChecksForTest();
  location.hash = '';
});
afterEach(() => {
  cleanup();
  setChecksForTest(null);
});

describe('Check choices (step 3.5)', () => {
  it('off by default, every 6 h, Wi-Fi only, watched threads, grouped; odd stored values fall back', () => {
    expect(checkSettings()).toEqual(CHECK_DEFAULTS);
    expect(CHECK_DEFAULTS).toMatchObject({ on: false, hours: 6, wifiOnly: true, watched: true, group: true });
    localStorage.setItem('qq.checks', JSON.stringify({ on: 'yes', hours: 3, wifiOnly: false }));
    expect(checkSettings()).toMatchObject({ on: false, hours: 6, wifiOnly: false });
    localStorage.setItem('qq.checks', '{broken');
    expect(checkSettings()).toEqual(CHECK_DEFAULTS);
  });

  it('the phone gets the Library (alerts-on stories first, taken-out ones left out) and only when something changed', async () => {
    addToLibrary({ id: 'a.1', title: 'A' });
    addToLibrary({ id: 'b.2', title: 'B' });
    addToLibrary({ id: 'c.3', title: 'C' });
    removeFromLibrary('c.3', true);
    const { setAutoSave, setStoryAlerts } = await import('../library/store');
    setStoryAlerts('b.2', false);
    addToLibrary({ id: 'd.4', title: 'D' });
    const c = buildConfig();
    expect(c.stories.map((s) => [s.id, s.alerts])).toEqual([['d.4', true], ['a.1', true], ['b.2', false]]);
    // Bell off but "Save new chapters by itself" on: still looked at.
    setAutoSave('b.2', true);
    expect(buildConfig().stories.map((s) => [s.id, s.save])).toEqual([['d.4', false], ['b.2', true], ['a.1', false]]);
    await syncChecks();
    await syncChecks();
    expect(fake.configs).toHaveLength(1);
    setCheckSettings({ on: true, hours: 12 });
    await waitFor(() => expect(fake.configs.at(-1)).toMatchObject({ on: true, hours: 12 }));
  });
});

describe('Settings and Library (steps 3.5–3.6)', () => {
  it('Settings: turning checks on shows the choices; Check now says it needs the phone app here', async () => {
    location.hash = '#/settings';
    render(<App />);
    const sw = await screen.findByRole('switch', { name: /Check in the background/ });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(screen.queryByRole('switch', { name: /Wi-Fi only/ })).toBeNull();
    fireEvent.click(sw);
    await waitFor(() => expect(checkSettings().on).toBe(true));
    fireEvent.click(screen.getByRole('radio', { name: '24 h' }));
    fireEvent.click(screen.getByRole('switch', { name: /Group alerts into one/ }));
    expect(checkSettings()).toMatchObject({ hours: 24, group: false });
    await waitFor(() => expect(fake.configs.at(-1)).toMatchObject({ on: true, hours: 24, group: false }));
    fireEvent.click(screen.getByRole('button', { name: 'Check now' }));
    await screen.findByText('Checks run in the phone app only.');
  });

  it('Library: "2 new" from the last check, gone once the chapter list is opened; the bell turns alerts off', async () => {
    addToLibrary({ id: STORY, title: TITLE });
    fake.state = { stories: { '41752': { fresh: 2, latest: 'Chapter 23' } }, lastRun: 100 };
    await refreshResults();
    location.hash = '#/library';
    const { unmount } = render(<App />);
    const row = (await screen.findByText(TITLE)).closest('li')!;
    expect(row.querySelector('.badge.new')?.textContent).toBe('2 new');
    const bell = within(row).getByRole('button', { name: `Alerts for new chapters of ${TITLE}` });
    expect(bell.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(bell);
    await waitFor(() => expect(buildConfig().stories[0]!.alerts).toBe(false));
    unmount();
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    await waitFor(() => expect(fake.state.stories!['41752']!.fresh).toBe(0), { timeout: 5000 });
  });

  it('a tapped notification opens its page; anything that is not an app page is ignored', async () => {
    fake.route = `#/threads/${STORY}/chapters`;
    await openLaunchRoute();
    expect(location.hash).toBe(`#/threads/${STORY}/chapters`);
    for (const bad of ['javascript:alert(1)', 'https://evil.example/#/x', '#/../../etc', '#/nowhere-page']) {
      location.hash = '#/history';
      fake.route = bad;
      await openLaunchRoute();
      expect(location.hash).toBe('#/history');
    }
    expect(isRoute('#/library/watched')).toBe(true);
    expect(isRoute('#/library')).toBe(true);
    expect(isRoute(`#/threads/${STORY}/latest`)).toBe(true);
  });

  it('reviewer fix: opening a story always tells the phone, even before the results have loaded', async () => {
    addToLibrary({ id: STORY, title: TITLE });
    fake.state = { stories: { '41752': { fresh: 3 } } }; // phone has news the app hasn't fetched yet
    const { storySeen } = await import('./store');
    await storySeen('41752');
    expect(fake.state.stories!['41752']!.fresh).toBe(0);
  });
});
