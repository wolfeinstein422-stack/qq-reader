// Whole saved story: search inside it, make an e-book, save new chapters by itself.
import { writeFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, configure, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from '../app';
import { fixtureTransport } from '../testing/fixtures';
import { qqState } from '../testing/setup';
import { _testing, fetchRaw, useSavedPages } from '../qq/fetcher';
import { memorySaver, setSaver } from '../offline/native';
import { putStory, resetSavedForTest, savedStory } from '../offline/store';
import { getNewChapters, savedPagesHooks, saveStory } from '../offline/save';
import { autoSaveNew } from '../offline/autoSave';
import { addToLibrary, libraryEntries, setAutoSave } from '../library/store';
import { makeEpub } from './epub';

const STORY = 'reaching-for-home-exalted-si-halo.41752';
vi.setConfig({ testTimeout: 60_000 });
configure({ asyncUtilTimeout: 20_000 });

beforeEach(async () => {
  resetSavedForTest();
  setSaver(memorySaver(async (url) => ({ ...(await fetchRaw(url)), type: 'text/html' })));
  useSavedPages(savedPagesHooks());
  location.hash = '';
  await saveStory(STORY, false);
  await waitFor(() => expect(savedStory(STORY)?.status).toBe('done'), { timeout: 30_000 });
});
afterEach(() => {
  cleanup();
  useSavedPages(null);
  setSaver(null);
});

it('search finds words in saved chapters without asking QQ, and opens the chapter at the line', async () => {
  qqState.calls.length = 0;
  location.hash = `#/threads/${STORY}/search`;
  render(<App />);
  const box = await screen.findByRole('searchbox', { name: 'Find in this story' });
  await screen.findByText('Type at least 2 letters.');
  fireEvent.input(box, { target: { value: 'blood ape' } });
  await screen.findByText(/match(es)? in \d+ chapter/);
  const hit = document.querySelector<HTMLAnchorElement>('.story-search .row a')!;
  expect(hit.querySelector('mark')!.textContent!.toLowerCase()).toBe('blood ape');
  expect(hit.getAttribute('href')).toMatch(/\/read\/\d+\?.*o=\d+/);
  fireEvent.click(hit);
  await waitFor(() => expect(document.querySelector('.chapter-text')!.textContent!.toLowerCase()).toContain('blood ape'));
  expect(qqState.calls).toEqual([]);
});

it('makes an e-book holding every saved chapter', async () => {
  const s = savedStory(STORY)!;
  const book = (await makeEpub(s))!;
  expect(book.name).toBe('Reaching for home (Exalted SI Halo).epub');
  if (process.env.EPUB_OUT) writeFileSync(process.env.EPUB_OUT, book.bytes);
  const names = new TextDecoder('latin1').decode(book.bytes).match(/OEBPS\/c\d+\.xhtml/g)!;
  expect(new Set(names).size).toBe(Object.keys(s.posts).length);
  expect(await makeEpub({ ...s, posts: {} })).toBeNull();
});

it('saves new chapters by itself only for chosen stories, once per find', async () => {
  const s = savedStory(STORY)!;
  const all = Object.keys(s.posts).length;
  const lose = () => {
    const x = savedStory(STORY)!;
    const last = x.chapters.filter((c) => c.group === 1).at(-1)!.post;
    delete x.posts[last];
    putStory(x);
  };
  const news = (newest: number, fresh = 1) => ({ stories: { [s.key]: { fresh, newest } } });
  lose();
  await autoSaveNew(news(100));
  expect(Object.keys(savedStory(STORY)!.posts)).toHaveLength(all - 1); // not chosen
  setAutoSave(STORY, true);
  expect(libraryEntries()[0]!.autoSave).toBe(true);
  await autoSaveNew({ stories: { [s.key]: { checked: 5 } } }); // nothing found yet
  expect(Object.keys(savedStory(STORY)!.posts)).toHaveLength(all - 1);
  await autoSaveNew(news(100));
  await waitFor(() => expect(Object.keys(savedStory(STORY)!.posts)).toHaveLength(all));
  await waitFor(() => expect(savedStory(STORY)!.status).toBe('done'));
  qqState.calls.length = 0;
  await autoSaveNew(news(100)); // the same find again: QQ isn't asked
  expect(qqState.calls).toEqual([]);
});

it('a find is not lost when offline, or when the chapter list was opened first; a story that fails does not stop the others', async () => {
  const s = savedStory(STORY)!;
  const all = Object.keys(s.posts).length;
  const last = s.chapters.filter((c) => c.group === 1).at(-1)!.post;
  delete s.posts[last];
  putStory(s);
  setAutoSave(STORY, true);
  const gone = { ...structuredClone(s), key: '999', id: 'gone.999' };
  putStory(gone);
  addToLibrary({ id: 'gone.999', title: 'Gone' }); // listed first
  setAutoSave('gone.999', true);
  // Opening the chapter list has already set "fresh" back to 0.
  const news = { stories: { [s.key]: { fresh: 0, newest: 100 }, '999': { fresh: 1, newest: 50 } } };
  _testing({ transport: async () => { throw new Error('no connection'); }, minGapMs: 0 });
  await autoSaveNew(news);
  expect(localStorage.getItem('qq.autoSaved')).toBeNull();
  await expect(getNewChapters(s.key)).rejects.toThrow(); // the button must not say "No new chapters" either
  _testing({ transport: fixtureTransport(qqState), minGapMs: 0 });
  await autoSaveNew(news);
  await waitFor(() => expect(Object.keys(savedStory(STORY)!.posts)).toHaveLength(all));
});
