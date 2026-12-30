// Reading history (step 3.4): quick checks.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { App } from '../app';
import { saveSpot } from '../reading/store';
import { clearHistory, historyList, MAX_HISTORY, recordVisit, removeVisit } from './store';

const STORY = 'reaching-for-home-exalted-si-halo.41752';
const TITLE = 'Reaching for home (Exalted SI/Halo)';
const CHAT = 'fanfic-search-thread.953';

beforeEach(() => {
  location.hash = '';
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('History storage (step 3.4)', () => {
  it('newest first, one entry per story (even if renamed); a story stays a story', () => {
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => (now += 1000));
    recordVisit({ id: STORY, title: TITLE, story: true });
    recordVisit({ id: CHAT, title: 'Fanfic search', story: false, page: 30 });
    recordVisit({ id: 'renamed.41752', title: '', story: false, page: 2 });
    const list = historyList();
    expect(list.map((v) => v.key)).toEqual(['41752', '953']);
    expect(list[0]).toMatchObject({ title: TITLE, story: true, page: 2 });
    expect(list[1]).toMatchObject({ page: 30, story: false });
    removeVisit(CHAT);
    expect(historyList()).toHaveLength(1);
    clearHistory();
    expect(historyList()).toEqual([]);
  });

  it('extremes: broken storage is ignored; the list stops at 300', () => {
    localStorage.setItem('qq.history', 'nope');
    expect(historyList()).toEqual([]);
    localStorage.setItem('qq.history', JSON.stringify([{ id: 'a.1', page: -3, title: 5 }, {}, 'x']));
    expect(historyList()).toEqual([expect.objectContaining({ id: 'a.1', page: 1, title: '' })]);
    recordVisit({ id: '', title: 'x', story: false });
    expect(historyList()).toHaveLength(1);
    for (let i = 0; i < MAX_HISTORY + 10; i++) recordVisit({ id: `t.${i + 10}`, title: `T${i}`, story: false });
    expect(historyList()).toHaveLength(MAX_HISTORY);
    expect(historyList()[0]!.title).toBe(`T${MAX_HISTORY + 9}`);
  });
});

describe('History screen (step 3.4)', () => {
  it('opening a thread page and a story records them', async () => {
    location.hash = `#/threads/${CHAT}/page-30`;
    const { unmount } = render(<App />);
    await waitFor(() => expect(historyList()[0]).toMatchObject({ id: CHAT, page: 30, story: false }));
    unmount();
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    await waitFor(() => expect(historyList()[0]).toMatchObject({ key: '41752', title: TITLE, story: true }), { timeout: 5000 }); // the second page waits for the 1-a-second QQ limit
  });

  it('lists stories with their reading spot and threads with their page; ✕ removes; Clear asks first', async () => {
    recordVisit({ id: CHAT, title: 'Fanfic search', story: false, page: 30 });
    recordVisit({ id: STORY, title: TITLE, story: true });
    saveSpot({ thread: STORY, post: '13937063', group: 1, r: 1, story: TITLE, chapter: 'Chapter 3', offset: 0, para: 0, snippet: '', pct: 20 });
    location.hash = '#/history';
    render(<App />);
    const story = (await screen.findByText(TITLE)).closest('li')!;
    expect(story.textContent).toContain('Continue · Chapter 3');
    expect(story.querySelector('a')!.getAttribute('href')).toContain('/read/13937063');
    const chat = screen.getByText('Fanfic search').closest('li')!;
    expect(chat.textContent).toContain('Page 30');
    expect(chat.querySelector('a')!.getAttribute('href')).toBe(`#/threads/${CHAT}/page-30`);
    const titles = [...document.querySelectorAll('.history-row .row-title')].map((e) => e.textContent);
    expect(titles).toEqual([TITLE, 'Fanfic search']);
    fireEvent.click(within(chat).getByRole('button', { name: 'Remove Fanfic search from History' }));
    await waitFor(() => expect(screen.queryByText('Fanfic search')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(historyList()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Clear history' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Clear' }));
    await screen.findByText('Your reading history');
  });
});
