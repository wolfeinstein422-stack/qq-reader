import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from '../app';
import { _testing } from '../qq/fetcher';
import { setSession } from '../qq/session';
import { getReading, placeHash, saveSpot } from '../reading/store';
import { parseRoute, readHash } from '../routes';
import { fixtureTransport } from '../testing/fixtures';
import { qqState } from '../testing/setup';

const STORY = 'reaching-for-home-exalted-si-halo.41752';
const QQ = 'https://forum.questionablequesting.com';
const [CH1, CH2, CH10, CH20, CH21] = ['13937046', '13937063', '13985926', '14043619', '14049590'];
const flow = (post: string, r: number) => readHash(STORY, post, { r, flow: true });
const titles = () => [...document.querySelectorAll('.flow-title')].map((x) => x.textContent!.split(' —')[0]);
const spot = { thread: STORY, group: 1, r: 1, story: 'S', chapter: 'C', offset: 40, para: 0, snippet: '' };

/** A screen without layout: pretend how far the page still goes below the screen. */
let below = 0;
beforeEach(() => {
  location.hash = '';
  below = 5000;
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(() => 800 + below);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const nearEnd = async (chapters: number) => {
  below = 100;
  fireEvent.scroll(document.getElementById('main')!);
  below = 5000;
  await waitFor(() => expect(titles()).toHaveLength(chapters), { timeout: 4000 });
};

describe('Reader mode', () => {
  it('address round-trips, and saved spots remember the mode', () => {
    expect(parseRoute(flow(CH1!, 1))).toEqual({ kind: 'read', id: STORY, post: CH1, group: 1, r: 1, flow: true });
    saveSpot({ ...spot, post: CH2!, flow: true, pct: 10 });
    expect(placeHash(getReading(STORY).spot!)).toBe(readHash(STORY, CH2!, { r: 1, o: 40, flow: true }));
  });

  it('starts with one chapter; the next follows only near the end, without a new request while QQ\'s page holds it', async () => {
    location.hash = flow(CH1!, 1);
    render(<App />);
    await screen.findByRole('heading', { level: 2, name: /^Chapter 1 / });
    expect(titles()).toEqual(['Chapter 1']);
    fireEvent.scroll(document.getElementById('main')!);
    await new Promise((r) => setTimeout(r, 50));
    expect(titles()).toEqual(['Chapter 1']);
    await nearEnd(2);
    expect(titles()).toEqual(['Chapter 1', 'Chapter 2']);
    expect(qqState.calls).toEqual([`${QQ}/threads/${STORY}/reader/`]);
    expect(screen.queryByText('‹ Previous chapter')).toBeNull();
  });

  it('crosses to QQ\'s next reader page with one request', async () => {
    location.hash = flow(CH10!, 1);
    render(<App />);
    await screen.findByRole('heading', { level: 2, name: /^Chapter 10 / });
    expect(screen.getByRole('link', { name: '‹ Previous chapter' })).toBeTruthy();
    await nearEnd(2);
    expect(titles()).toEqual(['Chapter 10', 'Chapter 11']);
    expect(qqState.calls).toEqual([`${QQ}/threads/${STORY}/reader/`, `${QQ}/threads/${STORY}/reader/page-2`]);
  });

  it('last chapter: says so and stops', async () => {
    location.hash = flow(CH20!, 2);
    render(<App />);
    await screen.findByRole('heading', { level: 2, name: /^Chapter 20 / });
    await nearEnd(2);
    expect(titles()).toEqual(['Chapter 20', 'Chapter 21']);
    await screen.findByText("That's the last chapter for now.");
    const calls = qqState.calls.length;
    await nearEnd(2);
    expect(qqState.calls).toHaveLength(calls);
  });

  it('no connection for the next chapter: what is loaded stays, Try again carries on', async () => {
    const normal = fixtureTransport(qqState);
    let down = true;
    _testing({ minGapMs: 0, transport: async (u) => { if (down && u.endsWith('page-2')) throw new Error('offline'); return normal(u); } });
    location.hash = flow(CH10!, 1);
    render(<App />);
    await screen.findByRole('heading', { level: 2, name: /^Chapter 10 / });
    below = 100;
    fireEvent.scroll(document.getElementById('main')!);
    await screen.findByText('No connection');
    expect(titles()).toEqual(['Chapter 10']);
    down = false;
    below = 5000;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(titles()).toEqual(['Chapter 10', 'Chapter 11']), { timeout: 4000 });
  });

  it('the story page button: first chapter, or the reading spot, or the chapter after a finished one', async () => {
    const href = async () => {
      location.hash = `#/threads/${STORY}/chapters`;
      const v = render(<App />);
      const h = (await screen.findByRole('link', { name: /Reader mode/ }, { timeout: 5000 })).getAttribute('href');
      v.unmount();
      return h;
    };
    expect(await href()).toBe(flow(CH1!, 1));
    saveSpot({ ...spot, post: CH1!, pct: 30 });
    expect(await href()).toBe(readHash(STORY, CH1!, { r: 1, o: 40, flow: true }));
    saveSpot({ ...spot, post: CH1!, pct: 100 });
    expect(await href()).toBe(flow(CH2!, 1));
    saveSpot({ ...spot, post: CH21!, pct: 100 });
    expect(await href()).toBe(flow(CH1!, 1));
  });

  it('logged in or out mid-read: the chapters read so far stay, nothing is asked again', async () => {
    // jsdom reports the address change late: wait for it, or it would arrive after the address has followed along.
    const arrived = new Promise<void>((ok) => {
      const on = (e: HashChangeEvent) => e.newURL.endsWith(flow(CH1!, 1)) && (window.removeEventListener('hashchange', on), ok());
      window.addEventListener('hashchange', on);
    });
    location.hash = flow(CH1!, 1);
    await arrived;
    render(<App />);
    await screen.findByRole('heading', { level: 2, name: /^Chapter 1 / });
    await nearEnd(2);
    const calls = qqState.calls.length;
    act(() => setSession({ known: true, loggedIn: true, name: 'TestReader', userId: '1' }));
    act(() => setSession({ known: true, loggedIn: false }));
    await new Promise((r) => setTimeout(r, 100));
    expect(titles()).toEqual(['Chapter 1', 'Chapter 2']);
    expect(qqState.calls).toHaveLength(calls);
  });

  it('needs login: logging in loads the chapter', async () => {
    const normal = fixtureTransport(qqState);
    let closed = true;
    _testing({ minGapMs: 0, transport: async (u) => (closed ? { status: 403, url: u, body: '<html id="XF" data-template="login"></html>' } : normal(u)) });
    location.hash = flow(CH1!, 1);
    render(<App />);
    await screen.findByText('You need to log in to see this.');
    closed = false;
    act(() => setSession({ known: true, loggedIn: true, name: 'TestReader', userId: '1' }));
    await screen.findByRole('heading', { level: 2, name: /^Chapter 1 / });
  });

  it('the button, when the finished chapter ends this page of a long chapter list: opens there, not at chapter 1', async () => {
    const normal = fixtureTransport(qqState);
    _testing({ minGapMs: 0, transport: async (u) => {
      const r = await normal(u);
      if (!u.endsWith('/threadmarks')) return r;
      const nav = `<nav class="pageNavWrapper"><div class="pageNav"><ul class="pageNav-main"><li class="pageNav-page pageNav-page--current"><a href="/threads/${STORY}/threadmarks">1</a></li><li class="pageNav-page"><a href="/threads/${STORY}/threadmarks?page=2">2</a></li></ul></div></nav>`;
      return { ...r, body: r.body.replace(/(<body[^>]*>)/, `$1${nav}`) };
    } });
    saveSpot({ ...spot, post: CH21!, r: 3, pct: 100 });
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    const h = (await screen.findByRole('link', { name: /Reader mode/ }, { timeout: 5000 })).getAttribute('href');
    expect(h).toBe(readHash(STORY, CH21!, { r: 3, o: 40, flow: true }));
  });

  it('‹ Previous chapter takes this page\'s place, so Back is never a dead press', async () => {
    location.hash = flow(CH2!, 1);
    render(<App />);
    const before = history.length;
    fireEvent.click(await screen.findByRole('link', { name: '‹ Previous chapter' }));
    await screen.findByRole('heading', { level: 2, name: /^Chapter 1 / });
    expect(history.length).toBe(before);
  });
});
