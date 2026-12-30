import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { App } from '../app';
import { qqState } from '../testing/setup';
import { _testing } from '../qq/fetcher';

const STORY = 'reaching-for-home-exalted-si-halo.41752';
const QQ = 'https://forum.questionablequesting.com';
const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const chapterNav = () => screen.getByRole('navigation', { name: 'Chapters' });

beforeEach(() => {
  location.hash = '';
});
afterEach(cleanup);

describe('Chapter list (step 2.1)', () => {
  it('story thread has a Chapters button that opens the chapter list', async () => {
    location.hash = `#/threads/${STORY}/page-1`;
    render(<App />);
    fireEvent.click(await screen.findByRole('link', { name: 'Chapters' }));
    await waitFor(() => expect(location.hash).toBe(`#/threads/${STORY}/chapters`));
  });

  it('chat threads have no Chapters button', async () => {
    location.hash = '#/threads/fanfic-search-thread.953/page-30';
    render(<App />);
    await screen.findByText('#871');
    expect(screen.queryByRole('link', { name: 'Chapters' })).toBeNull();
  });

  it('shows story info, chapter groups and every chapter with words, date and New', async () => {
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    await screen.findByText('Chapter 21 — The Spartan-IVs');
    expect(heading()).toBe('Reaching for home (Exalted SI/Halo)');
    expect(screen.getByRole('button', { name: /^Yzarc/ })).toBeTruthy();
    expect(screen.getByText('Threadmarks', { selector: 'dt' }).nextElementSibling!.textContent).toBe('21');
    expect(screen.getByText('Watchers').nextElementSibling!.textContent).toBe('29');
    const rows = document.querySelectorAll('.chapter-row');
    expect(rows).toHaveLength(21);
    expect(rows[0]!.textContent).toContain('3.8k words');
    expect(rows[0]!.textContent).toContain('Nov 10, 2026');
    expect(within(rows[20] as HTMLElement).getByText('New')).toBeTruthy();
    expect(within(rows[0] as HTMLElement).queryByText('New')).toBeNull();
    expect(document.querySelector('script')).toBeNull();
    // Two requests: the story's first page (facts, tags, description), then its whole chapter list.
    expect(qqState.calls).toEqual([`${QQ}/threads/${STORY}/`, `${QQ}/threads/${STORY}/threadmarks`]);

    const groups = screen.getByRole('navigation', { name: 'Chapter groups' });
    expect(within(groups).getByRole('link', { name: 'Threadmarks (21)' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(within(groups).getByRole('link', { name: 'Sidestory (1)' }));
    await waitFor(() => expect(location.hash).toBe(`#/threads/${STORY}/chapters?g=2`));
  });

  it('side stories group: its own chapters', async () => {
    location.hash = `#/threads/${STORY}/chapters?g=2`;
    render(<App />);
    await screen.findByText('Omake — Shore Leave');
    expect(document.querySelectorAll('.chapter-row')).toHaveLength(1);
    expect(qqState.calls).toEqual([`${QQ}/threads/${STORY}/`, `${QQ}/threads/${STORY}/threadmarks?threadmark_category=2`]);
  });

  it('a story with no chapters says so', async () => {
    _testing({ transport: async (u) => ({ status: 200, url: u, body: '<html id="XF" data-template="threadmarks"><body><h1 class="p-title-value">Threadmarks for: Empty</h1></body></html>' }) });
    location.hash = '#/threads/empty.5/chapters';
    render(<App />);
    await screen.findByText('No chapters here.');
    expect(heading()).toBe('Empty');
  });

  it('no connection: says so with Try again', async () => {
    _testing({ transport: async () => { throw new Error('offline'); } });
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    await screen.findByText('No connection');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});

describe('Reader (step 2.1)', () => {
  it('tapping a chapter opens just that chapter, from the reader page', async () => {
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    fireEvent.click(await screen.findByText('Chapter 2 — The Unmasking'));
    await waitFor(() => expect(heading()).toBe('Chapter 2 — The Unmasking'));
    expect(location.hash).toBe(`#/threads/${STORY}/read/13937063?r=1`);
    expect(document.querySelectorAll('article.chapter')).toHaveLength(1);
    expect(document.querySelector('.chapter .content')!.textContent!.length).toBeGreaterThan(1000);
    expect(qqState.calls.at(-1)).toBe(`${QQ}/threads/${STORY}/reader/`);
  });

  it('Next and Previous move one chapter, crossing reader pages; few requests', async () => {
    location.hash = `#/threads/${STORY}/read/13985926?r=1`; // chapter 10, last on reader page 1
    render(<App />);
    await waitFor(() => expect(heading()).toBe('Chapter 10 — The Augmentations'));
    fireEvent.click(within(chapterNav()).getByRole('link', { name: 'Next ›' }));
    await waitFor(() => expect(heading()).toBe('Chapter 11 — The Candidates'));
    expect(location.hash).toBe(`#/threads/${STORY}/read/13992815?r=2`);
    fireEvent.click(within(chapterNav()).getByRole('link', { name: 'Next ›' }));
    await waitFor(() => expect(heading()).toBe('Chapter 12 — The Armor'));
    fireEvent.click(within(chapterNav()).getByRole('link', { name: '‹ Previous' }));
    await waitFor(() => expect(heading()).toBe('Chapter 11 — The Candidates'));
    // Reader page 1, then page 2 once; going back and forth reuses them.
    expect(qqState.calls).toEqual([`${QQ}/threads/${STORY}/reader/`, `${QQ}/threads/${STORY}/reader/page-2`]);
  });

  it('first chapter: Previous is off; last chapter: Next is off', async () => {
    location.hash = `#/threads/${STORY}/read/13937046?r=1`;
    render(<App />);
    await waitFor(() => expect(heading()).toBe('Chapter 1 — The Welcoming Party'));
    expect(within(chapterNav()).getByRole('link', { name: '‹ Previous' }).getAttribute('aria-disabled')).toBe('true');
    expect(within(chapterNav()).getByRole('link', { name: 'Next ›' }).getAttribute('aria-disabled')).toBe('false');
    cleanup();
    location.hash = `#/threads/${STORY}/read/14049590?r=3`;
    render(<App />);
    await waitFor(() => expect(heading()).toBe('Chapter 21 — The Spartan-IVs'));
    expect(within(chapterNav()).getByRole('link', { name: 'Next ›' }).getAttribute('aria-disabled')).toBe('true');
  });

  it('top button and bottom Chapters both go to the chapter list', async () => {
    location.hash = `#/threads/${STORY}/read/13937046?r=1`;
    render(<App />);
    await waitFor(() => expect(heading()).toBe('Chapter 1 — The Welcoming Party'));
    expect(screen.getByText('Reaching for home (Exalted SI/Halo)')).toBeTruthy(); // story name above
    expect(within(chapterNav()).getByRole('link', { name: 'Chapters' }).getAttribute('href')).toBe(`#/threads/${STORY}/chapters`);
    fireEvent.click(screen.getByRole('link', { name: 'Chapter list' }));
    await waitFor(() => expect(location.hash).toBe(`#/threads/${STORY}/chapters`));
  });

  it('wrong reader page guess: still finds the chapter on its thread page', async () => {
    location.hash = `#/threads/${STORY}/read/13937063?r=3`;
    render(<App />);
    await waitFor(() => expect(heading()).toBe('Chapter 2 — The Unmasking'));
    expect(qqState.calls).toEqual([`${QQ}/threads/${STORY}/reader/page-3`, `${QQ}/posts/13937063/`]);
    // From a thread page, Next uses the thread page too (already saved: no new request).
    fireEvent.click(within(chapterNav()).getByRole('link', { name: 'Next ›' }));
    await waitFor(() => expect(heading()).toBe('Chapter 3 — The Infection'));
    expect(location.hash).toBe(`#/threads/${STORY}/read/13943742?t=1`);
    expect(qqState.calls).toHaveLength(2);
  });

  it('side story (no reader page): loads its post', async () => {
    location.hash = `#/threads/${STORY}/chapters?g=2`;
    render(<App />);
    fireEvent.click(await screen.findByText('Omake — Shore Leave'));
    await waitFor(() => expect(location.hash).toBe(`#/threads/${STORY}/read/13956610?g=2`));
    await waitFor(() => expect(document.querySelector('article.chapter')).toBeTruthy());
    expect(qqState.calls.at(-1)).toBe(`${QQ}/posts/13956610/`);
    expect(within(chapterNav()).getByRole('link', { name: 'Chapters' }).getAttribute('href')).toBe(`#/threads/${STORY}/chapters?g=2`);
  });

  it('chapter missing from QQ: plain message', async () => {
    location.hash = `#/threads/${STORY}/read/1?t=1`;
    render(<App />);
    await screen.findByText("This chapter wasn't found on QQ. It may have been moved or deleted.");
  });
});
