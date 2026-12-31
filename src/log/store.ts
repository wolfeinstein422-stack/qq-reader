// Reading log: minutes read and chapters finished per day, on the phone only.
// Time counts while a chapter or thread is on screen and was touched in the
// last few minutes, so a phone left lying open doesn't count as reading.
import { useEffect, useState } from 'preact/hooks';
import { onChapterDone, storyKey } from '../reading/store';

export interface Day {
  /** Seconds read. */
  s: number;
  /** Chapters finished. */
  c: number;
  /** Stories (their numbers) those chapters were in. */
  k: string[];
}
export type Log = Record<string, Day>;

const KEY = 'qq.log';
export const MAX_DAYS = 800;
export const IDLE_MS = 3 * 60_000;
export const TICK_MS = 15_000;
const listeners = new Set<() => void>();

/** Local date as "2026-12-31". */
export function dayKey(d = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

const whole = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export function readLog(): Log {
  const out: Log = {};
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (!v || typeof v !== 'object' || Array.isArray(v)) return out;
    for (const [d, x] of Object.entries(v as Record<string, Partial<Day> | null>)) {
      if (!/^\d{4}-\d\d-\d\d$/.test(d) || !x) continue;
      out[d] = { s: Math.min(86_400, whole(x.s)), c: whole(x.c), k: Array.isArray(x.k) ? x.k.filter((k) => typeof k === 'string').slice(0, 200) : [] };
    }
  } catch {
    /* broken: start again */
  }
  return out;
}

function add(fn: (d: Day) => void): void {
  const log = readLog();
  const k = dayKey();
  fn((log[k] ??= { s: 0, c: 0, k: [] }));
  const kept = Object.fromEntries(Object.entries(log).sort((a, b) => b[0].localeCompare(a[0])).slice(0, MAX_DAYS));
  try {
    localStorage.setItem(KEY, JSON.stringify(kept));
  } catch {
    /* storage full */
  }
  listeners.forEach((l) => l());
}

export const logTime = (secs: number) => add((d) => void (d.s += Math.round(secs)));
export const logChapter = (thread: string) =>
  add((d) => {
    d.c++;
    const k = storyKey(thread);
    if (!d.k.includes(k)) d.k.push(k);
  });

export function useLog(): Log {
  const [l, set] = useState(readLog);
  useEffect(() => {
    const f = () => set(readLog());
    listeners.add(f);
    f();
    return () => void listeners.delete(f);
  }, []);
  return l;
}

/** Counts reading time while `reading`, and chapters as they're finished. */
export function useReadingLog(reading: boolean): void {
  useEffect(() => onChapterDone(logChapter), []);
  useEffect(() => {
    if (!reading) return;
    let touched = Date.now();
    let from = Date.now();
    const visible = () => document.visibilityState === 'visible';
    const count = () => {
      const now = Date.now();
      // Never more than a tick or so at once: the phone may have slept in between.
      const ms = Math.min(now - from, TICK_MS * 2);
      from = now;
      if (ms >= 1000 && now - touched < IDLE_MS) logTime(ms / 1000);
    };
    const touch = () => (touched = Date.now());
    const seen = () => {
      if (visible()) {
        from = Date.now();
        touch();
      } else count();
    };
    const timer = setInterval(() => visible() && count(), TICK_MS);
    const events = ['touchstart', 'wheel', 'keydown'] as const;
    for (const e of events) window.addEventListener(e, touch, { passive: true, capture: true });
    document.addEventListener('visibilitychange', seen);
    return () => {
      if (visible()) count();
      clearInterval(timer);
      for (const e of events) window.removeEventListener(e, touch, { capture: true });
      document.removeEventListener('visibilitychange', seen);
    };
  }, [reading]);
}

export interface Week {
  /** Monday. */
  from: Date;
  to: Date;
  secs: number;
  chapters: number;
  stories: number;
  /** Seconds for Monday … Sunday. */
  days: number[];
}

/** The last `n` weeks (Monday to Sunday), this week first. */
export function weeks(log: Log, n: number, today = new Date()): Week[] {
  const out: Week[] = [];
  const back = (today.getDay() + 6) % 7;
  for (let w = 0; w < n; w++) {
    const at = (i: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - back - w * 7 + i);
    const days = [0, 1, 2, 3, 4, 5, 6].map((i) => log[dayKey(at(i))]);
    out.push({
      from: at(0),
      to: at(6),
      secs: days.reduce((a, d) => a + (d?.s ?? 0), 0),
      chapters: days.reduce((a, d) => a + (d?.c ?? 0), 0),
      stories: new Set(days.flatMap((d) => d?.k ?? [])).size,
      days: days.map((d) => d?.s ?? 0),
    });
  }
  return out;
}

export function timeRead(secs: number): string {
  const m = Math.round(secs / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}
