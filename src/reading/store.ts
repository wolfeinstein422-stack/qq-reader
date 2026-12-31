// Where the owner stopped in each story, which chapters they finished, and
// their bookmarks. Kept on the phone only (never sent anywhere).
import { useEffect, useState } from 'preact/hooks';
import { readHash } from '../routes';

/** Enough to open a chapter again. */
export interface Place {
  /** App thread id (slug.number), for links. */
  thread: string;
  post: string;
  group: number;
  r?: number;
  t?: number;
  /** Read in Reader mode (chapters follow on), so it opens that way again. */
  flow?: boolean;
  story: string;
  chapter: string;
  /** Position in the chapter's text (see textPos.ts). */
  offset: number;
  /** Start of the paragraph holding `offset`, and its first words: finds the spot again if the text moved. */
  para: number;
  snippet: string;
}

export interface Spot extends Place {
  /** How far into the chapter, 0–100. */
  pct: number;
  at: number;
}

export interface Bookmark extends Place {
  id: string;
  note: string;
  at: number;
}

interface Story {
  spot?: Spot;
  /** Chapters (post ids) read to the end. */
  done: string[];
  at: number;
}

const SPOTS = 'qq.reading';
const MARKS = 'qq.bookmarks';
export const MAX_STORIES = 200;
export const MAX_DONE = 3000;
export const MAX_BOOKMARKS = 5000;
export const MAX_NOTE = 500;
const SNIPPET = 160;

/** Same story whatever its address's title part says (QQ changes it when a title is edited). */
export function storyKey(thread: string): string {
  return /(\d+)$/.exec(thread)?.[1] ?? thread;
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const int = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : undefined);

function cleanPlace(v: unknown): Place | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o.thread !== 'string' || typeof o.post !== 'string' || !/^\d+$/.test(o.post)) return null;
  const p: Place = {
    thread: o.thread.slice(0, 300),
    post: o.post,
    group: int(o.group) || 1,
    story: str(o.story, 300),
    chapter: str(o.chapter, 300),
    offset: int(o.offset) ?? 0,
    para: int(o.para) ?? 0,
    snippet: str(o.snippet, SNIPPET),
  };
  const r = int(o.r);
  const t = int(o.t);
  if (r) p.r = r;
  else if (t) p.t = t;
  if (o.flow === true) p.flow = true;
  return p;
}

function readJSON(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null');
  } catch {
    return null;
  }
}

function writeJSON(key: string, v: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(v));
    return true;
  } catch {
    return false; // storage full or blocked: keep going without saving
  }
}

// ---------- Reading spots ----------

function readStories(): Record<string, Story> {
  const raw = readJSON(SPOTS);
  const out: Record<string, Story> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== 'object') continue;
    const o = v as Record<string, unknown>;
    const story: Story = {
      done: Array.isArray(o.done) ? o.done.filter((x): x is string => typeof x === 'string' && /^\d+$/.test(x)).slice(-MAX_DONE) : [],
      at: int(o.at) ?? 0,
    };
    const place = cleanPlace(o.spot);
    if (place) story.spot = { ...place, pct: Math.min(100, int((o.spot as Spot).pct) ?? 0), at: int((o.spot as Spot).at) ?? 0 };
    out[k] = story;
  }
  return out;
}

const storyListeners = new Set<() => void>();

function writeStories(all: Record<string, Story>) {
  let keys = Object.keys(all).sort((a, b) => all[b]!.at - all[a]!.at);
  keys = keys.slice(0, MAX_STORIES);
  let kept = Object.fromEntries(keys.map((k) => [k, all[k]!]));
  // If the phone's storage is full, drop the oldest stories until it fits.
  while (!writeJSON(SPOTS, kept) && keys.length > 1) {
    keys = keys.slice(0, Math.ceil(keys.length / 2));
    kept = Object.fromEntries(keys.map((k) => [k, all[k]!]));
  }
  storyListeners.forEach((l) => l());
}

export interface Reading {
  spot?: Spot;
  done: Set<string>;
}

export function getReading(thread: string): Reading {
  const s = readStories()[storyKey(thread)];
  return { spot: s?.spot, done: new Set(s?.done ?? []) };
}

export function saveSpot(spot: Omit<Spot, 'at'>): void {
  const all = readStories();
  const k = storyKey(spot.thread);
  const now = Date.now();
  const s = all[k] ?? { done: [], at: now };
  s.spot = { ...spot, snippet: spot.snippet.slice(0, SNIPPET), pct: Math.max(0, Math.min(100, Math.round(spot.pct))), at: now };
  s.at = now;
  all[k] = s;
  writeStories(all);
}

/** The story read most recently, where the owner stopped. */
export function lastSpot(): Spot | undefined {
  return Object.values(readStories()).map((s) => s.spot).filter((s): s is Spot => !!s).sort((a, b) => b.at - a.at)[0];
}

const doneListeners = new Set<(thread: string) => void>();
/** Runs `fn` each time a chapter is read to the end for the first time. */
export function onChapterDone(fn: (thread: string) => void): () => void {
  doneListeners.add(fn);
  return () => void doneListeners.delete(fn);
}

export function markDone(thread: string, post: string): void {
  const all = readStories();
  const k = storyKey(thread);
  const s = all[k] ?? { done: [], at: Date.now() };
  if (s.done.includes(post)) return;
  s.done = [...s.done, post].slice(-MAX_DONE);
  s.at = Date.now();
  all[k] = s;
  writeStories(all);
  doneListeners.forEach((l) => l(thread));
}

export function useReading(thread: string): Reading {
  const [r, set] = useState(() => getReading(thread));
  useEffect(() => {
    const l = () => set(getReading(thread));
    storyListeners.add(l);
    l();
    return () => void storyListeners.delete(l);
  }, [thread]);
  return r;
}

// ---------- Bookmarks ----------

function readMarks(): Bookmark[] {
  const raw = readJSON(MARKS);
  if (!Array.isArray(raw)) return [];
  const out: Bookmark[] = [];
  for (const v of raw.slice(0, MAX_BOOKMARKS)) {
    const p = cleanPlace(v);
    const o = v as Record<string, unknown>;
    if (!p || typeof o.id !== 'string') continue;
    out.push({ ...p, id: o.id.slice(0, 40), note: str(o.note, MAX_NOTE), at: int(o.at) ?? 0 });
  }
  return out;
}

const markListeners = new Set<() => void>();
function writeMarks(list: Bookmark[]): boolean {
  const ok = writeJSON(MARKS, list);
  markListeners.forEach((l) => l());
  return ok;
}

/** This story's bookmarks in story order (QQ numbers posts in the order they were written). */
export function getBookmarks(thread: string): Bookmark[] {
  const k = storyKey(thread);
  return readMarks()
    .filter((b) => storyKey(b.thread) === k)
    .sort((a, b) => Number(a.post) - Number(b.post) || a.offset - b.offset);
}

/** Saves a bookmark. False if it couldn't be saved (too many, or the phone's storage is full). */
export function addBookmark(place: Place, note = ''): Bookmark | null {
  const list = readMarks();
  if (list.length >= MAX_BOOKMARKS) return null;
  const b: Bookmark = {
    ...place,
    snippet: place.snippet.slice(0, SNIPPET),
    note: note.trim().slice(0, MAX_NOTE),
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
    at: Date.now(),
  };
  return writeMarks([...list, b]) ? b : null;
}

export function setBookmarkNote(id: string, note: string): boolean {
  return writeMarks(readMarks().map((b) => (b.id === id ? { ...b, note: note.trim().slice(0, MAX_NOTE) } : b)));
}

export function removeBookmark(id: string): void {
  writeMarks(readMarks().filter((b) => b.id !== id));
}

export function useBookmarks(thread: string): Bookmark[] {
  const [list, set] = useState(() => getBookmarks(thread));
  useEffect(() => {
    const l = () => set(getBookmarks(thread));
    markListeners.add(l);
    l();
    return () => void markListeners.delete(l);
  }, [thread]);
  return list;
}

/** App address that opens a place at its exact spot. */
export function placeHash(p: Place): string {
  return readHash(p.thread, p.post, { group: p.group, r: p.r, t: p.t, o: p.offset, flow: p.flow });
}
