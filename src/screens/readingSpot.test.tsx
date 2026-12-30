import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { App } from '../app';
import { addBookmark, getBookmarks, getReading, markDone, saveSpot, type Place } from '../reading/store';
import { STAYED_MS } from '../reading/useReadingSpot';

const STORY = 'reaching-for-home-exalted-si-halo.41752';
const CH2 = '13937063';
const CH20 = '14043619';
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

const at = (over: Partial<Place> = {}): Place => ({
  thread: STORY, post: CH20, group: 1, r: 2, story: 'Reaching for home (Exalted SI/Halo)', chapter: 'Chapter 20 — The Mission',
  offset: 5000, para: 4990, snippet: 'Some words', ...over,
});

beforeEach(() => {
  location.hash = '';
});
afterEach(cleanup);

describe('Reading spot (step 2.2)', () => {
  it('chapter list: Continue card, ● on the current chapter, ✓ on finished ones', async () => {
    saveSpot({ ...at(), pct: 58 });
    markDone(STORY, CH2);
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    await screen.findByText('Chapter 21 — The Spartan-IVs');
    const card = document.querySelector<HTMLAnchorElement>('.continue-card')!;
    expect(card.textContent).toContain('Chapter 20 — The Mission');
    expect(card.textContent).toContain('about 58%');
    expect(card.getAttribute('href')).toBe(`#/threads/${STORY}/read/${CH20}?r=2&o=5000`);
    const rows = [...document.querySelectorAll('.chapter-row')];
    expect(within(rows[19] as HTMLElement).getByLabelText('Reading now')).toBeTruthy();
    expect(within(rows[1] as HTMLElement).getByLabelText('Read')).toBeTruthy();
    expect(within(rows[0] as HTMLElement).queryByLabelText('Read')).toBeNull();
  });

  it('never read: no Continue card; the thread page says Chapters', async () => {
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    await screen.findByText('Chapter 21 — The Spartan-IVs');
    expect(document.querySelector('.continue-card')).toBeNull();
    expect(document.querySelectorAll('.chapter-mark')).toHaveLength(0);
    cleanup();
    location.hash = `#/threads/${STORY}/page-1`;
    render(<App />);
    expect((await screen.findByRole('link', { name: 'Chapters' })).getAttribute('href')).toBe(`#/threads/${STORY}/chapters`);
  });

  it('thread page: Continue opens the saved spot', async () => {
    saveSpot({ ...at(), pct: 10 });
    location.hash = `#/threads/${STORY}/page-1`;
    render(<App />);
    fireEvent.click(await screen.findByRole('link', { name: 'Continue' }));
    await waitFor(() => expect(location.hash).toBe(`#/threads/${STORY}/read/${CH20}?r=2&o=5000`));
    await waitFor(() => expect(heading()).toBe('Chapter 20 — The Mission'));
  });

  it('a finished chapter: Continue offers the next chapter', async () => {
    saveSpot({ ...at({ post: CH2, chapter: 'Chapter 2 — The Unmasking', r: 1 }), pct: 100 });
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    await screen.findByText('Chapter 21 — The Spartan-IVs');
    const card = document.querySelector('.continue-card')!;
    expect(card.textContent).toContain('Chapter 3 — The Infection');
    expect(card.textContent).toContain('Next chapter');
  });

  it('just opening a chapter (a peek, or a bookmark) keeps the Continue spot; touching the page moves it', async () => {
    saveSpot({ ...at(), pct: 40 });
    location.hash = `#/threads/${STORY}/read/${CH2}?r=1`;
    render(<App />);
    await waitFor(() => expect(heading()).toBe('Chapter 2 — The Unmasking'));
    await new Promise((r) => setTimeout(r, 50));
    expect(getReading(STORY).spot?.post, 'peek: spot unchanged').toBe(CH20);
    expect(getReading(STORY).done.has(CH2), 'peek: not marked read').toBe(false);
    fireEvent.touchStart(document.getElementById('main')!, { touches: [{ clientX: 5, clientY: 5 }] });
    fireEvent(window, new HashChangeEvent('hashchange'));
    await waitFor(() => expect(getReading(STORY).spot?.post).toBe(CH2));
    expect(getReading(STORY).spot).toMatchObject({ chapter: 'Chapter 2 — The Unmasking', story: 'Reaching for home (Exalted SI/Halo)', r: 1 });
  });
});

describe('Reading spot: what counts as reading (step 2.2 review)', () => {
  it('the page moving by itself (a picture loading) does not replace the Continue spot', async () => {
    saveSpot({ ...at(), pct: 40 });
    location.hash = `#/threads/${STORY}/read/${CH2}?r=1`;
    render(<App />);
    await waitFor(() => expect(heading()).toBe('Chapter 2 — The Unmasking'));
    await new Promise((r) => setTimeout(r, 300));
    fireEvent.scroll(document.getElementById('main')!);
    await new Promise((r) => setTimeout(r, 800));
    fireEvent(window, new HashChangeEvent('hashchange'));
    expect(getReading(STORY).spot?.post).toBe(CH20);
  });

  it('staying on a chapter a while without touching (a short chapter read through) counts as reading', async () => {
    saveSpot({ ...at(), pct: 40 });
    location.hash = `#/threads/${STORY}/read/${CH2}?r=1`;
    render(<App />);
    await waitFor(() => expect(heading()).toBe('Chapter 2 — The Unmasking'));
    await new Promise((r) => setTimeout(r, 300));
    const real = Date.now;
    Date.now = () => real() + STAYED_MS + 1000;
    try {
      fireEvent(window, new HashChangeEvent('hashchange'));
    } finally {
      Date.now = real;
    }
    expect(getReading(STORY).spot?.post).toBe(CH2);
  });
});

describe('Bookmarks (step 2.2)', () => {
  it('press and hold a paragraph: bookmark it with a note', async () => {
    location.hash = `#/threads/${STORY}/read/${CH2}?r=1`;
    render(<App />);
    await waitFor(() => expect(heading()).toBe('Chapter 2 — The Unmasking'));
    const para = document.querySelector('.chapter .content')!.firstChild!;
    fireEvent.contextMenu(para.nodeType === 1 ? (para as Element) : para.parentElement!);
    const sheet = await screen.findByRole('dialog');
    expect(sheet.textContent).toContain('This paragraph');
    fireEvent.input(within(sheet).getByRole('textbox'), { target: { value: 'funny bit' } });
    fireEvent.click(within(sheet).getByRole('button', { name: '🔖 Bookmark this paragraph' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const marks = getBookmarks(STORY);
    expect(marks).toHaveLength(1);
    expect(marks[0]).toMatchObject({ post: CH2, note: 'funny bit', chapter: 'Chapter 2 — The Unmasking', offset: 0, r: 1 });
    expect(marks[0]!.snippet.length).toBeGreaterThan(5);
    expect(marks[0]!.snippet, 'only its own paragraph').not.toContain('\n');
    expect(screen.getByText('Bookmarked')).toBeTruthy();

    // Hold it again: it's already bookmarked, so the note can change or the bookmark go.
    fireEvent.contextMenu(para.nodeType === 1 ? (para as Element) : para.parentElement!);
    const again = await screen.findByRole('dialog');
    expect((within(again).getByRole('textbox') as HTMLTextAreaElement).value).toBe('funny bit');
    fireEvent.click(within(again).getByRole('button', { name: 'Remove bookmark' }));
    await waitFor(() => expect(getBookmarks(STORY)).toHaveLength(0));
  });

  it('Copy text and Cancel', async () => {
    let copied = '';
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (t: string) => void (copied = t) }, configurable: true });
    location.hash = `#/threads/${STORY}/read/${CH2}?r=1`;
    render(<App />);
    await waitFor(() => expect(heading()).toBe('Chapter 2 — The Unmasking'));
    const content = document.querySelector('.chapter .content')!;
    fireEvent.contextMenu(content.firstElementChild ?? content);
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Copy text' }));
    await screen.findByText('Copied');
    expect(copied.length).toBeGreaterThan(5);
    expect(content.textContent).toContain(copied.slice(0, 20));
    expect(getBookmarks(STORY)).toHaveLength(0);
    fireEvent.contextMenu(content.firstElementChild ?? content);
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(getBookmarks(STORY)).toHaveLength(0);
  });

  it('bookmark list: count on the chapter list, open, edit note, delete (asks first)', async () => {
    addBookmark(at({ post: CH20, chapter: 'Chapter 20 — The Mission', snippet: 'Later words' }));
    addBookmark(at({ post: CH2, chapter: 'Chapter 2 — The Unmasking', offset: 40, para: 40, snippet: 'Earlier words', r: 1 }), 'first');
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    fireEvent.click(await screen.findByRole('link', { name: 'Bookmarks (2)' }));
    await waitFor(() => expect(location.hash).toBe(`#/threads/${STORY}/bookmarks`));
    await waitFor(() => expect(heading()).toBe('Bookmarks'));
    const rows = () => [...document.querySelectorAll<HTMLElement>('.bookmark-row')];
    expect(rows().map((r) => r.querySelector('.row-title')!.textContent)).toEqual(['Chapter 2 — The Unmasking', 'Chapter 20 — The Mission']);
    expect(rows()[0]!.textContent).toContain('first');
    expect(rows()[0]!.textContent).toContain('Earlier words');

    fireEvent.click(within(rows()[1]!).getByRole('button', { name: 'Edit note' }));
    const sheet = await screen.findByRole('dialog');
    fireEvent.input(within(sheet).getByRole('textbox'), { target: { value: 'big fight' } });
    fireEvent.click(within(sheet).getByRole('button', { name: 'Save note' }));
    await waitFor(() => expect(rows()[1]!.textContent).toContain('big fight'));

    fireEvent.click(within(rows()[1]!).getByRole('button', { name: 'Delete bookmark' }));
    const ask = await screen.findByRole('alertdialog');
    fireEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    expect(rows()).toHaveLength(2);
    fireEvent.click(within(rows()[1]!).getByRole('button', { name: 'Delete bookmark' }));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(rows()).toHaveLength(1));

    fireEvent.click(rows()[0]!.querySelector('a')!);
    await waitFor(() => expect(location.hash).toBe(`#/threads/${STORY}/read/${CH2}?r=1&o=40`));
    await waitFor(() => expect(heading()).toBe('Chapter 2 — The Unmasking'));
  });

  it('no bookmarks: says how to add one; works with no internet', async () => {
    location.hash = `#/threads/${STORY}/bookmarks`;
    render(<App />);
    expect(await screen.findByText('While reading, press and hold a paragraph to bookmark it.')).toBeTruthy();
  });

  it('reader top bar has a Bookmarks button', async () => {
    location.hash = `#/threads/${STORY}/read/${CH2}?r=1`;
    render(<App />);
    await waitFor(() => expect(heading()).toBe('Chapter 2 — The Unmasking'));
    expect(screen.getByRole('link', { name: 'Bookmarks' }).getAttribute('href')).toBe(`#/threads/${STORY}/bookmarks`);
  });
});
