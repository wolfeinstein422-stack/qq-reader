// Reading history (step 3.4): stories and threads the owner opened, newest
// first. Kept on the phone only; one entry per story/thread.
import { useEffect, useState } from 'preact/hooks';
import { storyKey } from '../reading/store';

export interface Visit {
  key: string;
  id: string;
  title: string;
  /** Story (has chapters) or ordinary thread. */
  story: boolean;
  /** Thread page last opened (threads only). */
  page: number;
  at: number;
}

const KEY = 'qq.history';
export const MAX_HISTORY = 300;
const listeners = new Set<() => void>();

function clean(v: unknown): Visit | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const id = typeof o.id === 'string' ? o.id.slice(0, 300) : '';
  if (!id) return null;
  const page = typeof o.page === 'number' && Number.isInteger(o.page) && o.page > 0 ? o.page : 1;
  const at = typeof o.at === 'number' && Number.isFinite(o.at) ? o.at : 0;
  return { key: storyKey(id), id, title: typeof o.title === 'string' ? o.title.slice(0, 300) : '', story: o.story === true, page, at };
}

export function historyList(): Visit[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(v)) return [];
    const seen = new Set<string>();
    const out: Visit[] = [];
    for (const x of v) {
      const e = clean(x);
      if (e && !seen.has(e.key)) {
        seen.add(e.key);
        out.push(e);
      }
    }
    return out.sort((a, b) => b.at - a.at).slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}

function write(list: Visit[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_HISTORY)));
  } catch {
    /* storage full or blocked */
  }
  listeners.forEach((l) => l());
}

/** Note that a story or thread was opened. A story stays a story once seen as one. */
export function recordVisit(v: { id: string; title: string; story: boolean; page?: number }): void {
  if (!v.id) return;
  const k = storyKey(v.id);
  const list = historyList();
  const old = list.find((e) => e.key === k);
  const e: Visit = {
    key: k,
    id: v.id,
    title: (v.title || old?.title || '').slice(0, 300),
    story: v.story || !!old?.story,
    page: v.page && v.page > 0 ? v.page : old?.page ?? 1,
    at: Date.now(),
  };
  write([e, ...list.filter((x) => x.key !== k)]);
}

export function removeVisit(id: string): void {
  const k = storyKey(id);
  write(historyList().filter((e) => e.key !== k));
}

export function clearHistory(): void {
  write([]);
}

export function useHistory(): Visit[] {
  const [list, set] = useState(historyList);
  useEffect(() => {
    const l = () => set(historyList());
    listeners.add(l);
    l();
    return () => void listeners.delete(l);
  }, []);
  return list;
}

/** Record a visit once the page's data has loaded. */
export function useRecordVisit(v: { id: string; title: string; story: boolean; page?: number } | null): void {
  useEffect(() => {
    if (v?.id) recordVisit(v);
  }, [v?.id, v?.title, v?.story, v?.page]);
}
