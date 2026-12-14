// Read marks (step 3.3): when the owner last looked at each thread, so lists
// can show "New" / "3 new" for replies since then. Phone only; QQ is never told.
import { useEffect, useState } from 'preact/hooks';
import type { ThreadItem } from '../qq/parse';
import { storyKey } from './store';

export interface Seen {
  /** Seconds since 1970 when last looked at. */
  time: number;
  /** Reply count shown in the list then, if it was an exact number. */
  replies?: number;
}

const KEY = 'qq.seen';
export const MAX_SEEN = 2000;
const listeners = new Set<() => void>();
let cache: Record<string, Seen> | null = null;

function all(): Record<string, Seen> {
  if (cache) return cache;
  const out: Record<string, Seen> = {};
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (v && typeof v === 'object' && !Array.isArray(v))
      for (const [k, s] of Object.entries(v as Record<string, unknown>)) {
        const o = s as Record<string, unknown> | null;
        if (!/^\d+$/.test(k) || !o || typeof o.time !== 'number' || !Number.isFinite(o.time)) continue;
        out[k] = typeof o.replies === 'number' && Number.isInteger(o.replies) && o.replies >= 0 ? { time: o.time, replies: o.replies } : { time: o.time };
      }
  } catch {
    /* broken: start again */
  }
  return (cache = out);
}

function write(m: Record<string, Seen>): void {
  let entries = Object.entries(m);
  if (entries.length > MAX_SEEN) entries = entries.sort((a, b) => b[1].time - a[1].time).slice(0, MAX_SEEN);
  cache = Object.fromEntries(entries);
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* storage full */
  }
  listeners.forEach((l) => l());
}

/** Exact reply count from a list ("896" → 896; "1.2K" → undefined). */
export function exactCount(s: string): number | undefined {
  const t = s.replace(/[,\s]/g, '');
  return /^\d+$/.test(t) ? Number(t) : undefined;
}

export function seenOf(thread: string): Seen | undefined {
  return all()[storyKey(thread)];
}

const nowSecs = () => Math.floor(Date.now() / 1000);

/** The owner looked at the thread now. `replies`: the count the list showed, if known. */
export function markSeen(thread: string, replies?: number): void {
  const k = storyKey(thread);
  if (!/^\d+$/.test(k)) return;
  const m = { ...all() };
  const keep = replies ?? m[k]?.replies;
  m[k] = keep === undefined ? { time: nowSecs() } : { time: nowSecs(), replies: keep };
  write(m);
}

/** Mark every listed thread as read (in the app only). */
export function markAllSeen(items: ThreadItem[]): void {
  const m = { ...all() };
  const t = nowSecs();
  for (const it of items) {
    const k = storyKey(it.id);
    if (!/^\d+$/.test(k)) continue;
    const r = exactCount(it.replies);
    m[k] = r === undefined ? { time: t } : { time: t, replies: r };
  }
  write(m);
}

/** What a list row's badge says: "3 new", "New", or nothing. */
export function newBadge(t: ThreadItem, s: Seen | undefined = seenOf(t.id)): string | null {
  if (!s) return t.unread ? 'New' : null;
  const updated = t.lastUpdate?.time ?? 0;
  if (!updated || updated <= s.time) return null;
  const now = exactCount(t.replies);
  if (now !== undefined && s.replies !== undefined && now > s.replies) return `${now - s.replies} new`;
  return 'New';
}

/** Re-draws when any read mark changes. */
export function useSeenChanges(): number {
  const [n, set] = useState(0);
  useEffect(() => {
    const l = () => set((x) => x + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return n;
}

export function resetSeenForTest(): void {
  cache = null;
}
