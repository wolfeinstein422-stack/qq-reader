// Core offline checks (quick group). More cases: offline.slow.test.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { App } from '../app';
import { qqState } from '../testing/setup';
import { _testing, fetchRaw, useSavedPages } from '../qq/fetcher';
import { memorySaver, setSaver, type MemorySaver } from './native';
import { resetSavedForTest, savedStory } from './store';
import { saveStory, savedPagesHooks } from './save';

const STORY = 'reaching-for-home-exalted-si-halo.41752';
const QQ = 'https://forum.questionablequesting.com';
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

// These load and check big story pages many times: GitHub's slower computers need more than the usual 5 s.
vi.setConfig({ testTimeout: 30_000 });
configure({ asyncUtilTimeout: 10_000 });

let mem: MemorySaver;
/** Pictures (QQ shows them through its picture proxy) are answered by this pretend picture host. */
const isPicture = (url: string) => !url.startsWith(QQ) || url.includes('/proxy.php?image=');
const picHost = async (url: string) => ({ status: 200, body: `PICTURE ${url}`, type: 'image/png' });

beforeEach(() => {
  resetSavedForTest();
  mem = memorySaver(async (url) => {
    if (isPicture(url)) return picHost(url);
    const r = await fetchRaw(url);
    return { status: r.status, body: r.body, type: 'text/html' };
  });
  setSaver(mem);
  useSavedPages(savedPagesHooks());
  location.hash = '';
});
afterEach(() => {
  cleanup();
  useSavedPages(null);
  setSaver(null);
});

const offline = () => _testing({ transport: async () => { throw new Error('no internet'); } });
const done = (thread = STORY) => waitFor(() => expect(savedStory(thread)?.status).toBe('done'), { timeout: 20_000 });

describe('Save whole story (step 2.5)', () => {
  it('saves every chapter: list pages, reader pages for main chapters, post pages for the rest', async () => {
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: '⬇ Save whole story' }));
    await done();
    const s = savedStory(STORY)!;
    expect(s.title).toBe('Reaching for home (Exalted SI/Halo)');
    expect(s.chapters).toHaveLength(22);
    expect(Object.keys(s.posts)).toHaveLength(22);
    expect(s.problem).toBeUndefined();
    // 21 main chapters = 3 reader pages; 1 side chapter = 1 post page. The chapter list was read by the app.
    expect(mem.calls).toEqual([`${QQ}/threads/${STORY}/reader/`, `${QQ}/threads/${STORY}/reader/page-2`, `${QQ}/threads/${STORY}/reader/page-3`, `${QQ}/posts/13956610/`]);
    expect(qqState.calls.filter((c) => c.includes('/threadmarks'))).toEqual([`${QQ}/threads/${STORY}/threadmarks`, `${QQ}/threads/${STORY}/threadmarks?threadmark_category=2`]);
    expect(s.bytes).toBeGreaterThan(0);
    // The chapter list now says so, and marks each saved chapter.
    await screen.findByText(/⬇ Saved for offline ·/);
    expect(document.querySelectorAll('.chapter-row .chapter-mark.saved')).toHaveLength(21);
  });

  it('offline: saved chapters, Previous / Next and the chapter list open; other pages say they are not saved', async () => {
    await saveStory(STORY, false);
    await done();
    offline();
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    await screen.findByText('Chapter 21 — The Spartan-IVs');
    fireEvent.click(screen.getByText('Chapter 10 — The Augmentations'));
    await waitFor(() => expect(heading()).toBe('Chapter 10 — The Augmentations'));
    fireEvent.click(within(screen.getByRole('navigation', { name: 'Chapters' })).getByRole('link', { name: 'Next ›' }));
    await waitFor(() => expect(heading()).toBe('Chapter 11 — The Candidates'));
    expect(screen.getByText('⬇ Saved for offline reading')).toBeTruthy();
    cleanup();
    location.hash = '#/threads/fanfic-search-thread.953/page-30';
    render(<App />);
    await screen.findByText('No connection');
    expect(screen.getByText(/isn't saved on the phone/)).toBeTruthy();
  });
});
