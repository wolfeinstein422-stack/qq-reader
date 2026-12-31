// Authors the owner follows, kept on the phone only: QQ and the author are
// never told. The background check looks at each one's list of started threads.
import { useEffect, useState } from 'preact/hooks';
import type { CheckResults } from '../checks/native';
import { storyKey } from '../reading/store';

export interface Followed {
  /** Member number on QQ (stays the same if the name changes). */
  key: string;
  /** "name.123", for links. */
  id: string;
  name: string;
}

const KEY = 'qq.follow';
/** Each one costs QQ a request in every check. */
export const MAX_FOLLOWED = 30;
const listeners = new Set<() => void>();

export function followed(): Followed[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    const out: Followed[] = [];
    for (const x of Array.isArray(v) ? v : []) {
      const id = typeof x?.id === 'string' ? x.id.slice(0, 200) : '';
      const key = storyKey(id);
      if (/^\d+$/.test(key) && !out.some((a) => a.key === key)) out.push({ key, id, name: typeof x.name === 'string' ? x.name.slice(0, 100) : '' });
    }
    return out.slice(0, MAX_FOLLOWED);
  } catch {
    return [];
  }
}

function write(list: Followed[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full */
  }
  listeners.forEach((l) => l());
}

/** False if the list is full. */
export function follow(id: string, name: string): boolean {
  const list = followed();
  const key = storyKey(id);
  if (list.some((a) => a.key === key)) return true;
  if (list.length >= MAX_FOLLOWED) return false;
  write([...list, { key, id, name }].sort((a, b) => a.name.localeCompare(b.name)));
  return true;
}

export function unfollow(id: string): void {
  write(followed().filter((a) => a.key !== storyKey(id)));
}

export function onFollowChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export function useFollowed(): Followed[] {
  const [list, set] = useState(followed);
  useEffect(() => {
    const l = () => set(followed());
    const off = onFollowChange(l);
    l();
    return off;
  }, []);
  return list;
}

/** New stories or threads found for an author since the owner last looked. */
export function newFrom(r: CheckResults, key: string): number {
  const n = r.authors?.[key]?.fresh ?? 0;
  return Number.isInteger(n) && n > 0 ? n : 0;
}
