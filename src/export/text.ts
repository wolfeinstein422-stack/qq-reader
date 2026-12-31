// A chapter's words with the same positions the reader uses (see
// reading/textPos.ts), worked out without drawing the chapter, so a match
// found here opens at the right line there.
import type { CNode, Content } from '../qq/content';
import { fold } from '../reading/findInPage';

const INLINE = new Set(['b', 'i', 'u', 's', 'sub', 'sup', 'a', 'ispoiler']);

function hostOf(href: string) {
  try {
    return new URL(href).hostname.replace(/^www\./, '');
  } catch {
    return 'link';
  }
}

export function contentText(c: Content): string {
  let s = '';
  const nl = () => {
    if (s && !s.endsWith('\n')) s += '\n';
  };
  const block = (f: () => void) => {
    nl();
    f();
    nl();
  };
  const go = (list: CNode[]) => {
    for (const n of list) {
      if (typeof n === 'string') s += n;
      else if (n.t === 'br') s += '\n';
      else if (n.t === 'hr') nl();
      else if (n.t === 'img') continue;
      else if (n.t === 'media') s += `▶ Open video or embed (${hostOf(n.href)})`;
      else if (INLINE.has(n.t)) go(n.c);
      else if (n.t === 'quote')
        block(() => {
          if (n.by) block(() => (s += `${n.by} said:`));
          go(n.c);
        });
      else if (n.t === 'spoiler')
        block(() => {
          block(() => (s += `Spoiler${n.title ? `: ${n.title}` : ''}`));
          block(() => go(n.c));
        });
      else block(() => go(n.c));
    }
  };
  block(() => go(c)); // Content draws its own box around it all
  return s;
}

export interface Hit {
  /** Place in the chapter's text. */
  at: number;
  before: string;
  match: string;
  after: string;
}

const AROUND = 60;
/** Matches in one chapter's text, with the words around each. Capitals don't matter. */
export function hitsIn(text: string, folded: string, query: string, max: number): Hit[] {
  const q = fold(query.trim());
  const out: Hit[] = [];
  if ([...q].length < 2) return out;
  for (let i = folded.indexOf(q); i >= 0 && out.length < max; i = folded.indexOf(q, i + q.length)) {
    const end = i + q.length;
    let a = Math.max(0, i - AROUND);
    let b = Math.min(text.length, end + AROUND);
    // Whole words at both ends.
    if (a > 0) a = Math.min(i, text.slice(a, i).search(/\s/) + a + 1 || i);
    if (b < text.length) b = Math.max(end, text.lastIndexOf(' ', b));
    const tidy = (s: string) => s.replace(/\s+/g, ' ');
    out.push({ at: i, before: (a > 0 ? '…' : '') + tidy(text.slice(a, i)), match: text.slice(i, end), after: tidy(text.slice(end, b)) + (b < text.length ? '…' : '') });
  }
  return out;
}
