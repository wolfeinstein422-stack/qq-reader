// Background-check choices (step 3.5) and what the last check found, kept on
// the phone. Off until the owner turns it on in Settings.
import { useEffect, useState } from 'preact/hooks';
import { libraryEntries, onLibraryChange } from '../library/store';
import { isRoute } from '../routes';
import { go } from '../navigate';
import { followed, onFollowChange } from '../follow/store';
import { appRouteForQQ } from '../qq/site';
import { showNote } from '../auth';
import { LAST_HASH, lastStoryHash } from '../shortcut';
import { nativeChecks, type CheckConfig, type CheckResults } from './native';

export interface CheckSettings {
  on: boolean;
  /** Hours between checks. */
  hours: number;
  wifiOnly: boolean;
  /** Also look at the owner's watched threads on QQ. */
  watched: boolean;
  /** One notification for everything found, instead of one per story/thread. */
  group: boolean;
}

export const HOURS = [2, 6, 12, 24];
export const CHECK_DEFAULTS: CheckSettings = { on: false, hours: 6, wifiOnly: true, watched: true, group: true };
const KEY = 'qq.checks';
const listeners = new Set<() => void>();

export function checkSettings(): CheckSettings {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<keyof CheckSettings, unknown>>;
    const bool = (k: 'on' | 'wifiOnly' | 'watched' | 'group') => (typeof v[k] === 'boolean' ? (v[k] as boolean) : CHECK_DEFAULTS[k]);
    return {
      on: bool('on'),
      hours: HOURS.includes(v.hours as number) ? (v.hours as number) : CHECK_DEFAULTS.hours,
      wifiOnly: bool('wifiOnly'),
      watched: bool('watched'),
      group: bool('group'),
    };
  } catch {
    return { ...CHECK_DEFAULTS };
  }
}

export function setCheckSettings(change: Partial<CheckSettings>): void {
  const next = { ...checkSettings(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full */
  }
  listeners.forEach((l) => l());
  if (change.on) void nativeChecks().askNotifications();
  void syncChecks();
}

export function useCheckSettings(): CheckSettings {
  const [s, set] = useState(checkSettings);
  useEffect(() => {
    const l = () => set(checkSettings());
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return s;
}

/** What the phone's check needs: the choices and the Library (stories with alerts on first). */
export function buildConfig(): CheckConfig {
  const s = checkSettings();
  const stories = libraryEntries()
    .filter((e) => !e.out)
    .map((e) => ({ key: e.key, id: e.id, title: e.title, alerts: e.alerts !== false, save: !!e.autoSave }));
  // Only these are looked at, and a check has a limit: they go first.
  const wanted = (s: { alerts: boolean; save: boolean }) => Number(s.alerts || s.save);
  stories.sort((a, b) => wanted(b) - wanted(a));
  return { ...s, ua: typeof navigator === 'undefined' ? '' : navigator.userAgent, stories, authors: followed().map((a) => ({ key: a.key, name: a.name })) };
}

let lastSent = '';
/** Tell the phone the current choices and Library (only when something changed). */
export async function syncChecks(): Promise<void> {
  const c = buildConfig();
  const text = JSON.stringify(c);
  if (text === lastSent) return;
  lastSent = text;
  await nativeChecks().configure(c).catch(() => {
    lastSent = '';
  });
}

// ---------- What the checks found ----------

let results: CheckResults = {};
const resultListeners = new Set<() => void>();

export async function refreshResults(): Promise<void> {
  results = await nativeChecks().results().catch(() => results);
  resultListeners.forEach((l) => l());
}

export function useCheckResults(): CheckResults {
  const [r, set] = useState(results);
  useEffect(() => {
    const l = () => set(results);
    resultListeners.add(l);
    l();
    return () => void resultListeners.delete(l);
  }, []);
  return r;
}

/** New chapters found for a story since it was last opened (0 if none). */
export function freshChapters(r: CheckResults, key: string): number {
  const n = r.stories?.[key]?.fresh ?? 0;
  return Number.isInteger(n) && n > 0 ? n : 0;
}

/** The owner opened the story's chapter list: its count starts again. */
export async function storySeen(key: string): Promise<void> {
  // Always tell the phone: the app's copy of the results may not have loaded yet.
  await nativeChecks().seen(key).catch(() => undefined);
  await refreshResults();
}

/** The owner opened an author's list: their count starts again. */
export async function authorSeen(key: string): Promise<void> {
  await nativeChecks().seenAuthor(key).catch(() => undefined);
  await refreshResults();
}

export async function checkNow(): Promise<CheckResults> {
  await syncChecks();
  results = await nativeChecks().runNow();
  resultListeners.forEach((l) => l());
  return results;
}

/** A tapped notification: open the page it named (only an app page). */
export async function openLaunchRoute(): Promise<void> {
  const r = await nativeChecks().takeLaunchRoute().catch(() => null);
  if (r === LAST_HASH) go(lastStoryHash()); // the home screen button
  else if (r && isRoute(r)) go(r);
  const link = await nativeChecks().takeLink().catch(() => null);
  if (!link) return;
  const to = appRouteForQQ(link);
  if (to) go(to);
  else showNote("The app can't show that QQ page", 3000);
}

/** App start and each return to the app: send choices, fetch results, follow a tapped notification. */
export function startChecks(): () => void {
  const offs = [onLibraryChange(() => void syncChecks()), onFollowChange(() => void syncChecks())];
  void syncChecks();
  void refreshResults();
  void openLaunchRoute();
  return () => offs.forEach((f) => f());
}

export function resetChecksForTest(): void {
  results = {};
  lastSent = '';
}
