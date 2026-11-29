// The Search QQ screen, with made-up QQ search pages.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from '../app';
import { qqState } from '../testing/setup';
import { fixtureTransport, madeup } from '../testing/fixtures';
import { _testing } from '../qq/fetcher';

beforeEach(() => {
  location.hash = '';
});
afterEach(() => cleanup());

const sent = () => qqState.calls.filter((u) => u.includes('/search/search')).map((u) => new URL(u).searchParams);

describe('Search QQ screen', () => {
  it('opens from the side bar and shows the search box with QQ\'s options', async () => {
    render(<App />);
    await screen.findByText('Creative Writing');
    fireEvent.click(screen.getByLabelText('Open side menu'));
    fireEvent.click(screen.getByText('Search QQ'));
    await screen.findByLabelText('Search words');
    expect(location.hash).toBe('#/search');
    expect((screen.getByLabelText('Kind of search') as HTMLSelectElement).value).toBe('post');
    expect(screen.getByText('⚙ Filters')).toBeTruthy();
  });

  it('searching shows results with title, forum, author and first lines; tapping opens the story', async () => {
    location.hash = '#/search';
    render(<App />);
    const box = await screen.findByLabelText('Search words');
    fireEvent.input(box, { target: { value: 'long road' } });
    fireEvent.submit(box.closest('form')!);
    await screen.findByText('The Long Road Quest');
    expect(screen.getByText('Chapter one. The rain had not stopped for three days when she arrived.')).toBeTruthy();
    expect(screen.getByText('Quests')).toBeTruthy();
    expect(screen.getByText('WriterOne')).toBeTruthy();
    expect(sent()[0]!.get('keywords')).toBe('long road');
    expect(sent()[0]!.get('order')).toBe('relevance'); // best match first
    expect(screen.getAllByLabelText(/Page 1 of 3/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText('The Long Road Quest'));
    expect(location.hash).toBe('#/threads/the-long-road-quest.12345');
  });

  it('filters: panel shows every option, counts what is on, and sends it', async () => {
    location.hash = '#/search';
    render(<App />);
    await screen.findByLabelText('Search words');
    fireEvent.click(screen.getByText('⚙ Filters'));
    for (const l of ['Search titles only', 'Search first post only', 'Posted by', 'Newer than', 'Minimum number of replies', 'Prefixes', 'Search in forums', 'Search sub-forums as well', 'Display results as threads'])
      expect(screen.getByText(l)).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Search titles only'));
    fireEvent.input(screen.getByLabelText('Posted by'), { target: { value: 'WriterOne' } });
    expect(screen.getByText('⚙ Filters (2 on)')).toBeTruthy();
    fireEvent.click(screen.getByText('Reset'));
    expect(screen.getByText('⚙ Filters')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Search first post only'));
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));
    await screen.findByText('The Long Road Quest');
    expect(sent()[0]!.get('c[first_post_only]')).toBe('1');
    expect(sent()[0]!.has('c[title_only]')).toBe(false);
    // Coming back to this search keeps the filter shown as on.
    expect(screen.getByText('⚙ Filters (1 on)')).toBeTruthy();
  });

  it('changing the sort order re-runs the search', async () => {
    location.hash = '#/search';
    render(<App />);
    const box = await screen.findByLabelText('Search words');
    fireEvent.input(box, { target: { value: 'quest' } });
    fireEvent.submit(box.closest('form')!);
    await screen.findByText('The Long Road Quest');
    fireEvent.change(screen.getByLabelText('Order by'), { target: { value: 'date' } });
    await waitFor(() => expect(sent().length).toBe(2));
    expect(sent()[1]!.get('order')).toBe('date');
  });

  it('next page of results', async () => {
    location.hash = '#/search';
    render(<App />);
    const box = await screen.findByLabelText('Search words');
    fireEvent.input(box, { target: { value: 'quest' } });
    fireEvent.submit(box.closest('form')!);
    await screen.findByText('The Long Road Quest');
    fireEvent.click(screen.getAllByLabelText('Next page')[0]!);
    await waitFor(() => expect(qqState.calls.some((u) => u.includes('/search/777/') && u.includes('page=2'))).toBe(true));
  });

  it('no results: says so plainly', async () => {
    const normal = fixtureTransport(qqState);
    _testing({
      transport: async (u) =>
        u.includes('/search/search')
          ? { status: 200, url: u, body: '<html id="XF" data-template="error"><body><div class="blockMessage">No results found.</div></body></html>' }
          : normal(u),
      minGapMs: 0,
    });
    location.hash = '#/search';
    render(<App />);
    const box = await screen.findByLabelText('Search words');
    fireEvent.input(box, { target: { value: 'zzzz' } });
    fireEvent.submit(box.closest('form')!);
    await screen.findByText('No results');
  });

  it('members-only search: offers Log in', async () => {
    _testing({ transport: async (u) => ({ status: 403, url: u, body: madeup('search-form.html').replace('data-template="search_form"', 'data-template="login"') }), minGapMs: 0 });
    location.hash = '#/search';
    render(<App />);
    await screen.findByText('Members only');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy();
  });

  it('QQ asks to wait between searches: shows QQ\'s message, no crash', async () => {
    const normal = fixtureTransport(qqState);
    _testing({
      transport: async (u) =>
        u.includes('/search/search')
          ? { status: 200, url: u, body: '<html id="XF" data-template="error"><body><div class="blockMessage">You must wait at least 10 seconds before performing this action.</div></body></html>' }
          : normal(u),
      minGapMs: 0,
    });
    location.hash = '#/search';
    render(<App />);
    const box = await screen.findByLabelText('Search words');
    fireEvent.submit(box.closest('form')!);
    await screen.findByText(/must wait at least 10 seconds/);
  });

  it('an app address pointing outside QQ search is ignored', async () => {
    location.hash = '#/search?r=' + encodeURIComponent('/logout/?t=1');
    render(<App />);
    await screen.findByLabelText('Search words');
    await new Promise((r) => setTimeout(r, 50));
    expect(qqState.calls.some((u) => u.includes('logout'))).toBe(false);
  });
});
