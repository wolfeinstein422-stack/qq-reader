// Forum page: sort menu, Filters panel, chips, remembered per forum.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from '../app';
import { qqState } from '../testing/setup';
import { savedQuery } from '../qq/forumFilters';

beforeEach(() => {
  location.hash = '#/forums/creative-writing.19';
});
afterEach(() => cleanup());

const forumCalls = () => qqState.calls.filter((u) => /\/forums\/creative-writing\.19\/(\?|page|$)/.test(u));
const filterCalls = () => qqState.calls.filter((u) => u.endsWith('/filters'));

async function openPanel() {
  render(<App />);
  await screen.findByText('⚙ Filters');
  fireEvent.click(screen.getByText('⚙ Filters'));
  await screen.findByLabelText('Prefix');
}

describe('forum filters on the forum page', () => {
  it('asks QQ for the Filters menu only when opened', async () => {
    render(<App />);
    await screen.findByText('⚙ Filters');
    await new Promise((r) => setTimeout(r, 50));
    expect(filterCalls().length).toBe(0);
    fireEvent.click(screen.getByText('⚙ Filters'));
    await screen.findByLabelText('Prefix');
    expect(filterCalls().length).toBe(1);
    for (const l of ['Started by', 'Last updated', 'Sort by', 'Sort direction']) expect(screen.getByLabelText(l)).toBeTruthy();
  });

  it('Apply reloads the forum with the choices, shows chips and the sort, and remembers them', async () => {
    await openPanel();
    fireEvent.change(screen.getByLabelText('Prefix'), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'title' } });
    fireEvent.change(screen.getByLabelText('Sort direction'), { target: { value: 'asc' } });
    fireEvent.click(screen.getByText('Apply'));
    await waitFor(() => expect(forumCalls().at(-1)).toContain('?prefix_id=1&order=title&direction=asc'));
    expect(screen.getByText('Prefix: Quest ✕')).toBeTruthy();
    expect(screen.getByText('⚙ Filters (1 on)')).toBeTruthy();
    expect(screen.getByText('⇅ Title ↑')).toBeTruthy();
    expect(savedQuery('creative-writing.19')).toBe('prefix_id=1&order=title&direction=asc');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Creative Writing');
  });

  it('coming back later uses the remembered choices straight away', async () => {
    localStorage.setItem('qq-forum-filters', JSON.stringify({ 'creative-writing.19': 'prefix_id=1' }));
    render(<App />);
    await screen.findByText('Prefix: Quest ✕');
    expect(forumCalls()[0]).toContain('?prefix_id=1');
  });

  it('tapping ✕ on a chip removes that filter', async () => {
    localStorage.setItem('qq-forum-filters', JSON.stringify({ 'creative-writing.19': 'prefix_id=1&starter=WriterOne' }));
    render(<App />);
    fireEvent.click(await screen.findByText('Prefix: Quest ✕'));
    await waitFor(() => expect(savedQuery('creative-writing.19')).toBe('starter=WriterOne'));
    expect(screen.queryByText('Prefix: Quest ✕')).toBeNull();
    expect(screen.getByText('Started by: WriterOne ✕')).toBeTruthy();
  });

  it('Reset clears everything for this forum', async () => {
    localStorage.setItem('qq-forum-filters', JSON.stringify({ 'creative-writing.19': 'prefix_id=1' }));
    await openPanel();
    fireEvent.click(screen.getByText('Reset'));
    await waitFor(() => expect(savedQuery('creative-writing.19')).toBe(''));
    expect(screen.getByText('⚙ Filters')).toBeTruthy();
    await waitFor(() => expect(forumCalls().at(-1)).not.toContain('?'));
  });

  it('applying filters on page 3 goes back to page 1', async () => {
    location.hash = '#/forums/creative-writing.19/page-3';
    await openPanel();
    fireEvent.change(screen.getByLabelText('Prefix'), { target: { value: '2' } });
    fireEvent.click(screen.getByText('Apply'));
    await waitFor(() => expect(location.hash).toBe('#/forums/creative-writing.19'));
  });
});
