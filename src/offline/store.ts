// The list of stories saved for offline reading, kept on the phone only
// (the app's own storage; the pages themselves are files, see native.ts).
import { useEffect, useState } from 'preact/hooks';
import { storyKey } from '../reading/store';
import type { Item } from './native';

export type Status = 'saving' | 'paused' | 'stopped' | 'done';

export interface SavedChapter {
  post: string;
  title: string;
  group: number;
}

export interface PendingJob {
  id: string;
  kind: 'pages' | 'pictures';
  items: Item[];
  done: number;
  /** Second try for chapters the reader pages didn't hold (only once). */
  round: number;
}

export interface SavedStory {
  /** The story's number on QQ (stays the same if the title changes). */
  key: string;
  /** App thread id, e.g. "some-story.41752". */
  id: string;
  title: string;
  author: string;
  /** Also save pictures. */
  pictures: boolean;
  /** True if "Save whole story" was used (else single chapters). */
  whole: boolean;
  /** Every chapter known, in order, per group. */
  chapters: SavedChapter[];
  /** Saved chapters: post → address of the saved page that holds it. */
  posts: Record<string, string>;
  /** Saved pages: address → file. */
  pages: Record<string, string>;
  /** Addresses of saved chapter-list pages (shown from QQ when online, from the phone when offline). */
  lists: string[];
  /** Saved pictures: picture address → file. */
  pics: Record<string, string>;
  bytes: number;
  status: Status;
  /** Shown under the story, e.g. "3 chapters couldn't be saved". */
  problem?: string;
  job?: PendingJob;
  at: number;
  /** Set when deleted, so work still going on for it doesn't bring it back. */
  deleted?: boolean;
}

const KEY = 'qq.offline';
/** Most saved stories kept (each can hold thousands of chapters). */
export const MAX_SAVED = 300;

let stories: SavedStory[] = load();
const listeners = new Set<() => void>();
/** Indexes for quick look-ups while reading. */
let byUrl = new Map<string, { story: SavedStory; file: string; list: boolean }>();
let byPost = new Map<string, string>();
let byPic = new Map<string, string>();
reindex();

function load(): SavedStory[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((s) => s && typeof s.key === 'string' && typeof s.id === 'string').map(fix) : [];
  } catch {
    return [];
  }
}

function fix(s: SavedStory): SavedStory {
  return {
    ...s,
    chapters: Array.isArray(s.chapters) ? s.chapters : [],
    posts: s.posts ?? {},
    pages: s.pages ?? {},
    lists: Array.isArray(s.lists) ? s.lists : [],
    pics: s.pics ?? {},
    bytes: Number(s.bytes) || 0,
  };
}

function reindex() {
  byUrl = new Map();
  byPost = new Map();
  byPic = new Map();
  for (const s of stories) {
    const lists = new Set(s.lists);
    for (const [url, file] of Object.entries(s.pages)) byUrl.set(url, { story: s, file, list: lists.has(url) });
    for (const [post, url] of Object.entries(s.posts)) byPost.set(post, url);
    for (const [src, file] of Object.entries(s.pics)) byPic.set(src, file);
  }
}

/**
 * Where the list is kept. On the phone it's a file next to the saved pages
 * (a story with thousands of chapters makes a big list, too big for the app's
 * small settings storage, which reading spots and bookmarks also need).
 * In tests and the browser preview: the settings storage.
 */
export interface ListFile {
  read(): Promise<string | null>;
  write(text: string): Promise<unknown>;
}
let listFile: ListFile | null = null;

/** On the phone: loads the list from its file (before the app is shown). */
export async function useListFile(f: ListFile): Promise<void> {
  listFile = f;
  try {
    const text = await f.read();
    const v = text ? JSON.parse(text) : null;
    if (Array.isArray(v)) stories = v.filter((s) => s && typeof s.key === 'string' && typeof s.id === 'string').map(fix);
  } catch {
    // Unreadable list: start empty (the files stay; saving a story again finds them).
  }
  reindex();
}

let writeTimer: ReturnType<typeof setTimeout> | null = null;
function persist(now = false) {
  const write = () => {
    writeTimer = null;
    const text = JSON.stringify(stories);
    if (listFile) {
      void listFile.write(text).catch(() => undefined);
      return;
    }
    try {
      localStorage.setItem(KEY, text);
    } catch {
      // Storage full: the saved files stay; the list is written again next change.
    }
  };
  if (writeTimer) clearTimeout(writeTimer);
  if (now) write();
  else writeTimer = setTimeout(write, 2000);
}

function changed(now = true) {
  reindex();
  persist(now);
  for (const l of listeners) l();
}

export function allSaved(): SavedStory[] {
  return stories;
}

export function savedStory(thread: string): SavedStory | undefined {
  const k = storyKey(thread);
  return stories.find((s) => s.key === k);
}

/** Adds or changes a saved story. */
export function putStory(s: SavedStory, now = true): void {
  if (s.deleted) return;
  const i = stories.findIndex((x) => x.key === s.key);
  s.at = Date.now();
  if (i >= 0) stories[i] = s;
  else stories = [s, ...stories].slice(0, MAX_SAVED);
  stories = [...stories];
  changed(now);
}

/** Progress while saving: shown at once, written to storage a moment later. */
export function touchStory(s: SavedStory): void {
  if (s.deleted) return;
  stories = [...stories];
  persist(false);
  for (const l of listeners) l();
}

export function dropStory(key: string): void {
  for (const s of stories) if (s.key === key) s.deleted = true;
  stories = stories.filter((s) => s.key !== key);
  changed();
}

export function dropAll(): void {
  for (const s of stories) s.deleted = true;
  stories = [];
  changed();
}

/** A saved page for this address (`list` pages are only used when offline). */
export function savedPage(url: string): { story: SavedStory; file: string; list: boolean } | undefined {
  return byUrl.get(url);
}

/** Address of the saved page holding this chapter (post), if any. */
export function savedPost(post: string): string | undefined {
  return byPost.get(post);
}

/** File of a saved picture, if any. */
export function savedPicture(src: string): string | undefined {
  return byPic.get(src);
}

export function useSaved(): SavedStory[] {
  const [, set] = useState(0);
  useEffect(() => {
    const l = () => set((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return stories;
}

export function useSavedStory(thread: string): SavedStory | undefined {
  useSaved();
  return savedStory(thread);
}

/** For tests: forget everything (as if the app was installed fresh). */
export function resetSavedForTest(): void {
  listFile = null;
  stories = load();
  reindex();
}

/** A short, steady file name for an address. */
export function fileName(url: string): string {
  let a = 0x811c9dc5;
  let b = 5381;
  for (let i = 0; i < url.length; i++) {
    const c = url.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = (Math.imul(b, 33) + c) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

const PIC_EXT = /\.(jpe?g|png|gif|webp|avif|bmp)(?:[?#]|$)/i;
export const pageFile = (key: string, url: string) => `${key}/p/${fileName(url)}.html`;
export const picFile = (key: string, src: string) => `${key}/i/${fileName(src)}.${(PIC_EXT.exec(src)?.[1] ?? 'jpg').toLowerCase()}`;
