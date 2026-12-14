// Watched threads (step 3.2). Built on a made-up page (QQ's real forum page in
// the watched-list layout); the real page needs a login and is unconfirmed.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from '../app';
import { qqState } from '../testing/setup';
import { madeupDoc } from '../testing/fixtures';
import { parseWatchedPage } from '../qq/parse';
import { parseRoute, tabForRoute, watchedHash, watchedQQPath } from '../routes';
import { setSession } from '../qq/session';

beforeEach(() => {
  location.hash = '#/library/watched';
});
afterEach(cleanup);

describe('Watched threads (step 3.2)', () => {
  it('reads the watched list: every thread row, which ones have new posts, page count', () => {
    const p = parseWatchedPage(madeupDoc('watched-threads.html'));
    expect(p.threads.length).toBeGreaterThan(10);
    expect(p.threads.filter((t) => t.unread)).toHaveLength(3);
    expect(p.threads.every((t) => !t.sticky)).toBe(true); // QQ's order is kept
    expect(p.threads[0]!.id).toMatch(/\.\d+$/);
    expect(p.pages).toBeGreaterThanOrEqual(1);
  });

  it('addresses: Library tab, page numbers, and QQ is asked for all watched threads', () => {
    expect(parseRoute('#/library/watched')).toEqual({ kind: 'watched', page: 1 });
    expect(parseRoute('#/library/watched/page-3')).toEqual({ kind: 'watched', page: 3 });
    expect(tabForRoute(parseRoute(watchedHash(2)))).toBe('library');
    expect(watchedQQPath(1)).toBe('/watched/threads/?unread=0');
    expect(watchedQQPath(2)).toBe('/watched/threads/page-2?unread=0');
  });

  it('logged in: rows with New badges; "Only threads with new posts" narrows the list', async () => {
    qqState.loggedIn = true;
    render(<App />);
    await screen.findByText(/Only threads with new posts \(3\)/);
    expect(qqState.calls.some((u) => u.endsWith('/watched/threads/?unread=0'))).toBe(true);
    const all = document.querySelectorAll('.thread-row').length;
    expect(document.querySelectorAll('.badge.new')).toHaveLength(3);
    fireEvent.click(screen.getByRole('checkbox'));
    await waitFor(() => expect(document.querySelectorAll('.thread-row')).toHaveLength(3));
    expect(all).toBeGreaterThan(3);
    fireEvent.click(screen.getByRole('checkbox'));
    await waitFor(() => expect(document.querySelectorAll('.thread-row')).toHaveLength(all));
  });

  it('logged out (known): explains and offers Log in, without asking QQ', async () => {
    setSession({ known: true, loggedIn: false });
    render(<App />);
    await screen.findByText('Log in to see your watched threads');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy();
    expect(qqState.calls.filter((u) => u.includes('/watched/'))).toEqual([]);
  });

  it('login state not known yet: QQ is asked, says log in, and the screen explains', async () => {
    render(<App />);
    await screen.findByText('Log in to see your watched threads');
    expect(qqState.calls.some((u) => u.includes('/watched/threads'))).toBe(true);
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy();
  });

  it('switch between My stories and Watched threads', async () => {
    location.hash = '#/library';
    render(<App />);
    fireEvent.click(await screen.findByRole('link', { name: 'Watched threads' }));
    await waitFor(() => expect(location.hash).toBe('#/library/watched'));
    await waitFor(() => expect(screen.getByRole('link', { name: 'Watched threads' }).getAttribute('aria-current')).toBe('page'));
    fireEvent.click(screen.getByRole('link', { name: 'My stories' }));
    await waitFor(() => expect(location.hash).toBe('#/library'));
  });
});
