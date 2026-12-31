import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { App } from '../app';
import { qqState } from '../testing/setup';
import { fixtureTransport } from '../testing/fixtures';
import { _testing, fetchRaw, getPage, useSavedPages, type RawResponse } from '../qq/fetcher';
import { memorySaver, setSaver, type MemorySaver } from './native';
import { allSaved, resetSavedForTest, savedStory } from './store';
import { inLibrary, libraryEntries } from '../library/store';
import { makeBackup, readBackup, restoreBackup } from '../backup/backup';
import { cancelSaving, deleteAllSaved, deleteSaved, getNewChapters, pauseSaving, resumeOnStart, resumeSaving, saveChapter, saveStory, savedPagesHooks } from './save';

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

describe('Save whole story, more cases (step 2.5)', () => {
  it('saved chapters open from the phone even when online (no request to QQ); pull to refresh asks QQ', async () => {
    await saveStory(STORY, false);
    await done();
    qqState.calls.length = 0;
    location.hash = `#/threads/${STORY}/read/13985926?r=1`;
    render(<App />);
    await waitFor(() => expect(heading()).toBe('Chapter 10 — The Augmentations'));
    expect(qqState.calls).toEqual([]);
    const page = await getPage(`/threads/${STORY}/reader/`, { fresh: true });
    expect(page.saved).toBeUndefined();
    expect(qqState.calls).toEqual([`${QQ}/threads/${STORY}/reader/`]);
  });

  it('chapter lists are read from QQ when online, from the phone only when offline', async () => {
    await saveStory(STORY, false);
    await done();
    qqState.calls.length = 0;
    const online = await getPage(`/threads/${STORY}/threadmarks`, { fresh: true });
    expect(online.saved).toBeUndefined();
    offline();
    const off = await getPage(`/threads/${STORY}/threadmarks`, { fresh: true });
    expect(off.saved).toBe(true);
  });

  it('no connection: the saved chapter list shows after one failed try, not one per page', async () => {
    await saveStory(STORY, false);
    await done();
    let tries = 0;
    _testing({ minGapMs: 0, transport: async () => { tries++; throw new Error('no internet'); } });
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    await screen.findByText('Chapter 21 — The Spartan-IVs');
    expect(tries).toBeLessThanOrEqual(1);
  });

  it('Reader mode at the end of a saved story: Check for new chapters asks QQ for that page again and carries on', async () => {
    const LAST = '14049590';
    // Saved when chapter 20 was the last one.
    const all = fixtureTransport(qqState);
    let grown = false;
    const cut = (html: string) => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      doc.querySelector(`article[data-content="post-${LAST}"]`)?.remove();
      doc.querySelectorAll(`a[href*="post-${LAST}"], a[href*="/posts/${LAST}"]`).forEach((a) => a.closest('.structItem, .message-attribution, li')?.remove());
      return '<!DOCTYPE html>' + doc.documentElement.outerHTML;
    };
    _testing({ minGapMs: 0, transport: async (u) => { const r = await all(u); return grown ? r : { ...r, body: cut(r.body) }; } });
    await saveStory(STORY, false);
    await done();
    grown = true;
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(800); // no layout here: pretend a screen
    qqState.calls.length = 0;
    location.hash = `#/threads/${STORY}/read/14043619?r=2&m=all`;
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Check for new chapters' }));
    await waitFor(() => expect(document.querySelectorAll('.flow-chapter')).toHaveLength(2));
    expect(document.querySelectorAll('.flow-title')[1]!.textContent).toMatch(/^Chapter 21 /);
    expect(qqState.calls).toEqual([2, 3].map((n) => `${QQ}/threads/${STORY}/reader/page-${n}`)); // checks chapter 20's page, then loads chapter 21's
    vi.restoreAllMocks();
  });

  it('with pictures: saves the pictures in the chapters and shows them from the phone', async () => {
    await saveStory(STORY, true);
    await waitFor(() => expect(savedStory(STORY)?.status === 'done' && !savedStory(STORY)?.job).toBe(true), { timeout: 20_000 });
    const s = savedStory(STORY)!;
    const pics = Object.keys(s.pics);
    const picCalls = mem.calls.filter(isPicture);
    expect(pics.length).toBe(2); // the two pictures in the saved story's chapters
    expect(picCalls).toEqual(pics);
    {
      offline();
      location.hash = `#/threads/${STORY}/chapters`;
      render(<App />);
      await screen.findByText(/pictures ✓/);
    }
  });

  it("QQ sends 'log in' instead of a page: that page isn't kept, missing chapters get one more try, and the story says what's missing", async () => {
    const login = '<html id="XF" data-template="login"><body><div class="blockMessage">You must be logged-in to do that.</div></body></html>';
    _testing({
      transport: async (url): Promise<RawResponse> =>
        url.includes('/reader/page-2') || url.includes('/posts/') ? { status: 200, url, body: login } : fixtureTransport(qqState)(url),
    });
    await saveStory(STORY, false);
    await done();
    const s = savedStory(STORY)!;
    // Chapters 11–20 (on reader page 2) and the side story: each tried once more from its own post page.
    expect(mem.calls.filter((c) => c.includes('/posts/'))).toHaveLength(12);
    expect(Object.keys(s.posts)).toHaveLength(11);
    expect(s.problem).toBe("11 chapters couldn't be saved (QQ asked to log in)");
    expect([...mem.files.values()].some((v) => v.includes('data-template="login"'))).toBe(false);
  });

  it('no internet while saving: stops, then carries on from where it was', async () => {
    let fail = false;
    mem.setFetch(async (url) => {
      if (fail) throw new Error('no internet');
      if (url.includes('page-2')) fail = true;
      const r = await fetchRaw(url);
      return { status: r.status, body: r.body };
    });
    await saveStory(STORY, false);
    await waitFor(() => expect(savedStory(STORY)?.status).toBe('stopped'));
    expect(savedStory(STORY)!.problem).toBe('Waiting for internet');
    fail = false;
    mem.calls.length = 0;
    await resumeSaving(savedStory(STORY)!.key);
    await done();
    // Pages already saved weren't fetched again.
    expect(mem.calls).toEqual([`${QQ}/threads/${STORY}/reader/page-3`, `${QQ}/posts/13956610/`]);
    expect(Object.keys(savedStory(STORY)!.posts)).toHaveLength(22);
  });

  it('pause, resume when the app opens again, and cancel (deletes the saved copy)', async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    mem.setFetch(async (url) => {
      if (url.includes('page-2')) await held;
      const r = await fetchRaw(url);
      return { status: r.status, body: r.body };
    });
    await saveStory(STORY, false);
    await waitFor(() => expect(mem.calls).toContain(`${QQ}/threads/${STORY}/reader/page-2`));
    await pauseSaving(savedStory(STORY)!.key);
    release();
    await waitFor(() => expect(savedStory(STORY)?.status).toBe('paused'));
    // App closed and opened while paused: stays paused.
    await resumeOnStart();
    expect(savedStory(STORY)!.status).toBe('paused');
    await resumeSaving(savedStory(STORY)!.key);
    await done();
    expect(mem.files.size).toBeGreaterThan(0);
    await cancelSaving(savedStory(STORY)!.key);
    expect(savedStory(STORY)).toBeUndefined();
    expect(mem.files.size).toBe(0);
  });

  it('cancel while a page is still coming in: that page is cleaned up too', async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    mem.setFetch(async (url) => {
      if (url.includes('page-2')) await held;
      const r = await fetchRaw(url);
      return { status: r.status, body: r.body };
    });
    await saveStory(STORY, false);
    await waitFor(() => expect(mem.calls).toContain(`${QQ}/threads/${STORY}/reader/page-2`));
    await cancelSaving(savedStory(STORY)!.key);
    release();
    await waitFor(() => expect(mem.files.size).toBe(0));
    await new Promise((r) => setTimeout(r, 50));
    expect(mem.files.size).toBe(0);
  });
});

describe('Save one chapter, Get new chapters, Library (step 2.5)', () => {
  it('Save chapter keeps the page on screen (no new request for it) and the chapter list', async () => {
    location.hash = `#/threads/${STORY}/read/13937063?r=1`;
    render(<App />);
    await waitFor(() => expect(heading()).toBe('Chapter 2 — The Unmasking'));
    qqState.calls.length = 0;
    fireEvent.click(screen.getByRole('button', { name: '⬇ Save chapter for offline' }));
    await screen.findByText('⬇ Saved for offline reading');
    expect(qqState.calls.some((c) => c.includes('/reader/'))).toBe(false);
    const s = savedStory(STORY)!;
    // The reader page holds 10 chapters: all of them are now readable offline.
    expect(Object.keys(s.posts)).toHaveLength(10);
    expect(s.whole).toBe(false);
    expect(mem.calls).toEqual([]);
  });

  it('Get new chapters: nothing new for a whole story; for single chapters, the ones after the last saved', async () => {
    await saveStory(STORY, false);
    await done();
    expect(await getNewChapters(savedStory(STORY)!.key)).toBe(0);

    await cancelSaving(savedStory(STORY)!.key);
    location.hash = `#/threads/${STORY}/read/13937063?r=1`;
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: '⬇ Save chapter for offline' }));
    await screen.findByText('⬇ Saved for offline reading');
    const n = await getNewChapters(savedStory(STORY)!.key);
    expect(n).toBe(11); // chapters 11–21 (the side story group has nothing saved yet)
    await done();
    expect(Object.keys(savedStory(STORY)!.posts)).toHaveLength(21);
  });

  it('Library lists saved stories with size; removing asks, and "Delete it too" deletes the saved copy', async () => {
    await saveStory(STORY, false);
    await done();
    expect(inLibrary(STORY)).toBe(true); // saving put it in the Library
    location.hash = '#/library';
    render(<App />);
    const row = (await screen.findByText('Reaching for home (Exalted SI/Halo)')).closest('li')!;
    expect(row.textContent).toContain('22 of 22 ch');
    expect(row.textContent).toMatch(/⬇ Saved · 22 of 22 ch · [\d.]+ (KB|MB)/);
    fireEvent.click(within(row).getByRole('button', { name: /Remove .* from Library/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete it too' }));
    await screen.findByText('Start your Library');
    await waitFor(() => expect(mem.files.size).toBe(0));
    expect(allSaved()).toHaveLength(0);
    expect(libraryEntries()).toEqual([]);
  });

  it('Library: "Keep saved copy" takes the story out but keeps it readable offline', async () => {
    await saveStory(STORY, false);
    await done();
    location.hash = '#/library';
    render(<App />);
    const row = (await screen.findByText('Reaching for home (Exalted SI/Halo)')).closest('li')!;
    fireEvent.click(within(row).getByRole('button', { name: /Remove .* from Library/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Keep saved copy' }));
    await screen.findByText('Start your Library');
    expect(allSaved()).toHaveLength(1);
    expect(mem.files.size).toBeGreaterThan(0);
    // "Delete all saved" is still there for the hidden copy, and then nothing is left of the story.
    fireEvent.click(screen.getByRole('button', { name: 'Delete all saved' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete all' }));
    await waitFor(() => expect(allSaved()).toHaveLength(0));
    expect(libraryEntries()).toEqual([]);
  });

  it('Delete all saved keeps every story in the Library, even ones saved before the Library list existed', async () => {
    await saveStory(STORY, false);
    await done();
    localStorage.removeItem('qq.library'); // as if saved with version 0.6
    location.hash = '#/library';
    render(<App />);
    await screen.findByText('Reaching for home (Exalted SI/Halo)');
    fireEvent.click(screen.getByRole('button', { name: 'Delete all saved' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete all' }));
    await waitFor(() => expect(allSaved()).toHaveLength(0));
    const row = (await screen.findByText('Reaching for home (Exalted SI/Halo)')).closest('li')!;
    expect(row.textContent).not.toContain('Saved');
    expect(inLibrary(STORY)).toBe(true);
  });

  it('a saved story keeps its name in the Library after a restore on a new phone, and after Delete all saved', async () => {
    const name = 'Reaching for home (Exalted SI/Halo)';
    const page = await fetchRaw(`${QQ}/threads/${STORY}/reader/`);
    await saveChapter(STORY, '13937046', { url: `/threads/${STORY}/reader/`, html: page.body }, false);
    expect(libraryEntries()[0].title).toBe(name);
    await deleteSaved('41752');
    localStorage.removeItem('qq.library');
    await saveStory(STORY, false);
    await done();
    expect(libraryEntries()[0].title).toBe(name);

    // Saved by an older version of the app: the Library entry has no name of its own.
    const nameless = () => localStorage.setItem('qq.library', JSON.stringify(libraryEntries().map((e) => ({ ...e, title: '', author: '' }))));
    nameless();
    const backup = readBackup(makeBackup());
    nameless();
    await deleteAllSaved();
    expect(libraryEntries()[0].title).toBe(name);
    localStorage.clear();
    restoreBackup(backup);
    expect(libraryEntries()[0]).toMatchObject({ title: name, author: 'Yzarc' });
  });

  it('while saving, Library shows progress with Pause and Cancel', async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    mem.setFetch(async (url) => {
      if (url.includes('page-2')) await held;
      const r = await fetchRaw(url);
      return { status: r.status, body: r.body };
    });
    await saveStory(STORY, false);
    location.hash = '#/library';
    render(<App />);
    await screen.findByText(/Saving pages… 1 of 4/);
    expect(screen.getByRole('progressbar')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    release();
    await screen.findByRole('button', { name: 'Resume' });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Stop and delete' }));
    // The saved copy is gone; the story stays in the Library.
    await screen.findByText('Not started');
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(allSaved()).toHaveLength(0);
  });
});

describe('Fixes from the review (step 2.5)', () => {
  it('Save chapter while the chapter list cannot be read: not left on "Saving…" for good', async () => {
    location.hash = `#/threads/${STORY}/read/13937063?r=1`;
    render(<App />);
    await waitFor(() => expect(heading()).toBe('Chapter 2 — The Unmasking'));
    offline();
    fireEvent.click(screen.getByRole('button', { name: '⬇ Save chapter for offline' }));
    await screen.findByText('⬇ Saved for offline reading');
    expect(savedStory(STORY)!.status).toBe('done');
  });

  it('app closed while reading the chapter list: on the next start the story is no longer "Saving…"', async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    _testing({ transport: async (url) => { await held; return fixtureTransport(qqState)(url); } });
    void saveStory(STORY, false);
    await waitFor(() => expect(savedStory(STORY)?.status).toBe('saving'));
    await resumeOnStart(); // as if the app was opened again
    expect(savedStory(STORY)!.status).toBe('done');
    expect(savedStory(STORY)!.problem).toMatch(/didn't finish/);
    release();
  });

  it('a problem after a job (reading a saved file fails): stopped with Resume, not stuck', async () => {
    const read = mem.readText;
    mem.readText = async () => { throw new Error('disk'); };
    await saveStory(STORY, false);
    await waitFor(() => expect(savedStory(STORY)?.status).toBe('stopped'));
    mem.readText = read;
    await resumeSaving(savedStory(STORY)!.key);
    await done();
  });

  it('deleted while still reading the chapter list: stays deleted', async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    _testing({ transport: async (url) => { await held; return fixtureTransport(qqState)(url); } });
    const p = saveStory(STORY, false);
    await waitFor(() => expect(savedStory(STORY)).toBeDefined());
    await deleteSaved(savedStory(STORY)!.key);
    release();
    await p;
    expect(savedStory(STORY)).toBeUndefined();
  });

  it('Resume straight after Pause: the earlier run finishing late does not mark it paused again', async () => {
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    mem.setFetch(async (url) => {
      if (url.includes('page-2')) await held;
      const r = await fetchRaw(url);
      return { status: r.status, body: r.body };
    });
    await saveStory(STORY, false);
    await waitFor(() => expect(mem.calls).toContain(`${QQ}/threads/${STORY}/reader/page-2`));
    await pauseSaving(savedStory(STORY)!.key);
    await resumeSaving(savedStory(STORY)!.key); // before the paused run has finished its page
    release();
    await done();
    expect(Object.keys(savedStory(STORY)!.posts)).toHaveLength(22);
  });
});
