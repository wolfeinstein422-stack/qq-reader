// Tags and authors the owner doesn't want in forum lists. Kept on the phone;
// QQ is never told (this is not QQ's own "ignore").
import { useEffect, useState } from 'preact/hooks';
import type { ThreadItem } from './qq/parse';

export interface Hidden {
  tags: string[];
  authors: string[];
}

const KEY = 'qq.hidden';
export const MAX_HIDDEN = 200;
const listeners = new Set<() => void>();
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function names(v: unknown): string[] {
  const out: string[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    const s = typeof x === 'string' ? x.trim().slice(0, 100) : '';
    if (s && !out.some((o) => same(o, s))) out.push(s);
  }
  return out.slice(0, MAX_HIDDEN);
}

export function getHidden(): Hidden {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Hidden> | null;
    return { tags: names(v?.tags), authors: names(v?.authors) };
  } catch {
    return { tags: [], authors: [] };
  }
}

function write(h: Hidden): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(h));
  } catch {
    /* storage full */
  }
  listeners.forEach((l) => l());
}

export function addHidden(kind: keyof Hidden, name: string): void {
  const h = getHidden();
  write({ ...h, [kind]: names([...h[kind], name]) });
}

export function removeHidden(kind: keyof Hidden, name: string): void {
  const h = getHidden();
  write({ ...h, [kind]: h[kind].filter((x) => !same(x, name)) });
}

/** True if a thread is to be left out. `tag`: the tag list on show, which the owner asked for, so it doesn't count. */
export function isHidden(t: Pick<ThreadItem, 'tags' | 'author'>, h: Hidden, tag = ''): boolean {
  return h.authors.some((a) => same(a, t.author)) || t.tags.some((x) => !same(x, tag) && h.tags.some((y) => same(x, y)));
}

export function useHidden(): Hidden {
  const [h, set] = useState(getHidden);
  useEffect(() => {
    const l = () => set(getHidden());
    listeners.add(l);
    l();
    return () => void listeners.delete(l);
  }, []);
  return h;
}
