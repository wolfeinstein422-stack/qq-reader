import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';

// Pretend phone: the login browser and cookie store are fakes we control.
const browser = vi.hoisted(() => ({
  listeners: {} as Record<string, (e?: { url?: string }) => void>,
  opened: [] as { url: string; options: { android: { isIsolated?: boolean } } }[],
  closed: 0,
  cookiesCleared: 0,
  native: true,
}));
vi.mock('@capacitor/core', async (orig) => {
  const real = await orig<typeof import('@capacitor/core')>();
  return {
    ...real,
    Capacitor: { ...real.Capacitor, isNativePlatform: () => browser.native },
    CapacitorCookies: { clearAllCookies: async () => void browser.cookiesCleared++ },
  };
});
vi.mock('@capacitor/inappbrowser', () => ({
  DefaultWebViewOptions: { android: {} },
  DefaultAndroidWebViewOptions: { isIsolated: true },
  ToolbarPosition: { TOP: 0, BOTTOM: 1 },
  InAppBrowser: {
    addListener: async (name: string, fn: (e?: { url?: string }) => void) => {
      browser.listeners[name] = fn;
      return { remove: async () => undefined };
    },
    removeAllListeners: () => void (browser.listeners = {}),
    openInWebView: async (m: { url: string; options: { android: { isIsolated?: boolean } } }) => void browser.opened.push(m),
    close: async () => {
      browser.closed++;
      browser.listeners.browserClosed?.();
    },
  },
}));

import { App } from './app';
import { isFinishedLogin, logIn, logOut } from './auth';
import { getSession } from './qq/session';
import { qqState } from './testing/setup';
import * as authFile from './auth?raw';

beforeEach(() => {
  location.hash = '';
  browser.listeners = {};
  browser.opened = [];
  browser.closed = 0;
  browser.cookiesCleared = 0;
  browser.native = true;
});
afterEach(cleanup);

/** Owner logs in on QQ's page: QQ then moves on to its front page. */
async function ownerLogsIn() {
  await waitFor(() => expect(browser.listeners.browserPageNavigationCompleted).toBeTruthy());
  browser.listeners.browserPageNavigationCompleted!({ url: 'https://forum.questionablequesting.com/login/' });
  expect(browser.closed).toBe(0); // still on the login page (wrong password, two-step…)
  qqState.loggedIn = true;
  browser.listeners.browserPageNavigationCompleted!({ url: 'https://forum.questionablequesting.com/' });
}

describe('Log in / log out (step 1.5)', () => {
  it('knows when QQ has finished logging in', () => {
    expect(isFinishedLogin('https://forum.questionablequesting.com/')).toBe(true);
    expect(isFinishedLogin('https://forum.questionablequesting.com/forums/x.1/')).toBe(true);
    for (const u of ['https://forum.questionablequesting.com/login/', 'https://forum.questionablequesting.com/login/two-step?x=1', 'https://forum.questionablequesting.com/lost-password/', 'https://forum.questionablequesting.com/register/', 'https://evil.example/', 'not a url', undefined]) {
      expect(isFinishedLogin(u), String(u)).toBe(false);
    }
  });

  it("opens QQ's own login page, closes it once logged in, then NSFW sections appear", async () => {
    render(<App />);
    fireEvent.click(await screen.findByText('Log in to see more sections'));
    await waitFor(() => expect(browser.opened.length).toBe(1));
    expect(browser.opened[0]!.url).toBe('https://forum.questionablequesting.com/login/');
    expect(browser.opened[0]!.options.android.isIsolated).toBe(false);
    await ownerLogsIn();
    expect(browser.closed).toBe(1);
    await screen.findByText('Test Members Only');
    expect(screen.queryByText('Log in to see more sections')).toBeNull();
    await screen.findByText('Logged in as TestReader.');
    expect(getSession()).toMatchObject({ loggedIn: true, name: 'TestReader' });
  });

  it('closing the login page without logging in changes nothing', async () => {
    const done = logIn();
    await waitFor(() => expect(browser.listeners.browserClosed).toBeTruthy());
    browser.listeners.browserClosed!();
    await done;
    expect(getSession().loggedIn).toBe(false);
  });

  it('a second tap while the login page is open does not open another one', async () => {
    const a = logIn();
    const b = logIn();
    await waitFor(() => expect(browser.listeners.browserClosed).toBeTruthy());
    browser.listeners.browserClosed!();
    await Promise.all([a, b]);
    expect(browser.opened.length).toBe(1);
  });

  it('in the browser preview, Log in only explains that it works in the phone app', async () => {
    browser.native = false;
    render(<App />);
    fireEvent.click(await screen.findByText('Log in to see more sections'));
    await screen.findByText('Log in works in the phone app.');
    expect(browser.opened.length).toBe(0);
  });

  it('log out: asks "Are you sure?", Cancel keeps the login, Log out ends it on QQ and on the phone', async () => {
    qqState.loggedIn = true;
    render(<App />);
    await screen.findByText('Test Members Only');
    fireEvent.click(screen.getByRole('button', { name: 'Open side menu' }));
    fireEvent.click(within(screen.getByRole('complementary', { name: 'Side menu' })).getByText('Log out (TestReader)'));
    const box = await screen.findByRole('alertdialog');
    expect(within(box).getByText(/Are you sure\?/)).toBeTruthy();
    fireEvent.click(within(box).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(getSession().loggedIn).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Open side menu' }));
    fireEvent.click(within(screen.getByRole('complementary', { name: 'Side menu' })).getByText('Log out (TestReader)'));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Log out' }));
    await screen.findByText('Log in to see more sections');
    expect(screen.queryByText('Test Members Only')).toBeNull();
    expect(qqState.calls.some((u) => /\/logout\/\?t=/.test(u))).toBe(true);
    expect(browser.cookiesCleared).toBe(1);
    expect(getSession()).toMatchObject({ loggedIn: false });
  });

  it('log out still works offline (removes the login on the phone)', async () => {
    qqState.loggedIn = true;
    render(<App />);
    await screen.findByText('Test Members Only');
    const { _testing } = await import('./qq/fetcher');
    _testing({ transport: async () => { throw new Error('offline'); } });
    await logOut();
    expect(browser.cookiesCleared).toBe(1);
    expect(getSession().loggedIn).toBe(false);
  });

  it('never stores the password or the login anywhere in the app', async () => {
    render(<App />);
    fireEvent.click(await screen.findByText('Log in to see more sections'));
    await ownerLogsIn();
    await screen.findByText('Test Members Only');
    const stored = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + document.cookie;
    expect(stored).not.toMatch(/xf_user|xf_session|password|csrf|TestReader/i);
    const code = (authFile as unknown as { default: string }).default;
    expect(code).not.toMatch(/localStorage|sessionStorage|console\./);
  });
});
