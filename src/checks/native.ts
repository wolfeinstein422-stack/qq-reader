// Background checks (steps 3.5–3.6): the part that runs on the phone is Android
// code (android/…/checks/). It reads each Library story's chapter feed and the
// watched-threads page now and then, and posts notifications. This file is the
// app's link to it. In tests and the browser preview a stand-in keeps the same
// calls in memory (no background work there).
import { Capacitor, registerPlugin } from '@capacitor/core';

export interface CheckConfig {
  on: boolean;
  hours: number;
  wifiOnly: boolean;
  group: boolean;
  watched: boolean;
  ua: string;
  stories: { key: string; id: string; title: string; alerts: boolean; /** "Save new chapters by itself" is on: look even with the bell off. */ save: boolean }[];
  /** Members followed: number and name. */
  authors: { key: string; name: string }[];
}

export interface StoryNews {
  /** New chapters found since the owner last opened the story. */
  fresh?: number;
  /** Title of the newest new chapter. */
  latest?: string;
  checked?: number;
  /** Time of the newest chapter known (seconds). */
  newest?: number;
}

export interface AuthorNews {
  /** New stories or threads since the owner last looked. */
  fresh?: number;
  latest?: string;
}

export interface CheckResults {
  stories?: Record<string, StoryNews>;
  authors?: Record<string, AuthorNews>;
  /** Seconds since 1970. */
  lastRun?: number;
  /** "No connection", "Logged out of QQ", or empty. */
  problem?: string;
}

export interface Checks {
  configure(config: CheckConfig): Promise<void>;
  results(): Promise<CheckResults>;
  seen(key: string): Promise<void>;
  seenAuthor(key: string): Promise<void>;
  runNow(): Promise<CheckResults>;
  /** QQ address of a link tapped in another app, once. */
  takeLink(): Promise<string | null>;
  /** Page a tapped notification asked for, once. */
  takeLaunchRoute(): Promise<string | null>;
  askNotifications(): Promise<void>;
  /** True on the phone; the preview can't check in the background. */
  native: boolean;
}

interface Plugin {
  configure(o: { config: CheckConfig }): Promise<void>;
  results(): Promise<CheckResults>;
  seen(o: { key: string }): Promise<void>;
  runNow(): Promise<CheckResults>;
  seenAuthor(o: { key: string }): Promise<void>;
  takeLink(): Promise<{ url?: string }>;
  takeLaunchRoute(): Promise<{ route?: string }>;
  requestPermissions(): Promise<unknown>;
}

function phoneChecks(): Checks {
  const p = registerPlugin<Plugin>('Checks');
  return {
    native: true,
    configure: (config) => p.configure({ config }),
    results: () => p.results(),
    seen: (key) => p.seen({ key }),
    seenAuthor: (key) => p.seenAuthor({ key }),
    takeLink: async () => (await p.takeLink()).url ?? null,
    runNow: () => p.runNow(),
    takeLaunchRoute: async () => (await p.takeLaunchRoute()).route ?? null,
    askNotifications: async () => void (await p.requestPermissions().catch(() => undefined)),
  };
}

/** Stand-in for tests and the browser preview. `results` can be set by tests. */
export function memoryChecks(): Checks & { configs: CheckConfig[]; state: CheckResults; route: string | null; link: string | null } {
  const m = {
    native: false,
    configs: [] as CheckConfig[],
    state: {} as CheckResults,
    route: null as string | null,
    link: null as string | null,
    takeLink: async () => {
      const u = m.link;
      m.link = null;
      return u;
    },
    seenAuthor: async (key: string) => {
      const a = m.state.authors?.[key];
      if (a) a.fresh = 0;
    },
    configure: async (c: CheckConfig) => void m.configs.push(c),
    results: async () => structuredClone(m.state),
    seen: async (key: string) => {
      const s = m.state.stories?.[key];
      if (s) s.fresh = 0;
    },
    runNow: async () => structuredClone(m.state),
    takeLaunchRoute: async () => {
      const r = m.route;
      m.route = null;
      return r;
    },
    askNotifications: async () => undefined,
  };
  return m;
}

let checks: Checks | null = null;

export function nativeChecks(): Checks {
  if (!checks) checks = Capacitor.isNativePlatform() ? phoneChecks() : memoryChecks();
  return checks;
}

export function setChecksForTest(c: Checks | null): void {
  checks = c;
}
