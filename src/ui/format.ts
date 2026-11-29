// Small helpers for showing dates and names.
import type { When } from '../qq/parse';

/** "5 min ago", "3 h ago", otherwise QQ's date ("Nov 10, 2026"). */
export function timeLabel(w: When | undefined, nowMs = Date.now()): string {
  if (!w) return '';
  if (!w.time) return w.label;
  const secs = Math.floor(nowMs / 1000) - w.time;
  if (secs < 0) return w.label;
  if (secs < 60) return 'just now';
  if (secs < 3600) return `${Math.floor(secs / 60)} min ago`;
  if (secs < 86400) return `${Math.floor(secs / 3600)} h ago`;
  return w.label;
}

/** Up to two letters for the circle shown instead of a profile picture. */
export function initials(name: string): string {
  const words = name.trim().split(/[\s_.-]+/).filter(Boolean);
  if (!words.length) return '?';
  const letters = words.length > 1 ? words[0]![0]! + words[1]![0]! : [...words[0]!].slice(0, 2).join('');
  return letters.toUpperCase();
}

/** A steady colour per name, so the same person always gets the same circle. */
export function nameHue(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) % 360;
  return h;
}
