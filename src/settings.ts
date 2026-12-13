// Reading settings (text size, font, line spacing), kept on the phone only.
// They are applied as page-wide style values, so changing one never redraws
// the chapter itself: the phone just rewraps the text.
import { useEffect, useState } from 'preact/hooks';

export type FontId = 'sans' | 'serif' | 'mono';
export type SpacingId = 'tight' | 'normal' | 'loose';

export interface Settings {
  /** Text size in pixels. */
  size: number;
  font: FontId;
  spacing: SpacingId;
}

export const MIN_SIZE = 12;
export const MAX_SIZE = 30;
export const DEFAULTS: Settings = { size: 16, font: 'sans', spacing: 'normal' };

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
  return { size, font, spacing };
}

let current: Settings | null = null;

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
  st.setProperty('--read-spacing', String(SPACINGS.find((x) => x.id === s.spacing)!.value));
}

export function setSettings(change: Partial<Settings>): Settings {
  const old = getSettings();
  const next = clean({ ...old, ...change });
  if (next.size === old.size && next.font === old.font && next.spacing === old.spacing) return old;
  window.dispatchEvent(new Event(TEXT_WILL_CHANGE));
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked: the change still works until the app closes */
  }
  applySettings(next);
  window.dispatchEvent(new Event(TEXT_CHANGED));
  for (const l of listeners) l(next);
  return next;
}

/** For tests: forget the copy kept in memory. */
export function resetSettingsForTest(): void {
  current = null;
}

export function useSettings(): Settings {
  const [s, setS] = useState(getSettings);
  useEffect(() => {
    listeners.add(setS);
    return () => void listeners.delete(setS);
  }, []);
  return s;
}
