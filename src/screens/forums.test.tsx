import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { App } from '../app';
import { qqState } from '../testing/setup';
import { _testing } from '../qq/fetcher';
import { handleBack } from '../backButton';
import { getFavourites } from '../favourites';

const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

beforeEach(() => {
  location.hash = '';
});
afterEach(cleanup);

describe('Forums page (step 1.3)', () => {
  it('shows QQ sections grouped like on QQ, with counts and latest activity', async () => {
    render(<App />);
    await screen.findByText('Creative Writing');
    expect(screen.getByRole('heading', { level: 2, name: 'Writing' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'Off-Topic' })).toBeTruthy();
    expect(screen.getByText('3K threads')).toBeTruthy();
    expect(screen.getByText('282.1K messages')).toBeTruthy();
    expect(screen.getByText('Reaching for home (Exalted SI/Halo)')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Story Archive' })).toBeTruthy(); // sub-forum
    expect(qqState.calls).toEqual(['https://forum.questionablequesting.com/']);
  });

  it('logged out: shows the "Log in to see more sections" line; logged in: the extra sections and no line', async () => {
    const { unmount } = render(<App />);
    await screen.findByText('Log in to see more sections');
    expect(screen.queryByText('Test Members Only')).toBeNull();
    unmount();
    qqState.loggedIn = true;
    _testing({});
    render(<App />);
    await screen.findByText('Test Members Only');
    expect(screen.queryByText('Log in to see more sections')).toBeNull();
  });

  it('opens a forum: sub-forums, threads with stickies on top, and page buttons', async () => {
    render(<App />);
    fireEvent.click(await screen.findByText('Creative Writing'));
    await waitFor(() => expect(heading()).toBe('Creative Writing'));
    expect(location.hash).toBe('#/forums/creative-writing.19');
    await screen.findByText('Fanfic Search Thread');
    const rows = document.querySelectorAll('.thread-row');
    expect(rows.length).toBe(23);
    const firstNonSticky = [...rows].findIndex((r) => !r.classList.contains('sticky'));
    expect([...rows].slice(firstNonSticky).some((r) => r.classList.contains('sticky'))).toBe(false);
    expect(within(rows[0] as HTMLElement).getByText('Sticky')).toBeTruthy();
    expect(screen.getByText('Story Archive')).toBeTruthy();
    expect(screen.getAllByText('Words: 113k').length).toBe(1);
    expect(screen.getAllByText('halo').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Page 1 of 143. Go to page…' }).length).toBe(2);
    fireEvent.click(screen.getAllByRole('link', { name: 'Next page' })[0]!);
    await waitFor(() => expect(location.hash).toBe('#/forums/creative-writing.19/page-2'));
  });

  it('stories open on their overview, chat threads on their newest page', async () => {
    location.hash = '#/forums/creative-writing.19';
    render(<App />);
    const story = await screen.findByText('Reaching for home (Exalted SI/Halo)');
    expect(story.closest('a')!.getAttribute('href')).toBe('#/threads/reaching-for-home-exalted-si-halo.41752/chapters');
    const chat = screen.getByText('Fanfic Search Thread');
    expect(chat.closest('a')!.getAttribute('href')).toBe('#/threads/fanfic-search-thread.953/page-30');
  });

  it('forum page: where it sits, description, sub-forum facts, and rows with initials, tags, replies and date', async () => {
    location.hash = '#/forums/creative-writing.19';
    render(<App />);
    const title = await screen.findByText('Reaching for home (Exalted SI/Halo)');
    expect(screen.getByRole('link', { name: '‹ Writing' }).getAttribute('href')).toBe('#/forums');
    expect(screen.getByText('Stories, ideas, rec threads and discussions.')).toBeTruthy();
    const sub = document.querySelector('.subforum-row')!;
    expect(sub.textContent).toContain('Threads: 38Messages: 5.3K');
    expect(sub.querySelector('.badge.new'), 'guests: QQ calls everything unread').toBeNull();
    const row = title.closest('li')!;
    expect(row.querySelector('.initials')!.textContent).toBe('YZ');
    expect(row.querySelector('img'), 'no profile pictures').toBeNull();
    expect(row.textContent).toMatch(/YzarcWords: 113k.*Replies: \d+/);
    expect((screen.getByRole('button', { name: 'Mark page read' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(within(row).getByRole('link', { name: 'Stories tagged halo' }));
    await waitFor(() => expect(location.hash).toBe('#/forums/creative-writing.19/tagged?tag=halo'));
  });

  it('Hide tags hides them in every list and is remembered; Show tags brings them back', async () => {
    location.hash = '#/forums/creative-writing.19';
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Hide tags' }));
    await waitFor(() => expect(document.querySelector('.thread-tags')).toBeNull());
    expect(JSON.parse(localStorage.getItem('qq.settings')!).hideTags).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Show tags' }));
    await waitFor(() => expect(document.querySelector('.thread-tags')).toBeTruthy());
  });

  it('logged in: unread threads are marked; Mark page read clears them in the app, asking QQ nothing', async () => {
    qqState.loggedIn = true;
    const { fixture, asMember } = await import('../testing/fixtures');
    const body = asMember(fixture('forum-creative-writing.html')).replace('js-threadListItem-41752', 'js-threadListItem-41752 is-unread');
    let calls = 0;
    _testing({ transport: async (url) => { calls++; return { status: 200, url, body }; } });
    location.hash = '#/forums/creative-writing.19';
    render(<App />);
    const row = (await screen.findByText('Reaching for home (Exalted SI/Halo)')).closest('li')!;
    expect(row.classList.contains('unread')).toBe(true);
    expect(within(row).getByRole('img', { name: 'New' })).toBeTruthy();
    expect(document.querySelector('.subforum-row .badge.new')).toBeTruthy();
    const before = calls;
    fireEvent.click(screen.getByRole('button', { name: 'Mark page read' }));
    await waitFor(() => expect(document.querySelector('.new-dot')).toBeNull());
    expect(calls).toBe(before);
  });

  it('filters chosen while a tag is on apply with it, and leave the remembered ones alone', async () => {
    localStorage.setItem('qq-forum-filters', '{"creative-writing.19":"starter=WriterOne"}');
    location.hash = '#/forums/creative-writing.19/tagged?tag=halo&p=3';
    render(<App />);
    fireEvent.click(await screen.findByText('⚙ Filters'));
    fireEvent.change(await screen.findByLabelText('Prefix'), { target: { value: '1' } });
    fireEvent.click(screen.getByText('Apply'));
    await waitFor(() => expect(qqState.calls.at(-1)).toMatch(/\/creative-writing\.19\/\?tags%5B0%5D=halo&prefix_id=1$/));
    await screen.findByText('Prefix: Quest ✕');
    expect(screen.getByRole('button', { name: 'Remove tag halo' })).toBeTruthy();
    expect(localStorage.getItem('qq-forum-filters')).toBe('{"creative-writing.19":"starter=WriterOne"}');
  });

  it('page buttons: "Go to page" stays within 1…N, first page has no Previous', async () => {
    location.hash = '#/forums/creative-writing.19';
    render(<App />);
    const label = (await screen.findAllByRole('button', { name: /Go to page/ }))[0]!;
    expect(screen.getAllByRole('link', { name: 'Previous page' })[0]!.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(label);
    const input = screen.getByRole('spinbutton');
    fireEvent.input(input, { target: { value: '999' } });
    fireEvent.submit(input.closest('form')!);
    await waitFor(() => expect(location.hash).toBe('#/forums/creative-writing.19/page-143'));
  });

  it('star a forum: it appears in the side bar, and tapping it there opens the forum', async () => {
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add Creative Writing to favourites' }));
    expect(getFavourites()).toEqual([{ id: 'creative-writing.19', title: 'Creative Writing' }]);
    expect(await screen.findByRole('button', { name: 'Remove Creative Writing from favourites' })).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Open side menu' })[0]!);
    const side = screen.getByRole('complementary', { name: 'Side menu' });
    expect(document.querySelector('.sidebar-layer.open')).toBeTruthy();
    fireEvent.click(within(side).getByText('Creative Writing'));
    expect(document.querySelector('.sidebar-layer.open')).toBeNull();
    await waitFor(() => expect(heading()).toBe('Creative Writing'));
  });

  it('side bar: empty favourites hint, Log in item, and the Back button closes it first', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Open side menu' }));
    const side = screen.getByRole('complementary', { name: 'Side menu' });
    expect(within(side).getByText(/Tap ☆ next to a forum/)).toBeTruthy();
    expect(within(side).getByText('Log in')).toBeTruthy();
    let wentBack = false;
    handleBack(true, { back: () => (wentBack = true), minimize: () => undefined });
    await waitFor(() => expect(document.querySelector('.sidebar-layer.open')).toBeNull());
    expect(wentBack).toBe(false);
    handleBack(true, { back: () => (wentBack = true), minimize: () => undefined });
    expect(wentBack).toBe(true);
  });

  it('offline: plain message with Try again, which loads the page once back online', async () => {
    let online = false;
    const real = qqState;
    _testing({
      transport: async (u) => {
        if (!online) throw new Error('offline');
        real.calls.push(u);
        return { status: 200, url: u, body: (await import('../testing/fixtures')).fixture('index-guest.html') };
      },
    });
    render(<App />);
    await screen.findByText('No connection');
    expect(heading()).toBe('Forums');
    online = true;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('Creative Writing');
  });

  it('a forum with no threads says so', async () => {
    _testing({
      transport: async (u) => ({ status: 200, url: u, body: '<html id="XF" data-template="forum_view" data-logged-in="false"><body><h1 class="p-title-value">Quiet Forum</h1></body></html>' }),
    });
    location.hash = '#/forums/quiet.5';
    render(<App />);
    await screen.findByText('No threads here.');
    expect(heading()).toBe('Quiet Forum');
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull();
  });
});
