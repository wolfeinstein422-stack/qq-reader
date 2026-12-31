import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from './app';
import { addHidden, getHidden, isHidden, MAX_HIDDEN, removeHidden } from './hidden';

beforeEach(() => (location.hash = ''));
afterEach(cleanup);

const t = (author: string, ...tags: string[]) => ({ author, tags });

it('matches whole names, whatever the capitals; the tag being looked at never counts', () => {
  const h = { tags: ['Crossover'], authors: ['WriterNine'] };
  expect(isHidden(t('writernine'), h)).toBe(true);
  expect(isHidden(t('WriterNineteen', 'cross'), h)).toBe(false);
  expect(isHidden(t('X', 'crossover'), h)).toBe(true);
  expect(isHidden(t('X', 'crossover'), h, 'crossover')).toBe(false);
  addHidden('tags', ' a ');
  addHidden('tags', 'A');
  addHidden('tags', '  ');
  expect(getHidden().tags).toEqual(['a']);
  for (let i = 0; i < MAX_HIDDEN + 5; i++) addHidden('tags', `t${i}`);
  expect(getHidden().tags).toHaveLength(MAX_HIDDEN);
  removeHidden('tags', 'A');
  expect(getHidden().tags).not.toContain('a');
  localStorage.setItem('qq.hidden', '{oops');
  expect(getHidden()).toEqual({ tags: [], authors: [] });
});

it('Settings adds an author; the forum list leaves them out and can show them again', async () => {
  location.hash = '#/forums/creative-writing.19';
  const first = render(<App />);
  await waitFor(() => expect(document.querySelectorAll('.thread-row').length).toBeGreaterThan(3));
  const all = document.querySelectorAll('.thread-row').length;
  const author = document.querySelector('.thread-row .thread-meta span')!.textContent!;
  const theirs = [...document.querySelectorAll('.thread-row')].filter((r) => r.querySelector('.thread-meta span')!.textContent === author).length;
  first.unmount();

  location.hash = '#/settings';
  const second = render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Add author to hide' }));
  fireEvent.input(screen.getByRole('textbox', { name: 'author to hide' }), { target: { value: author.toUpperCase() } });
  fireEvent.click(screen.getByRole('button', { name: 'Hide' }));
  expect(screen.getByRole('button', { name: `Stop hiding ${author.toUpperCase()}` })).toBeTruthy();
  second.unmount();

  location.hash = '#/forums/creative-writing.19';
  render(<App />);
  await waitFor(() => expect(document.querySelectorAll('.thread-row')).toHaveLength(all - theirs));
  expect(document.querySelector('.hidden-line')!.textContent).toContain(`${theirs} thread`);
  fireEvent.click(screen.getByRole('button', { name: 'Show' }));
  expect(document.querySelectorAll('.thread-row')).toHaveLength(all);
});
