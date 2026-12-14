// Read marks and "new replies" badges (step 3.3).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from '../app';
import { qqState } from '../testing/setup';
import { fixtureDoc } from '../testing/fixtures';
import { parseForumPage, type ThreadItem } from '../qq/parse';
import { exactCount, markAllSeen, markSeen, MAX_SEEN, newBadge, seenOf } from './seen';

const item = (over: Partial<ThreadItem>): ThreadItem => ({
  id: 'some-thread.500', title: 'T', labels: [], author: 'A', isStory: false, replies: '10', views: '1', lastBy: '', tags: [], sticky: false,
  lastPage: 1, unread: false, lastUpdate: { time: 2_000, label: '' }, ...over,
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
beforeEach(() => {
  location.hash = '';
});

describe('Read marks (step 3.3)', () => {
  it('badge: nothing seen → QQ\'s unread mark; seen → new replies since then, with a count when exact', () => {
    expect(newBadge(item({}))).toBeNull();
    expect(newBadge(item({ unread: true }))).toBe('New');
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000); // seen at 1000 s
    markSeen('some-thread.500', 7);
    expect(newBadge(item({ unread: true }))).toBe('3 new'); // updated at 2000 s, 10 replies now
    expect(newBadge(item({ replies: '1.2K' }))).toBe('New'); // count not exact
    expect(newBadge(item({ lastUpdate: { time: 900, label: '' }, unread: true }))).toBeNull(); // our mark is newer than QQ's
    markSeen('renamed-title.500'); // same thread number; keeps the count
    expect(seenOf('some-thread.500')).toEqual({ time: 1000, replies: 7 });
  });

  it('extremes: odd counts, broken storage, many threads, Mark all', () => {
    expect([exactCount('1,204'), exactCount('896'), exactCount('1.2K'), exactCount('')]).toEqual([1204, 896, undefined, undefined]);
    localStorage.setItem('qq.seen', '{"5":{"time":"x"},"abc":{"time":1},"6":{"time":3,"replies":-1}}');
    expect(seenOf('t.5')).toBeUndefined();
    markSeen('nonumber');
    expect(localStorage.getItem('qq.seen')).not.toContain('nonumber');
    const many = Array.from({ length: MAX_SEEN + 50 }, (_, i) => item({ id: `t.${i + 1}`, replies: 'x' }));
    markAllSeen(many);
    expect(Object.keys(JSON.parse(localStorage.getItem('qq.seen')!)).length).toBe(MAX_SEEN);
    expect(newBadge(item({ id: 't.1', unread: true, lastUpdate: { time: 1, label: '' } }))).toBeNull();
  });

  it('forum list: tapping a thread marks it seen; more replies later show "N new"', async () => {
    const t = parseForumPage(fixtureDoc('forum-creative-writing.html')).threads.find((x) => !x.sticky && exactCount(x.replies))!;
    vi.spyOn(Date, 'now').mockReturnValue(((t.lastUpdate?.time ?? 0) - 10) * 1000); // looked just before its last reply
    localStorage.setItem('qq.seen', JSON.stringify({ [t.id.split('.').pop()!]: { time: (t.lastUpdate!.time - 10), replies: exactCount(t.replies)! - 2 } }));
    location.hash = '#/forums/creative-writing.19';
    render(<App />);
    const row = (await screen.findByText(t.title)).closest('li')!;
    expect(row.querySelector('.badge.new')?.textContent).toBe('2 new');
    vi.restoreAllMocks();
    fireEvent.click(row.querySelector('a.row-main')!);
    expect(seenOf(t.id)?.replies).toBe(exactCount(t.replies));
  });

  it('watched threads: opening a New thread or "Mark this page read" clears the badges', async () => {
    qqState.loggedIn = true;
    location.hash = '#/library/watched';
    render(<App />);
    await screen.findByText(/Only threads with new posts \(3\)/);
    fireEvent.click(document.querySelector('.badge.new')!.closest('a')!);
    await waitFor(() => expect(location.hash).not.toBe('#/library/watched'));
    location.hash = '#/library/watched';
    await screen.findByText(/Only threads with new posts \(2\)/);
    fireEvent.click(screen.getByRole('button', { name: 'Mark this page read' }));
    await waitFor(() => expect(document.querySelectorAll('.badge.new')).toHaveLength(0));
    expect(screen.queryByRole('button', { name: 'Mark this page read' })).toBeNull();
  });

  it('reaching the newest page of a thread marks it seen', async () => {
    location.hash = '#/threads/fanfic-search-thread.953/page-30';
    render(<App />);
    await waitFor(() => expect(seenOf('fanfic-search-thread.953')).toBeTruthy());
  });
});
