import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from '../app';
import { Content } from '../components/Content';
import { FindBar } from '../components/FindBar';
import { resetSettingsForTest, setSettings } from '../settings';
import { handleBack } from '../backButton';
import { findAll, fold, MAX_MATCHES } from './findInPage';
import type { Content as ContentData } from '../qq/content';

const STORY = 'reaching-for-home-exalted-si-halo.41752';

// A pretend highlight feature (the test browser has none) that records what is lit up.
const lit = new Map<string, Range[]>();
class FakeHighlight {
  ranges: Range[];
  constructor(...r: Range[]) {
    this.ranges = r;
  }
}
beforeEach(() => {
  lit.clear();
  (globalThis as any).Highlight = FakeHighlight;
  (globalThis as any).CSS = {
    highlights: {
      set: (k: string, h: FakeHighlight) => lit.set(k, h.ranges),
      delete: (k: string) => lit.delete(k),
    },
  };
  resetSettingsForTest();
  location.hash = '';
});
afterEach(() => {
  cleanup();
  delete (globalThis as any).Highlight;
  delete (globalThis as any).CSS;
});

const page: ContentData = [
  { t: 'p', c: ['The Dragon slept. A dragonfly passed the DRAGON.'] },
  { t: 'spoiler', title: 'Big reveal', c: [{ t: 'p', c: ['The dragon was a cat.'] }] },
  { t: 'p', c: ['Before ', { t: 'ispoiler', c: ['dragon'] }, ' after.'] },
];
const drawn = () => {
  render(<Content content={page} />);
  return document.querySelector('.content')!;
};

describe('Find in page: matching (step 2.4)', () => {
  it('ignores capitals and finds parts of words', () => {
    const f = findAll(drawn(), 'dragon');
    expect(f.matches.map((m) => m.place)).toEqual(['shown', 'shown', 'shown', 'folded', 'folded']);
    expect(f.hidden).toBe(0);
    expect(findAll(document.querySelector('.content')!, 'DrAgOnFlY').matches).toHaveLength(1);
  });

  it('needs at least 2 letters; empty and spaces find nothing', () => {
    const el = drawn();
    for (const q of ['', ' ', 'd', '  a ']) expect(findAll(el, q).matches).toHaveLength(0);
    expect(findAll(el, 'zzz').matches).toHaveLength(0);
  });

  it('spoilers set to hidden: counted apart, never jumped to', () => {
    setSettings({ spoilers: 'hidden' });
    const f = findAll(drawn(), 'dragon');
    expect(f.matches).toHaveLength(3);
    expect(f.hidden).toBe(2);
  });

  it('spoilers set to open: every match is on show', () => {
    setSettings({ spoilers: 'open' });
    expect(findAll(drawn(), 'dragon').matches.every((m) => m.place === 'shown')).toBe(true);
  });

  it(`stops lighting up after ${MAX_MATCHES} matches and says there are more`, () => {
    render(<Content content={[{ t: 'p', c: ['ab '.repeat(MAX_MATCHES + 50)] }]} />);
    const f = findAll(document.querySelector('.content')!, 'ab');
    expect(f.matches).toHaveLength(MAX_MATCHES);
    expect(f.more).toBe(true);
  });

  it('letters that change length when lower-cased keep their place', () => {
    expect(fold('İstanbul ABC')).toHaveLength('İstanbul ABC'.length);
  });
});

async function openFind() {
  fireEvent.click(await screen.findByRole('button', { name: 'Find in page' }));
  return screen.getByRole('searchbox', { name: 'Find in page' });
}
const count = () => document.querySelector('.findbar-count')!.textContent;

describe('Find in page: the search bar (step 2.4)', () => {
  it('in a chapter: counts matches, ▲ ▼ go round, ✕ clears the highlights', async () => {
    location.hash = `#/threads/${STORY}/read/13937063?r=1`;
    render(<App />);
    const box = await openFind();
    expect(document.activeElement).toBe(box);
    fireEvent.input(box, { target: { value: 'the' } });
    await waitFor(() => expect(count()).toMatch(/^1 of \d+$/));
    const total = Number(count()!.split(' of ')[1]);
    expect(total).toBeGreaterThan(5);
    await waitFor(() => expect(lit.get('qq-find-current')).toHaveLength(1));
    expect(lit.get('qq-find')!.length).toBe(total);
    expect(lit.get('qq-find-current')![0]!.toString().toLowerCase()).toBe('the');

    fireEvent.click(screen.getByRole('button', { name: 'Previous match' }));
    await waitFor(() => expect(count()).toBe(`${total} of ${total}`));
    fireEvent.click(screen.getByRole('button', { name: 'Next match' }));
    await waitFor(() => expect(count()).toBe(`1 of ${total}`));
    fireEvent.keyDown(box, { key: 'Enter' });
    await waitFor(() => expect(count()).toBe(`2 of ${total}`));

    fireEvent.input(box, { target: { value: 'qqqxyz' } });
    await waitFor(() => expect(count()).toBe('No matches'));
    await waitFor(() => expect(lit.size).toBe(0));
    expect((screen.getByRole('button', { name: 'Next match' }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.input(box, { target: { value: 'the' } });
    await waitFor(() => expect(lit.size).toBe(2));
    fireEvent.click(screen.getByRole('button', { name: 'Close search' }));
    expect(screen.queryByRole('search')).toBeNull();
    expect(lit.size).toBe(0);
  });

  it("the phone's Back button closes the search first", async () => {
    location.hash = `#/threads/${STORY}/read/13937063?r=1`;
    render(<App />);
    await openFind();
    let wentBack = false;
    handleBack(true, { back: () => (wentBack = true), minimize: () => undefined });
    await waitFor(() => expect(screen.queryByRole('search')).toBeNull());
    expect(wentBack).toBe(false);
  });

  it('on a thread page: searches the posts', async () => {
    location.hash = '#/threads/fanfic-search-thread.953/page-30';
    render(<App />);
    await screen.findByText('#871');
    const box = await openFind();
    fireEvent.input(box, { target: { value: 'the' } });
    await waitFor(() => expect(count()).toMatch(/^1 of \d+$/));
  });

  it('a new search starts again from the first match', async () => {
    location.hash = `#/threads/${STORY}/read/13937063?r=1`;
    render(<App />);
    const box = await openFind();
    fireEvent.input(box, { target: { value: 'the' } });
    await waitFor(() => expect(count()).toMatch(/^1 of/));
    fireEvent.click(screen.getByRole('button', { name: 'Next match' }));
    await waitFor(() => expect(count()).toMatch(/^2 of/));
    fireEvent.input(box, { target: { value: 'and' } });
    await waitFor(() => expect(count()).toMatch(/^1 of/));
  });
});

describe('Find in page: spoilers (step 2.4)', () => {
  it('jumping to a match in a folded spoiler opens that spoiler; hidden ones are only counted', async () => {
    render(<FindBar root={() => document.querySelector('.content')} version={1} onClose={() => undefined} />);
    render(<Content content={page} />);
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'dragon' } });
    await waitFor(() => expect(count()).toBe('1 of 5'));
    const details = document.querySelector('details')!;
    expect(details.open).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Next match' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next match' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next match' }));
    await waitFor(() => expect(count()).toBe('4 of 5'));
    await waitFor(() => expect(details.open).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Next match' }));
    await waitFor(() => expect(document.querySelector('.ispoiler.shown')).not.toBeNull());
  });

  it('says how many matches are in hidden spoilers', async () => {
    setSettings({ spoilers: 'hidden' });
    render(<FindBar root={() => document.querySelector('.content')} version={1} onClose={() => undefined} />);
    render(<Content content={page} />);
    fireEvent.input(screen.getByRole('searchbox'), { target: { value: 'dragon' } });
    await waitFor(() => expect(count()).toBe('1 of 3'));
    expect(screen.getByText('2 more in hidden spoilers')).toBeTruthy();
  });
});
