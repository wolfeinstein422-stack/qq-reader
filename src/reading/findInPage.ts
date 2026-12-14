// Word search inside the open chapter or thread page (step 2.4).
// Matches ignore capitals and may be part of a word ("run" finds "running").
// Matches are lit up with the browser's highlight feature, which paints over
// the text without changing the page, so even a very long chapter isn't redrawn.
import { nodeAt, textMap, type TextMap } from './textPos';

/** Where a match sits: on show, in a folded spoiler (opens when jumped to), or in a spoiler set to hidden. */
export type Place = 'shown' | 'folded' | 'hidden';

export interface Match {
  start: number;
  end: number;
  place: Place;
}

/** Fewer letters than this find too much to be useful. */
export const MIN_LETTERS = 2;
/** More matches than this are counted as "2000+" and only these are lit up. */
export const MAX_MATCHES = 2000;

/** Lower-case letter by letter, keeping every position where it was. */
export function fold(s: string): string {
  let out = '';
  for (const ch of s) {
    const l = ch.toLowerCase();
    out += l.length === ch.length ? l : ch;
  }
  return out;
}

/** Where the text at this position sits (see Place). */
export function placeOf(map: TextMap, offset: number, root: Element): Place {
  const at = nodeAt(map, offset);
  let el = at?.node.parentElement ?? null;
  let place: Place = 'shown';
  for (; el && el !== root; el = el.parentElement) {
    if ((el.classList.contains('c-spoiler') || el.classList.contains('ispoiler')) && el.hasAttribute('hidden')) return 'hidden';
    if (el.tagName === 'DETAILS' && !(el as HTMLDetailsElement).open) place = 'folded';
    if (el.classList.contains('ispoiler') && !el.classList.contains('shown')) place = 'folded';
  }
  return place;
}

export interface Found {
  map: TextMap;
  /** Matches that can be jumped to, in reading order. */
  matches: Match[];
  /** Matches inside spoilers set to hidden (counted, never shown). */
  hidden: number;
  /** True if there were more than MAX_MATCHES. */
  more: boolean;
}

export function findAll(root: Element, query: string): Found {
  const map = textMap(root);
  const q = fold(query.trim());
  const empty = { map, matches: [], hidden: 0, more: false };
  if ([...q].length < MIN_LETTERS) return empty;
  const text = fold(map.text);
  const matches: Match[] = [];
  let hidden = 0;
  let more = false;
  for (let i = text.indexOf(q); i >= 0; i = text.indexOf(q, i + q.length)) {
    const place = placeOf(map, i, root);
    if (place === 'hidden') {
      hidden++;
      continue;
    }
    if (matches.length >= MAX_MATCHES) {
      more = true;
      break;
    }
    matches.push({ start: i, end: i + q.length, place });
  }
  return { map, matches, hidden, more };
}

/** Opens the folded spoilers around a match so it can be seen. */
export function openAround(map: TextMap, m: Match, root: Element): void {
  const at = nodeAt(map, m.start);
  for (let el = at?.node.parentElement ?? null; el && el !== root; el = el.parentElement) {
    if (el.tagName === 'DETAILS' && !(el as HTMLDetailsElement).open) (el as HTMLDetailsElement).open = true;
    if (el.classList.contains('ispoiler') && !el.classList.contains('shown')) (el as HTMLElement).click();
  }
  m.place = 'shown';
}

// ---------- Lighting up matches ----------

const ALL = 'qq-find';
const CURRENT = 'qq-find-current';

interface Highlights {
  set(name: string, h: unknown): void;
  delete(name: string): void;
}

function highlights(): { reg: Highlights; make: (...r: Range[]) => unknown } | null {
  const css = (globalThis as { CSS?: { highlights?: Highlights } }).CSS;
  const H = (globalThis as { Highlight?: new (...r: Range[]) => unknown }).Highlight;
  if (!css?.highlights || !H) return null;
  return { reg: css.highlights, make: (...r) => new H(...r) };
}

/** True if this phone can light up matches (Android's web view since 2022 can). */
export const canHighlight = (): boolean => highlights() !== null;

export function paint(ranges: Range[], current: Range | null): void {
  const h = highlights();
  if (!h) return;
  h.reg.set(ALL, h.make(...ranges));
  if (current) h.reg.set(CURRENT, h.make(current));
  else h.reg.delete(CURRENT);
}

export function unpaint(): void {
  const h = highlights();
  if (!h) return;
  h.reg.delete(ALL);
  h.reg.delete(CURRENT);
}
