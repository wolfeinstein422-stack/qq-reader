import { afterEach, beforeEach, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from '../app';
import { memoryChecks, setChecksForTest } from '../checks/native';
import { buildConfig, resetChecksForTest } from '../checks/store';
import { follow, followed, MAX_FOLLOWED, unfollow } from './store';

beforeEach(() => {
  resetChecksForTest();
  location.hash = '';
});
afterEach(() => {
  cleanup();
  setChecksForTest(null);
});

it('follows by member number, up to the limit, and tells the background check', () => {
  follow('writer-two.22', 'WriterTwo');
  follow('new-name.22', 'NewName');
  expect(followed()).toEqual([{ key: '22', id: 'writer-two.22', name: 'WriterTwo' }]);
  expect(buildConfig().authors).toEqual([{ key: '22', name: 'WriterTwo' }]);
  unfollow('anything.22');
  expect(followed()).toEqual([]);
  for (let i = 1; i <= MAX_FOLLOWED; i++) expect(follow(`m.${i}`, `M${i}`)).toBe(true);
  expect(follow('m.999', 'M')).toBe(false);
  localStorage.setItem('qq.follow', '[null,{"id":"x"},{"id":5}]');
  expect(followed()).toEqual([]);
});

it('the list shows who has something new', async () => {
  const c = memoryChecks();
  c.state = { authors: { '22': { fresh: 1, latest: 'A New Tale' } } };
  setChecksForTest(c);
  follow('writer-one.11', 'WriterOne');
  follow('writer-two.22', 'WriterTwo');
  location.hash = '#/authors';
  render(<App />);
  await waitFor(() => expect(screen.getByRole('link', { name: /1 new\s*WriterTwo/ }).textContent).toContain('A New Tale'));
  expect(screen.getByRole('link', { name: /WriterOne/ }).textContent).toContain('Nothing new');
  fireEvent.click(screen.getByRole('button', { name: 'Stop following WriterOne' }));
  expect(followed()).toHaveLength(1);
});
