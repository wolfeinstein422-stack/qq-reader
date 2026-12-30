import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { App } from '../app';
import { qqState } from '../testing/setup';
import { _testing } from '../qq/fetcher';

const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

beforeEach(() => {
  location.hash = '';
});
afterEach(cleanup);

describe('Thread page (step 1.4)', () => {
  it('story: posts with initials, author mark, date, number, chapter title and reactions', async () => {
    location.hash = '#/threads/reaching-for-home-exalted-si-halo.41752/page-1';
    render(<App />);
    await waitFor(() => expect(heading()).toBe('Reaching for home (Exalted SI/Halo)'));
    const posts = document.querySelectorAll('article.post');
    expect(posts.length).toBe(27);
    const first = posts[0] as HTMLElement;
    expect(within(first).getByText('Author')).toBeTruthy();
    expect(within(first).getByText('#1')).toBeTruthy();
    expect(within(first).getByText('Nov 10, 2026')).toBeTruthy();
    expect(first.querySelector('.post-mark')!.textContent).toBe('Chapter 1 — The Welcoming Party');
    expect(first.querySelector('.initials')!.textContent).toBe('YZ');
    expect(within(first).getByLabelText('Reactions').textContent).toContain('Like');
    expect(within(first).getByLabelText('Reactions').textContent).toContain('7');
    expect(document.querySelectorAll('.post img.avatar, .message-avatar').length).toBe(0); // no profile pictures
    expect(document.querySelectorAll('details.c-spoiler').length).toBeGreaterThan(0);
    expect(document.querySelector('script')).toBeNull();
    // The forum it's in is shown above the title, and opens it.
    fireEvent.click(screen.getByRole('link', { name: 'Creative Writing' }));
    await waitFor(() => expect(location.hash).toBe('#/forums/creative-writing.19'));
  });

  it('a one-page thread has no page buttons', async () => {
    location.hash = '#/threads/reaching-for-home-exalted-si-halo.41752/page-1';
    render(<App />);
    await screen.findAllByText('#1');
    expect(screen.queryByRole('navigation', { name: 'Pages' })).toBeNull();
  });

  it('chat thread on its last page: Previous works, Next is off, Go to page… asks for a number', async () => {
    location.hash = '#/threads/fanfic-search-thread.953/page-30';
    render(<App />);
    await screen.findByText('#871');
    expect(document.querySelectorAll('.badge.author').length).toBe(0);
    const bottom = screen.getAllByRole('navigation', { name: 'Pages' }).at(-1)!;
    expect(within(bottom).getByText('Page 30 of 30')).toBeTruthy();
    expect(within(bottom).getByRole('link', { name: 'Next page' }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(within(bottom).getByRole('button', { name: /Go to page/ }));
    const input = within(bottom).getByRole('spinbutton');
    fireEvent.input(input, { target: { value: '3' } });
    fireEvent.submit(input.closest('form')!);
    await waitFor(() => expect(location.hash).toBe('#/threads/fanfic-search-thread.953/page-3'));
    await waitFor(() => expect(qqState.calls.at(-1)).toBe('https://forum.questionablequesting.com/threads/fanfic-search-thread.953/page-3'));
  });

  it('links inside posts to other QQ threads open in the app', async () => {
    location.hash = '#/threads/fanfic-search-thread.953/page-30';
    render(<App />);
    await screen.findByText('#871');
    const inApp = [...document.querySelectorAll<HTMLAnchorElement>('.content a')].filter((a) => a.getAttribute('href')!.startsWith('#/'));
    const outside = [...document.querySelectorAll<HTMLAnchorElement>('.content a')].filter((a) => !a.getAttribute('href')!.startsWith('#/'));
    for (const a of outside) expect(a.getAttribute('href')).toMatch(/^https?:\/\//);
    if (inApp.length) {
      const target = inApp[0]!.getAttribute('href')!;
      fireEvent.click(inApp[0]!);
      await waitFor(() => expect(location.hash).toBe(target));
    }
  });

  it('members-only thread when logged out: plain message with Log in', async () => {
    _testing({ transport: async (u) => ({ status: 403, url: u, body: '<html id="XF" data-template="login" data-logged-in="false"></html>' }) });
    location.hash = '#/threads/secret.77';
    render(<App />);
    await screen.findByText('Members only');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy();
  });

  it('thread not found: says so, without Try again', async () => {
    location.hash = '#/threads/gone.12345';
    render(<App />);
    await screen.findByText("Couldn't open this");
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(heading()).toBe('Thread');
  });
});
