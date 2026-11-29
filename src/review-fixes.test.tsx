// Bugs found by the 29 Nov review of steps 1.3–1.6. Each test failed before its fix.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';

const browser = vi.hoisted(() => ({ listeners: {} as Record<string, (e?: { url?: string }) => void>, opened: 0 }));
vi.mock('@capacitor/core', async (orig) => {
  const real = await orig<typeof import('@capacitor/core')>();
  return { ...real, Capacitor: { ...real.Capacitor, isNativePlatform: () => true }, CapacitorCookies: { clearAllCookies: async () => undefined } };
});
vi.mock('@capacitor/inappbrowser', () => ({
  DefaultWebViewOptions: { android: {} },
  DefaultAndroidWebViewOptions: {},
  ToolbarPosition: { TOP: 0 },
  InAppBrowser: {
    addListener: async (n: string, fn: (e?: { url?: string }) => void) => void (browser.listeners[n] = fn),
    removeAllListeners: () => void (browser.listeners = {}),
    openInWebView: async () => void browser.opened++,
    close: async () => browser.listeners.browserClosed?.(),
  },
}));

import { App } from './app';
import { qqState } from './testing/setup';
import { asMember, fixture } from './testing/fixtures';
import { _testing } from './qq/fetcher';
import { setSession } from './qq/session';
import { saveScroll } from './navigate';
import { logIn, logOut } from './auth';
import { cleanContent, plainText } from './qq/content';

beforeEach(() => {
  location.hash = '';
  browser.listeners = {};
  browser.opened = 0;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function pullDown(main: HTMLElement) {
  fireEvent.touchStart(main, { touches: [{ clientY: 10 }] });
  fireEvent.touchMove(main, { touches: [{ clientY: 400 }] });
  fireEvent.touchEnd(main, { touches: [] });
}

describe('fixes from the review', () => {
  it('pull to refresh keeps the page where it is (no jump back to an old spot)', async () => {
    location.hash = '#/threads/fanfic-search-thread.953/page-30';
    render(<App />);
    await screen.findByText('#871');
    await new Promise((r) => setTimeout(r, 50)); // page finished settling
    const main = document.getElementById('main')!;
    main.scrollTop = 700;
    saveScroll(location.hash); // as if the owner had left and come back
    main.scrollTop = 0;
    const before = qqState.calls.length;
    pullDown(main);
    await waitFor(() => expect(qqState.calls.length).toBe(before + 1));
    await new Promise((r) => setTimeout(r, 50));
    expect(main.scrollTop).toBe(0);
  });

  it('Account offline before QQ was reached: says "no connection", not "Not logged in"', async () => {
    _testing({ transport: async () => { throw new Error('offline'); } });
    location.hash = '#/account';
    render(<App />);
    await screen.findByText('No connection');
    expect(screen.queryByText('Not logged in')).toBeNull();
  });

  it('learning at start that the owner is logged in does not load the page twice', async () => {
    qqState.loggedIn = true;
    const errorPage = asMember(fixture('index-guest.html')).replace('data-template="forum_list"', 'data-template="error"');
    _testing({ transport: async (u) => { qqState.calls.push(u); return { status: 404, url: u, body: errorPage }; } });
    location.hash = '#/threads/gone.5';
    render(<App />);
    await screen.findByText("Couldn't open this");
    await new Promise((r) => setTimeout(r, 50));
    expect(qqState.calls).toEqual(['https://forum.questionablequesting.com/threads/gone.5/']);
  });

  it('Log in works again if the login page vanished without saying it closed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    void logIn(); // Android removed the login page in the background; no "closed" message ever comes
    await vi.waitFor(() => expect(browser.opened).toBe(1));
    void logIn(); // an accidental double tap right away is still ignored
    await new Promise((r) => setTimeout(r, 10));
    expect(browser.opened).toBe(1);
    vi.setSystemTime(Date.now() + 10_000);
    void logIn(); // a tap later on means the login page is gone: open it again
    await vi.waitFor(() => expect(browser.opened).toBe(2));
    browser.listeners.browserClosed?.();
  });

  it('Log out tells QQ even when the page token is not known yet', async () => {
    qqState.loggedIn = true;
    setSession({ known: true, loggedIn: true, name: 'TestReader' }); // no token
    await logOut();
    expect(qqState.calls.some((u) => u.includes('/logout/?t='))).toBe(true);
  });

  it('code blocks keep their spaces and line breaks', () => {
    const d = new DOMParser().parseFromString('<div><pre>line 1\n    indented</pre></div>', 'text/html');
    expect(plainText(cleanContent(d.querySelector('div')!))).toBe('line 1\n    indented');
  });
});
