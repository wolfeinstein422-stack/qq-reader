// Log in and log out.
// Log in shows QQ's own login page in a small browser inside the app. The
// password is typed into QQ's page only: the app's code never sees it and
// never saves it. QQ then gives Android a login cookie, which stays in the
// app's private storage on the phone (no backups, never uploaded).
import { Capacitor, CapacitorCookies } from '@capacitor/core';
import {
  DefaultAndroidWebViewOptions,
  DefaultWebViewOptions,
  InAppBrowser,
  ToolbarPosition,
} from '@capacitor/inappbrowser';
import { clearPageCache, getPage, QQ_ORIGIN } from './qq/fetcher';
import { getSession, setSession } from './qq/session';
import { confirm } from './components/ConfirmSheet';

/** After logging in, QQ moves on from its login pages; that's when the login browser closes. */
export function isFinishedLogin(url: string | undefined): boolean {
  if (!url) return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.hostname !== 'forum.questionablequesting.com') return false;
  return !/^\/(login|register|lost-password|misc\/|help\/|account-confirm|two-step|security)/.test(u.pathname);
}

// While the login page is open, extra taps are ignored. A tap more than a few
// seconds later means the page is gone (Android can remove it in the
// background without telling us), so it opens again.
let openRun = 0;
let openedAt = 0;
let busy = false;
let endOpen: (() => void) | null = null;
const notes = new Set<(msg: string, ms?: number) => void>();
/** Short messages for the owner (e.g. "Logged in as …"). */
export function onAuthNote(fn: (msg: string, ms?: number) => void): () => void {
  notes.add(fn);
  return () => void notes.delete(fn);
}
/** Shows a short message at the bottom; `ms` is how long it stays. */
export const showNote = (m: string, ms?: number) => notes.forEach((n) => n(m, ms));
const note = (m: string) => showNote(m);

/** Asks QQ again whether we're logged in (fresh copy of the front page). */
export async function refreshLoginState(): Promise<void> {
  try {
    await getPage('/', { fresh: true });
  } catch {
    /* offline: keep what we knew */
  }
}

export async function logIn(): Promise<void> {
  if (busy && Date.now() - openedAt < 5000) return;
  if (!Capacitor.isNativePlatform()) {
    note('Log in works in the phone app.');
    return;
  }
  if (busy) {
    // The earlier login page vanished: stop waiting for it.
    InAppBrowser.removeAllListeners();
    endOpen?.();
  }
  const run = ++openRun;
  busy = true;
  openedAt = Date.now();
  try {
    const closed = new Promise<void>((resolve) => {
      endOpen = resolve;
      void InAppBrowser.addListener('browserClosed', () => resolve());
      void InAppBrowser.addListener('browserPageNavigationCompleted', (e) => {
        if (isFinishedLogin(e.url)) void InAppBrowser.close().finally(() => resolve());
      });
    });
    await InAppBrowser.openInWebView({
      url: `${QQ_ORIGIN}/login/`,
      options: {
        ...DefaultWebViewOptions,
        showURL: true,
        showToolbar: true,
        toolbarPosition: ToolbarPosition.TOP,
        showNavigationButtons: false,
        closeButtonText: 'Close',
        clearCache: false,
        clearSessionCache: false,
        android: {
          ...DefaultAndroidWebViewOptions,
          // Shares the login cookie with the app (both only ever open QQ).
          isIsolated: false,
          hardwareBack: true,
          allowZoom: false,
        },
      },
    });
    await closed;
    if (run !== openRun) return; // a newer login page took over
    InAppBrowser.removeAllListeners();
    clearPageCache();
    await refreshLoginState();
    const s = getSession();
    note(s.loggedIn ? `Logged in${s.name ? ` as ${s.name}` : ''}.` : 'Not logged in.');
  } catch {
    if (run === openRun) {
      InAppBrowser.removeAllListeners();
      note("Couldn't open QQ's login page. Check the internet connection and try again.");
    }
  } finally {
    if (run === openRun) {
      busy = false;
      endOpen = null;
    }
  }
}

/** Ends the QQ login on this phone: tells QQ, then removes the login cookie. */
export async function logOut(): Promise<void> {
  // QQ's Log out link needs its page token; get a fresh page first if we don't have it.
  if (!getSession().csrf) await refreshLoginState();
  const { csrf } = getSession();
  if (csrf) {
    try {
      await getPage(`/logout/?t=${encodeURIComponent(csrf)}`, { fresh: true });
    } catch {
      /* offline or already logged out: still remove it here */
    }
  }
  try {
    await CapacitorCookies.clearAllCookies();
  } catch {
    /* not on the phone */
  }
  clearPageCache();
  setSession({ known: true, loggedIn: false });
  note('Logged out.');
  await refreshLoginState();
}

export function askLogOut(): void {
  confirm({
    title: 'Log out?',
    text: 'Are you sure? You will need your QQ password to log in again. NSFW sections will be hidden.',
    yes: 'Log out',
    onYes: () => void logOut(),
  });
}
