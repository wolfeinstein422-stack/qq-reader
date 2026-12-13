// Positions inside a chapter's text. A spot is a character count into the
// chapter's text (with a line break for each paragraph), so it stays right
// after rotating the phone or changing the text size.

export interface TextMap {
  text: string;
  nodes: Text[];
  /** Where each node starts in `text`. */
  starts: number[];
}

const BLOCK = new Set([
  'P', 'DIV', 'LI', 'UL', 'OL', 'BLOCKQUOTE', 'HR', 'TABLE', 'TR', 'TD', 'TH', 'FIGURE', 'DETAILS', 'SUMMARY',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'PRE', 'ASIDE', 'SECTION',
]);

/** The element the map was made from (where hidden parts stop). */
const roots = new WeakMap<TextMap, Element>();
const commonRoot = (m: TextMap): Node => roots.get(m) ?? m.nodes[0]?.ownerDocument?.body ?? document.body;

export function textMap(root: Element): TextMap {
  let text = '';
  const nodes: Text[] = [];
  const starts: number[] = [];
  const nl = () => {
    if (text && !text.endsWith('\n')) text += '\n';
  };
  const walk = (n: Node) => {
    for (let c = n.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === Node.TEXT_NODE) {
        const t = c as Text;
        nodes.push(t);
        starts.push(text.length);
        text += t.data;
      } else if (c.nodeType === Node.ELEMENT_NODE) {
        const el = c as Element;
        if (el.tagName === 'BR') {
          text += '\n';
          continue;
        }
        if (el.hasAttribute('data-no-text')) continue;
        const block = BLOCK.has(el.tagName);
        if (block) nl();
        walk(el);
        if (block) nl();
      }
    }
  };
  walk(root);
  const map = { text, nodes, starts };
  roots.set(map, root);
  return map;
}

/** The text node holding a position, and how far into it. */
export function nodeAt(m: TextMap, offset: number): { node: Text; local: number } | null {
  if (!m.nodes.length) return null;
  let lo = 0;
  let hi = m.nodes.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (m.starts[mid]! <= offset) lo = mid;
    else hi = mid - 1;
  }
  const node = m.nodes[lo]!;
  return { node, local: Math.max(0, Math.min(node.length, offset - m.starts[lo]!)) };
}

/** Position of a point inside a text node. -1 if the node isn't part of the chapter. */
export function offsetOf(m: TextMap, node: Node, local: number): number {
  const i = m.nodes.indexOf(node as Text);
  if (i >= 0) return m.starts[i]! + Math.min(local, (node as Text).length);
  // An element: the first text inside it.
  const first = node.nodeType === Node.ELEMENT_NODE ? m.nodes.findIndex((t) => node.contains(t)) : -1;
  return first >= 0 ? m.starts[first]! : -1;
}

/** The paragraph (text between line breaks) holding a position. */
export function paragraphAt(m: TextMap, offset: number): { start: number; end: number } {
  const o = Math.max(0, Math.min(m.text.length, offset));
  const start = m.text.lastIndexOf('\n', o - 1) + 1;
  let end = m.text.indexOf('\n', o);
  if (end < 0) end = m.text.length;
  return { start, end };
}

export function rangeOf(m: TextMap, start: number, end: number): Range | null {
  const a = nodeAt(m, start);
  const b = nodeAt(m, end);
  if (!a || !b) return null;
  const r = document.createRange();
  r.setStart(a.node, a.local);
  r.setEnd(b.node, b.local);
  return r;
}

/** The first words of the paragraph holding a position: used to find the spot again if the text changed. */
export function snippetAt(m: TextMap, offset: number): { para: number; snippet: string } {
  const p = paragraphAt(m, offset);
  return { para: p.start, snippet: m.text.slice(p.start, Math.min(p.end, p.start + 160)) };
}

/**
 * Where a saved spot is now. Usually the same number; if the chapter was
 * edited (or a spoiler is shown differently) the saved paragraph is looked up
 * by its first words, nearest to where it was.
 */
export function relocate(m: TextMap, offset: number, para: number, snippet: string): number {
  const into = Math.max(0, offset - para);
  const clamp = (o: number) => Math.max(0, Math.min(m.text.length, o));
  if (!snippet || m.text.startsWith(snippet, para)) return clamp(offset);
  const probe = snippet.slice(0, 60);
  let best = -1;
  for (let i = m.text.indexOf(probe); i >= 0; i = m.text.indexOf(probe, i + 1)) {
    if (best < 0 || Math.abs(i - para) < Math.abs(best - para)) best = i;
  }
  return clamp(best >= 0 ? best + into : offset);
}

function rects(node: Text, a = 0, b = node.length): DOMRectList | DOMRect[] {
  const r = document.createRange();
  r.setStart(node, a);
  r.setEnd(node, b);
  return typeof r.getClientRects === 'function' ? r.getClientRects() : [];
}

const bottomOf = (rs: DOMRectList | DOMRect[]) => {
  let b = -Infinity;
  for (const r of rs) if (r.height || r.width) b = Math.max(b, r.bottom);
  return b;
};

/**
 * For text with no box (inside a folded or hidden spoiler): the outermost
 * element around it that isn't shown, below `root`. Null if the text just has
 * no box of its own (spaces), with everything around it shown.
 */
function hiddenRoot(node: Node, root: Node): Element | null {
  let out: Element | null = null;
  for (let e = node.parentElement; e && e !== root && root.contains(e); e = e.parentElement) {
    if (e.getClientRects().length) break;
    out = e;
  }
  return out;
}

/**
 * Where a node without a box sits on screen: the bottom of the last shown
 * thing before it (e.g. a folded spoiler's title). Keeps positions in order
 * however long the hidden part is.
 */
function bottomBefore(node: Node, root: Node): number {
  for (let n: Node | null = hiddenRoot(node, root) ?? node; n && n !== root; n = n.parentNode) {
    for (let p = n.previousSibling; p; p = p.previousSibling) {
      if (p.nodeType === 3) {
        const b = bottomOf(rects(p as Text));
        if (b > -Infinity) return b;
      } else if (p.nodeType === 1) {
        const b = bottomOf((p as Element).getClientRects());
        if (b > -Infinity) return b;
      }
    }
  }
  return -Infinity;
}

/**
 * The first position whose line is (at least partly) below `y` on screen:
 * the spot at the top of the screen. Searches by halves, so it is quick even
 * in very long chapters.
 */
export function offsetAtY(m: TextMap, y: number): number {
  const n = m.nodes.length;
  if (!n) return 0;
  const root = commonRoot(m);
  // Bottom of a node's last line; a node with no box takes the bottom of what's shown before it,
  // so a long folded or hidden spoiler never breaks the search by halves.
  const nodeBottom = (i: number): number => {
    const b = bottomOf(rects(m.nodes[i]!));
    return b > -Infinity ? b : bottomBefore(m.nodes[i]!, root);
  };
  let lo = 0;
  let hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (nodeBottom(mid) > y) hi = mid;
    else lo = mid + 1;
  }
  if (!(nodeBottom(lo) > y)) return m.starts[lo]!;
  // A node with no box (spaces between line breaks) stands for the next shown one: search inside that.
  for (let j = lo; j < n; j++) {
    if (bottomOf(rects(m.nodes[j]!)) > -Infinity) {
      lo = j;
      break;
    }
    const h = hiddenRoot(m.nodes[j]!, root);
    if (h) while (j + 1 < n && h.contains(m.nodes[j + 1]!)) j++; // skip a hidden part in one go
  }
  const node = m.nodes[lo]!;
  if (bottomOf(rects(node)) === -Infinity) return m.starts[lo]!;
  // Inside the node: the first character whose line ends below y.
  // A space where a line wraps has no box of its own: use the next character that does.
  const charBottom = (i: number): number => {
    for (let j = i; j < node.length && j < i + 40; j++) {
      const bt = bottomOf(rects(node, j, j + 1));
      if (bt > -Infinity) return bt;
    }
    return Infinity;
  };
  let a = 0;
  let b = node.length;
  while (a < b) {
    const mid = (a + b) >> 1;
    if (charBottom(mid) > y) b = mid;
    else a = mid + 1;
  }
  // Landed on the space where the line wraps (it has no box of its own): the line starts after it.
  while (a < node.length && /\s/.test(node.data[a]!)) a++;
  // Start of that line's word, so the number doesn't depend on where a line happens to wrap.
  while (a > 0 && !/\s/.test(node.data[a - 1]!)) a--;
  return m.starts[lo]! + a;
}

/** Top of the line holding a position, on screen; null if nothing from there on is shown. */
export function yOfOffset(m: TextMap, offset: number): number | null {
  const at = nodeAt(m, offset);
  if (!at) return null;
  // Spaces between line breaks and folded or hidden spoilers take no room on
  // screen: look at the next character that does (a hidden part is skipped in one go).
  const root = commonRoot(m);
  let i = m.nodes.indexOf(at.node);
  let local = at.local;
  for (let tries = 0; i < m.nodes.length && tries < 400; i++, local = 0, tries++) {
    const node = m.nodes[i]!;
    const h = bottomOf(rects(node)) > -Infinity ? null : hiddenRoot(node, root);
    if (h) {
      while (i + 1 < m.nodes.length && h.contains(m.nodes[i + 1]!)) i++;
      continue;
    }
    for (let c = local; c < node.length && c < local + 200; c++) {
      if (/\s/.test(node.data[c]!)) continue;
      for (const r of rects(node, c, c + 1)) if (r.height) return r.top;
    }
  }
  return null;
}

/** Moves a position forward past spaces and line breaks, onto the next real text. */
export function skipSpace(m: TextMap, offset: number): number {
  let o = offset;
  while (o < m.text.length && /\s/.test(m.text[o]!)) o++;
  return o < m.text.length ? o : offset;
}
