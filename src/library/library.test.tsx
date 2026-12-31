// Library list (step 3.1): quick checks. Cases with saved stories: offline.slow.test.tsx.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { App } from '../app';
import { resetSavedForTest, type SavedStory } from '../offline/store';
import { resetSettingsForTest } from '../settings';
import { saveSpot } from '../reading/store';
import { arrange, libraryItems } from '../screens/Library';
import { addToLibrary, forgetStory, inLibrary, libraryEntries, MAX_LIBRARY, MAX_STORY_NOTE, removeFromLibrary, setShelf, updateLibraryInfo } from './store';

const STORY = 'reaching-for-home-exalted-si-halo.41752';
const TITLE = 'Reaching for home (Exalted SI/Halo)';

beforeEach(() => {
  resetSettingsForTest();
  resetSavedForTest();
  location.hash = '';
});
afterEach(cleanup);

const spot = (thread: string, chapter: string, pct = 40) =>
  saveSpot({ thread, post: '13937063', group: 1, r: 1, story: TITLE, chapter, offset: 120, para: 100, snippet: 'Some words', pct });

describe('Library list storage (step 3.1)', () => {
  it('adds, takes out and forgets; the same story under another title is one entry', () => {
    addToLibrary({ id: STORY, title: TITLE, author: 'Yzarc' });
    expect(inLibrary(STORY)).toBe(true);
    addToLibrary({ id: 'renamed-story.41752' }); // QQ title edited: same number
    expect(libraryEntries()).toHaveLength(1);
    expect(libraryEntries()[0]).toMatchObject({ title: TITLE, author: 'Yzarc' }); // kept, not blanked
    removeFromLibrary(STORY);
    expect(inLibrary(STORY)).toBe(false);
    expect(libraryEntries()).toHaveLength(0);
  });

  it('taken out with its saved copy kept: remembered as out, and added back by Add', () => {
    addToLibrary({ id: STORY, title: TITLE });
    removeFromLibrary(STORY, true);
    expect(inLibrary(STORY)).toBe(false);
    expect(libraryEntries()[0]?.out).toBe(true);
    addToLibrary({ id: STORY });
    expect(inLibrary(STORY)).toBe(true);
    expect(libraryEntries()[0]?.out).toBeUndefined();
    forgetStory(STORY);
    expect(libraryEntries()).toEqual([]);
  });

  it('extremes: broken or odd storage is ignored, and the list stops at the limit', () => {
    localStorage.setItem('qq.library', '{not json');
    expect(libraryEntries()).toEqual([]);
    localStorage.setItem('qq.library', JSON.stringify([null, 5, { id: '' }, { id: 'a.1', title: 7 }, { id: 'b.1' }]));
    expect(libraryEntries().map((e) => e.id)).toEqual(['a.1']); // b.1 is the same story number as a.1
    localStorage.clear();
    for (let i = 0; i < MAX_LIBRARY + 5; i++) addToLibrary({ id: `s.${i}`, title: 'x'.repeat(1000) });
    const all = libraryEntries();
    expect(all).toHaveLength(MAX_LIBRARY);
    expect(all[0]!.title.length).toBe(300);
  });

  it('reviewer fix: a story taken out (saved copy kept) stays taken out when the list is full', () => {
    let now = 1_000;
    const spy = vi.spyOn(Date, 'now').mockImplementation(() => (now += 1));
    addToLibrary({ id: 'kept.1', title: 'Kept copy' });
    removeFromLibrary('kept.1', true); // oldest entry, marked out
    for (let i = 0; i < MAX_LIBRARY + 3; i++) addToLibrary({ id: `s.${i + 10}` });
    spy.mockRestore();
    expect(libraryEntries().find((e) => e.key === '1')?.out).toBe(true);
    expect(libraryEntries().filter((e) => !e.out)).toHaveLength(MAX_LIBRARY - 1);
  });

  it('title and author update only for stories already listed', () => {
    updateLibraryInfo(STORY, TITLE, 'Yzarc');
    expect(libraryEntries()).toEqual([]);
    addToLibrary({ id: STORY });
    updateLibraryInfo(STORY, 'New title', '');
    expect(libraryEntries()[0]).toMatchObject({ title: 'New title', author: '' });
  });

  it('one list: added stories plus older saved stories, taken-out ones hidden, last read first', () => {
    const saved = (id: string, at: number) => ({ key: id.split('.')[1]!, id, title: `Saved ${id}`, author: '', at }) as SavedStory;
    let now = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => (now += 1000));
    addToLibrary({ id: 'a.1', title: 'A' });
    addToLibrary({ id: 'b.2', title: 'B' });
    addToLibrary({ id: 'c.3', title: 'C' });
    removeFromLibrary('c.3', true);
    spot('a.1', 'Chapter 5'); // read just now: goes first
    const items = libraryItems(libraryEntries(), [saved('c.3', 1), saved('d.4', 2), saved('b.2', 3)]);
    expect(items.map((i) => i.title)).toEqual(['A', 'B', 'Saved d.4']);
    expect(items.find((i) => i.id === 'b.2')?.saved).toBeTruthy();
    vi.restoreAllMocks();
  });
});

describe('Library screen and button (step 3.1)', () => {
  it('chapter list: + Add to Library, then ✓ In Library; tapping again takes it out', async () => {
    location.hash = `#/threads/${STORY}/chapters`;
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: '+ Add to Library' }));
    const on = await screen.findByRole('button', { name: '✓ In Library' });
    expect(on.getAttribute('aria-pressed')).toBe('true');
    expect(libraryEntries()[0]).toMatchObject({ title: TITLE, author: 'Yzarc' });
    fireEvent.click(on);
    await screen.findByRole('button', { name: '+ Add to Library' });
    expect(inLibrary(STORY)).toBe(false);
  });

  it('Library shows Not started or Continue with the chapter; the card opens the reading spot', async () => {
    addToLibrary({ id: STORY, title: TITLE, author: 'Yzarc' });
    addToLibrary({ id: 'other-story.99', title: 'Other story' });
    spot(STORY, 'Chapter 12: The Return');
    location.hash = '#/library';
    render(<App />);
    const row = (await screen.findByText(TITLE)).closest('li')!;
    expect(row.textContent).toContain('Continue · Chapter 12: The Return');
    expect(row.textContent).toContain('by Yzarc');
    expect(row.textContent).not.toContain('Saved');
    expect(row.querySelector('a.row-main')!.getAttribute('href')).toContain('/read/13937063');
    expect(screen.getByText('Other story').closest('li')!.textContent).toContain('Not started');
    expect(screen.getByText('2 stories')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Delete all saved' })).toBeNull(); // nothing saved
  });

  it('🗑 asks first, then removes; empty Library explains how to add', async () => {
    addToLibrary({ id: STORY, title: TITLE });
    location.hash = '#/library';
    render(<App />);
    const row = (await screen.findByText(TITLE)).closest('li')!;
    fireEvent.click(within(row).getByRole('button', { name: `Remove ${TITLE} from Library` }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(inLibrary(STORY)).toBe(true);
    fireEvent.click(within(row).getByRole('button', { name: `Remove ${TITLE} from Library` }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
    await screen.findByText('Start your Library');
    expect(screen.getByText(/Add to Library/)).toBeTruthy();
    expect(libraryEntries()).toEqual([]);
  });
});

describe('Library: find and sort', () => {
  const titles = () => [...document.querySelectorAll('.library-row .row-title')].map((x) => x.textContent!.replace(/^\d+ new/, ''));
  const add = (n: number, title: string, author: string) => {
    vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000 - n * 1000); // the first added counts as the latest
    addToLibrary({ id: `s.${n}`, title, author });
    vi.restoreAllMocks();
  };
  const three = () => {
    add(1, 'The Zebra Café', 'WriterOne');
    add(2, 'Apple Orchard', 'WriterTwo');
    add(3, '"Mango" 10', 'WriterOne');
  };

  it('finds by any words of title and author, ignoring case and accents; ✕ shows all again', async () => {
    three();
    location.hash = '#/library';
    render(<App />);
    expect(titles()).toEqual(['The Zebra Café', 'Apple Orchard', '"Mango" 10']);
    const box = screen.getByRole('textbox', { name: 'Find in your Library' });
    fireEvent.input(box, { target: { value: ' cafe WRITERONE ' } });
    expect(titles()).toEqual(['The Zebra Café']);
    fireEvent.input(box, { target: { value: 'nothing like it' } });
    expect(screen.getByText('No story in your Library matches “nothing like it”.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(titles()).toHaveLength(3);
  });

  it('sorts by title (without The/A and quotes) and is remembered', () => {
    three();
    location.hash = '#/library';
    render(<App />);
    fireEvent.click(screen.getByRole('radio', { name: 'Title' }));
    expect(titles()).toEqual(['Apple Orchard', '"Mango" 10', 'The Zebra Café']);
    expect(JSON.parse(localStorage.getItem('qq.settings')!).librarySort).toBe('title');
    fireEvent.click(screen.getByRole('radio', { name: 'Last read' }));
    expect(titles()[0]).toBe('The Zebra Café');
  });

  it('New first: most new chapters on top, the rest stay in reading order; says when checks are off', () => {
    three();
    const items = libraryItems(libraryEntries(), []);
    const fresh = (k: string) => (k === '3' ? 2 : 0);
    expect(arrange(items, '', 'new', fresh).map((x) => x.key)).toEqual(['3', '1', '2']);
    expect(arrange([], 'x', 'title', fresh)).toEqual([]);
    location.hash = '#/library';
    render(<App />);
    fireEvent.click(screen.getByRole('radio', { name: 'New first' }));
    expect(screen.getByText(/Turn them on in Settings/)).toBeTruthy();
  });

  it('one story: no tools, and an old search never hides it', () => {
    add(1, 'Only Story', 'WriterOne');
    location.hash = '#/library';
    render(<App />);
    expect(screen.queryByRole('textbox', { name: 'Find in your Library' })).toBeNull();
    expect(titles()).toEqual(['Only Story']);
  });
});

describe('Shelves and notes', () => {
  const row = (name: string) => screen.getByText(name).closest('li')!;
  const shelfButton = (name: string) => within(row(name)).getByRole('button', { name: /Shelf and note/ });
  const titles = () => [...document.querySelectorAll('.library-row .row-title')].map((e) => e.textContent);

  it('a story goes on a shelf with a note, shows there, and keeps both through other changes', () => {
    addToLibrary({ id: 'one.1', title: 'Story One', author: 'A' });
    addToLibrary({ id: 'two.2', title: 'Story Two', author: 'B' });
    location.hash = '#/library';
    render(<App />);
    fireEvent.click(shelfButton('Story One'));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('radio', { name: 'Finished' }));
    fireEvent.input(screen.getByRole('textbox', { name: /Private note/ }), { target: { value: '  Loved it  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(row('Story One').textContent).toContain('Loved it');
    fireEvent.click(screen.getByRole('radio', { name: 'Finished 1' }));
    expect(titles()).toEqual(['Story One']);
    fireEvent.click(screen.getByRole('radio', { name: 'Dropped 0' }));
    expect(screen.getByText(/Nothing on this shelf yet/)).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'All 2' }));
    expect(titles()).toHaveLength(2);
    // Added again (saving it does that), taken out with its copy kept, renamed: the shelf and note stay.
    addToLibrary({ id: 'one.1' });
    updateLibraryInfo('one.1', 'New name', 'A');
    removeFromLibrary('one.1', true);
    addToLibrary({ id: 'one.1' });
    expect(libraryEntries().find((e) => e.key === '1')).toMatchObject({ title: 'New name', shelf: 'finished', note: 'Loved it' });
  });

  it('None takes it off the shelf; Cancel changes nothing; damaged values are ignored', () => {
    addToLibrary({ id: 'one.1', title: 'Story One' });
    setShelf('one.1', 'reading', 'x'.repeat(5000));
    expect(libraryEntries()[0]!.note).toHaveLength(MAX_STORY_NOTE);
    location.hash = '#/library';
    render(<App />);
    fireEvent.click(shelfButton('Story One'));
    fireEvent.click(screen.getByRole('radio', { name: 'None' }));
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(libraryEntries()[0]!.shelf).toBe('reading');
    setShelf('one.1', null, ' ');
    expect(libraryEntries()[0]).not.toHaveProperty('shelf');
    expect(libraryEntries()[0]).not.toHaveProperty('note');
    localStorage.setItem('qq.library', JSON.stringify([{ id: 'a.1', shelf: 'attic', note: 7, autoSave: 'yes' }]));
    expect(libraryEntries()[0]).toEqual({ key: '1', id: 'a.1', title: '', author: '', added: 0 });
  });
});
