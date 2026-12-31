// The owner's Library list (step 3.1): stories they follow, kept on the phone
// only. Saved-for-offline stories show in the Library too, unless the owner
// took one out and kept its saved copy (then `out` is set).
import { useEffect, useState } from 'preact/hooks';
import { storyKey } from '../reading/store';

export interface LibraryEntry {
  /** The story's number on QQ (stays the same if the title changes). */
  key: string;
  /** App thread id, e.g. "some-story.41752", for links. */
  id: string;
  title: string;
  author: string;
  added: number;
  /** Taken out of the Library while its saved copy was kept. */
  out?: true;
  /** Background-check alerts turned off for this story (step 3.6). */
  alerts?: false;
  /** Shelf the owner put it on, when, and their private note. */
  shelf?: ShelfId;
  shelfAt?: number;
  note?: string;
  /** Save new chapters by itself when the app opens (saved stories only). */
  autoSave?: true;
}

export type ShelfId = 'reading' | 'toread' | 'finished' | 'dropped';
export const SHELVES: { id: ShelfId; label: string }[] = [
  { id: 'reading', label: 'Reading' },
  { id: 'toread', label: 'To read' },
  { id: 'finished', label: 'Finished' },
  { id: 'dropped', label: 'Dropped' },
];
export const MAX_STORY_NOTE = 1000;

const KEY = 'qq.library';
export const MAX_LIBRARY = 500;
const TEXT = 300;
const listeners = new Set<() => void>();

const str = (v: unknown) => (typeof v === 'string' ? v.slice(0, TEXT) : '');

function clean(v: unknown): LibraryEntry | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const id = str(o.id);
  if (!id) return null;
  const added = typeof o.added === 'number' && Number.isFinite(o.added) ? o.added : 0;
  const e: LibraryEntry = { key: storyKey(id), id, title: str(o.title), author: str(o.author), added };
  if (o.out === true) e.out = true;
  if (o.alerts === false) e.alerts = false;
  if (SHELVES.some((s) => s.id === o.shelf)) {
    e.shelf = o.shelf as ShelfId;
    e.shelfAt = typeof o.shelfAt === 'number' && Number.isFinite(o.shelfAt) ? o.shelfAt : 0;
  }
  if (typeof o.note === 'string' && o.note.trim()) e.note = o.note.slice(0, MAX_STORY_NOTE);
  if (o.autoSave === true) e.autoSave = true;
  return e;
}

function read(): LibraryEntry[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(v)) return [];
    const seen = new Set<string>();
    const out: LibraryEntry[] = [];
    for (const x of v) {
      const e = clean(x);
      if (e && !seen.has(e.key)) {
        seen.add(e.key);
        out.push(e);
      }
    }
    return out.slice(0, MAX_LIBRARY).sort((a, b) => b.added - a.added);
  } catch {
    return [];
  }
}

function write(list: LibraryEntry[]): void {
  // Newest first; the oldest drop off past the limit. Taken-out entries (saved copy kept) never drop
  // off, or their saved story would come back into the Library; there are only as many as saved stories.
  const out = list.filter((e) => e.out);
  const kept = [...out, ...list.filter((e) => !e.out).sort((a, b) => b.added - a.added).slice(0, Math.max(0, MAX_LIBRARY - out.length))];
  try {
    localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    /* storage full or blocked: keep going without saving */
  }
  listeners.forEach((l) => l());
}

export function libraryEntries(): LibraryEntry[] {
  return read();
}

export function libraryEntry(thread: string): LibraryEntry | undefined {
  const k = storyKey(thread);
  return read().find((e) => e.key === k);
}

/** In the Library (added, and not taken out). */
export function inLibrary(thread: string): boolean {
  const e = libraryEntry(thread);
  return !!e && !e.out;
}

/** Add a story (or bring back one taken out). Title and author fill in when known. */
export function addToLibrary(s: { id: string; title?: string; author?: string }): void {
  const k = storyKey(s.id);
  const list = read();
  const old = list.find((e) => e.key === k);
  const e: LibraryEntry = {
    ...old, // its shelf, note and switches
    key: k,
    id: s.id,
    title: str(s.title) || old?.title || '',
    author: str(s.author) || old?.author || '',
    added: old && !old.out ? old.added : Date.now(),
  };
  delete e.out;
  write([e, ...list.filter((x) => x.key !== k)]);
}

/** Take a story out. `keepSaved`: it has a saved copy that stays on the phone (and must not show in the Library). */
export function removeFromLibrary(thread: string, keepSaved = false): void {
  const k = storyKey(thread);
  const list = read();
  const old = list.find((e) => e.key === k);
  const rest = list.filter((x) => x.key !== k);
  if (keepSaved) write([...rest, { ...old, key: k, id: old?.id ?? thread, title: old?.title ?? '', author: old?.author ?? '', added: old?.added ?? 0, out: true }]);
  else write(rest);
}

/** Forget a story completely (its saved copy was deleted too). */
export function forgetStory(thread: string): void {
  const k = storyKey(thread);
  const list = read();
  if (list.some((e) => e.key === k)) write(list.filter((x) => x.key !== k));
}

/** Keep the title and author current (QQ titles get edited). Only for stories already listed. */
export function updateLibraryInfo(thread: string, title: string, author: string): void {
  const k = storyKey(thread);
  const list = read();
  const e = list.find((x) => x.key === k);
  if (!e || (e.title === str(title) && e.author === str(author)) || (!title && !author)) return;
  e.title = str(title) || e.title;
  e.author = str(author) || e.author;
  write(list);
}

/** Alerts for new chapters on or off for one story (step 3.6). */
export function setStoryAlerts(thread: string, on: boolean): void {
  const k = storyKey(thread);
  const list = read();
  const e = list.find((x) => x.key === k);
  if (!e) return;
  if (on) delete e.alerts;
  else e.alerts = false;
  write(list);
}

/** Changes one listed story's shelf, note or switches. */
function change(thread: string, fn: (e: LibraryEntry) => void): void {
  const list = read();
  const e = list.find((x) => x.key === storyKey(thread));
  if (!e) return;
  fn(e);
  write(list);
}

/** Puts a story on a shelf (null: none) with a private note. */
export function setShelf(thread: string, shelf: ShelfId | null, note: string): void {
  change(thread, (e) => {
    if (!shelf) {
      delete e.shelf;
      delete e.shelfAt;
    } else if (e.shelf !== shelf) {
      e.shelf = shelf;
      e.shelfAt = Date.now();
    }
    const n = note.trim().slice(0, MAX_STORY_NOTE);
    if (n) e.note = n;
    else delete e.note;
  });
}

export function setAutoSave(thread: string, on: boolean): void {
  change(thread, (e) => {
    if (on) e.autoSave = true;
    else delete e.autoSave;
  });
}

/** Runs `fn` after any Library change. Returns a function to stop. */
export function onLibraryChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export function useLibrary(): LibraryEntry[] {
  const [list, set] = useState(read);
  useEffect(() => {
    const l = () => set(read());
    listeners.add(l);
    l(); // catch a change made before this screen started listening
    return () => void listeners.delete(l);
  }, []);
  return list;
}

export function useInLibrary(thread: string): boolean {
  const [on, set] = useState(() => inLibrary(thread));
  useEffect(() => {
    const l = () => set(inLibrary(thread));
    listeners.add(l);
    l();
    return () => void listeners.delete(l);
  }, [thread]);
  return on;
}
