// Reading settings (text size, font, line spacing), kept on the phone only.
// They are applied as page-wide style values, so changing one never redraws
// the chapter itself: the phone just rewraps the text.
import { useEffect, useState } from 'preact/hooks';

export type FontId = 'sans' | 'serif' | 'mono';
export type SpacingId = 'tight' | 'normal' | 'loose';
export type SpoilerMode = 'folded' | 'open' | 'hidden';
export type AccentId = 'teal' | 'blue' | 'purple' | 'pink' | 'amber' | 'green';
export type MarginId = 'narrow' | 'normal' | 'wide';
export type PictureMode = 'show' | 'tap';

export interface Settings {
  /** Text size in pixels. */
  size: number;
  font: FontId;
  spacing: SpacingId;
  /** Spoilers: folded until tapped (as QQ), always open, or not shown at all. */
  spoilers: SpoilerMode;
  /** Pictures in posts: shown, or a "tap to show" line in their place. */
  pictures: PictureMode;
  /** Keep the bottom menu on screen while reading a chapter or thread. */
  alwaysMenu: boolean;
  /** Leave tags out of thread lists. */
  hideTags: boolean;
  /** Keep the screen on while a chapter or thread is open. */
  keepAwake: boolean;
  /** Volume buttons turn the page while reading. */
  volumeKeys: boolean;
  /** Order of the Library list. */
  librarySort: 'read' | 'new' | 'title';
  /** Highlight colour, background and side margins. */
  accent: AccentId;
  black: boolean;
  margins: MarginId;
}

export const MIN_SIZE = 12;
export const MAX_SIZE = 30;
export const DEFAULTS: Settings = { size: 16, font: 'sans', spacing: 'normal', spoilers: 'folded', pictures: 'show', alwaysMenu: false, hideTags: false, keepAwake: true, volumeKeys: false, librarySort: 'read', accent: 'teal', black: false, margins: 'normal' };
export const ACCENTS: { id: AccentId; label: string; css: string }[] = [
  { id: 'teal', label: 'Teal', css: '#2dd4bf' },
  { id: 'blue', label: 'Blue', css: '#60a5fa' },
  { id: 'purple', label: 'Purple', css: '#a78bfa' },
  { id: 'pink', label: 'Pink', css: '#f472b6' },
  { id: 'amber', label: 'Amber', css: '#fbbf24' },
  { id: 'green', label: 'Green', css: '#4ade80' },
];
/** Space on each side of chapters and posts, in pixels. */
export const MARGINS: { id: MarginId; label: string; value: number }[] = [
  { id: 'narrow', label: 'Narrow', value: 8 },
  { id: 'normal', label: 'Normal', value: 16 },
  { id: 'wide', label: 'Wide', value: 32 },
];
export const SPOILER_MODES: { id: SpoilerMode; label: string }[] = [
  { id: 'folded', label: 'Folded' },
  { id: 'open', label: 'Open' },
  { id: 'hidden', label: 'Hidden' },
];

export const FONTS: { id: FontId; label: string; css: string }[] = [
  { id: 'sans', label: 'Sans', css: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
  { id: 'serif', label: 'Serif', css: "'Noto Serif', 'Droid Serif', Georgia, serif" },
  { id: 'mono', label: 'Mono', css: "'Roboto Mono', 'Droid Sans Mono', ui-monospace, monospace" },
];
export const SPACINGS: { id: SpacingId; label: string; value: number }[] = [
  { id: 'tight', label: 'Tight', value: 1.4 },
  { id: 'normal', label: 'Normal', value: 1.65 },
  { id: 'loose', label: 'Loose', value: 1.95 },
];

/** Sent just before the text is about to rewrap (so the reader can note the line at the top) and just after. */
export const TEXT_WILL_CHANGE = 'qq-text-will-change';
export const TEXT_CHANGED = 'qq-text-changed';

const KEY = 'qq.settings';
const listeners = new Set<(s: Settings) => void>();

/** Anything stored that isn't a known value falls back to the default (old or damaged data never breaks the app). */
export function clean(v: unknown): Settings {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const size = typeof o.size === 'number' && Number.isFinite(o.size) ? Math.round(Math.min(MAX_SIZE, Math.max(MIN_SIZE, o.size))) : DEFAULTS.size;
  const font = FONTS.some((f) => f.id === o.font) ? (o.font as FontId) : DEFAULTS.font;
  const spacing = SPACINGS.some((s) => s.id === o.spacing) ? (o.spacing as SpacingId) : DEFAULTS.spacing;
  const spoilers = SPOILER_MODES.some((x) => x.id === o.spoilers) ? (o.spoilers as SpoilerMode) : DEFAULTS.spoilers;
  const pictures = o.pictures === 'tap' ? 'tap' : 'show';
  const alwaysMenu = o.alwaysMenu === true;
  const hideTags = o.hideTags === true;
  const keepAwake = o.keepAwake !== false;
  const librarySort = o.librarySort === 'new' || o.librarySort === 'title' ? o.librarySort : 'read';
  const accent = ACCENTS.some((x) => x.id === o.accent) ? (o.accent as AccentId) : DEFAULTS.accent;
  const margins = MARGINS.some((x) => x.id === o.margins) ? (o.margins as MarginId) : DEFAULTS.margins;
  return { size, font, spacing, spoilers, pictures, alwaysMenu, hideTags, keepAwake, volumeKeys: o.volumeKeys === true, librarySort, accent, black: o.black === true, margins };
}

let current: Settings | null = null;
/** Goes up each time the text could wrap differently (size, font, spacing, spoilers, pictures, margins). */
let version = 0;
export function textVersion(): number {
  return version;
}

export function getSettings(): Settings {
  if (!current) {
    try {
      current = clean(JSON.parse(localStorage.getItem(KEY) ?? '{}'));
    } catch {
      current = { ...DEFAULTS };
    }
  }
  return current;
}

/** Puts the settings on the page. */
export function applySettings(s: Settings = getSettings()): void {
  const st = document.documentElement.style;
  st.setProperty('--read-size', `${s.size}px`);
  st.setProperty('--read-font', FONTS.find((f) => f.id === s.font)!.css);
  const accent = ACCENTS.find((x) => x.id === s.accent)!.css;
  st.setProperty('--accent', accent);
  st.setProperty('--accent-soft', `${accent}24`);
  st.setProperty('--accent-line', `${accent}73`);
  st.setProperty('--accent-faint', `${accent}0a`);
  st.setProperty('--read-margin', `${MARGINS.find((x) => x.id === s.margins)!.value}px`);
  document.documentElement.classList.toggle('black', s.black);
  st.setProperty('--read-spacing', String(SPACINGS.find((x) => x.id === s.spacing)!.value));
}

export function setSettings(change: Partial<Settings>): Settings {
  const old = getSettings();
  const next = clean({ ...old, ...change });
  const same = (k: keyof Settings) => next[k] === old[k];
  if ((Object.keys(next) as (keyof Settings)[]).every(same)) return old;
  // Only these change how the text wraps; the reader keeps its line for them.
  const rewraps = !(['size', 'font', 'spacing', 'spoilers', 'pictures', 'margins'] as const).every(same);
  if (rewraps) {
    version++;
    window.dispatchEvent(new Event(TEXT_WILL_CHANGE));
  }
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked: the change still works until the app closes */
  }
  applySettings(next);
  for (const l of listeners) l(next);
  // Note: Preact redraws the spoiler and picture pieces a moment later; the
  // reader's "put the line back" keeps aiming for a few frames, which covers it.
  if (rewraps) window.dispatchEvent(new Event(TEXT_CHANGED));
  return next;
}

/** For tests: forget the copy kept in memory. */
export function resetSettingsForTest(): void {
  current = null;
}

/** One setting only: the caller redraws only when that one changes. */
export function useSetting<K extends keyof Settings>(key: K): Settings[K] {
  const [v, setV] = useState(() => getSettings()[key]);
  useEffect(() => {
    const l = (s: Settings) => setV(() => s[key]);
    listeners.add(l);
    l(getSettings()); // changed between drawing and listening
    return () => void listeners.delete(l);
  }, [key]);
  return v;
}

export function useSettings(): Settings {
  const [s, setS] = useState(getSettings);
  useEffect(() => {
    listeners.add(setS);
    return () => void listeners.delete(setS);
  }, []);
  return s;
}
