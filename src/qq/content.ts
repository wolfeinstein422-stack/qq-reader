// Turns a QQ post into a small, safe description of its text: words, bold,
// italics, quotes, spoilers, lists, checked links and pictures. Everything
// else (scripts, buttons, styles, forms, frames) is dropped, so nothing from
// QQ can ever run in the app.
import { appRouteForQQ, safeExternalUrl, safeImageUrl } from './site';

export type CNode =
  | string
  | { t: 'br' }
  | { t: 'hr' }
  | { t: 'b' | 'i' | 'u' | 's' | 'p' | 'div' | 'ul' | 'ol' | 'li' | 'h' | 'sub' | 'sup' | 'pre' | 'center' | 'right'; c: CNode[] }
  | { t: 'a'; href: string; route?: string; c: CNode[] }
  | { t: 'img'; src: string; alt: string; smilie?: boolean }
  | { t: 'quote'; by: string; c: CNode[] }
  | { t: 'spoiler'; title: string; c: CNode[] }
  | { t: 'ispoiler'; c: CNode[] }
  | { t: 'media'; href: string };

export type Content = CNode[];

const DROP = new Set([
  'script', 'style', 'noscript', 'button', 'form', 'input', 'select', 'textarea', 'option',
  'svg', 'template', 'link', 'meta', 'object', 'embed', 'audio', 'video', 'canvas', 'head', 'title', 'frame', 'frameset',
]);
const DROP_CLASSES = ['bbCodeBlock-expandLink', 'bbCodeBlock-shrinkLink', 'js-extraPhrases', 'bbCodeBlock-title', 'u-srOnly'];

const SIMPLE: Record<string, string> = {
  b: 'b', strong: 'b', i: 'i', em: 'i', cite: 'i', u: 'u', ins: 'u', s: 's', strike: 's', del: 's',
  p: 'p', ul: 'ul', ol: 'ol', li: 'li', h1: 'h', h2: 'h', h3: 'h', h4: 'h', h5: 'h', h6: 'h',
  sub: 'sub', sup: 'sup', table: 'div', tbody: 'div', thead: 'div', tr: 'p', dl: 'div', dt: 'b', dd: 'div',
};

const MAX_DEPTH = 40;

function hasClass(el: Element, ...names: string[]) {
  return names.some((n) => el.classList.contains(n));
}

function pushText(out: CNode[], s: string) {
  if (!s) return;
  const last = out[out.length - 1];
  if (typeof last === 'string') out[out.length - 1] = last + s;
  else out.push(s);
}

function children(el: Element, depth: number): CNode[] {
  const out: CNode[] = [];
  for (const n of el.childNodes) walk(n, out, depth + 1);
  return out;
}

function walk(n: Node, out: CNode[], depth: number): void {
  if (n.nodeType === 3) {
    pushText(out, (n.nodeValue ?? '').replace(/[\t\n\r ]+/g, ' '));
    return;
  }
  if (n.nodeType !== 1) return;
  const el = n as Element;
  const tag = el.tagName.toLowerCase();
  if (DROP.has(tag) || hasClass(el, ...DROP_CLASSES)) return;
  if (depth > MAX_DEPTH) {
    pushText(out, (el.textContent ?? '').replace(/\s+/g, ' '));
    return;
  }

  // Quotes: "Name said:" box.
  if (tag === 'blockquote' || hasClass(el, 'bbCodeBlock--quote')) {
    const inner = el.querySelector(':scope .bbCodeBlock-expandContent') ?? el.querySelector(':scope > .bbCodeBlock-content') ?? el;
    out.push({ t: 'quote', by: (el.getAttribute('data-quote') ?? '').trim(), c: children(inner, depth) });
    return;
  }
  // Spoilers: folded until tapped.
  if (hasClass(el, 'bbCodeSpoiler')) {
    const title = (el.querySelector('.bbCodeSpoiler-button-title')?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const inner = el.querySelector('.bbCodeSpoiler-content .bbCodeBlock-content') ?? el.querySelector('.bbCodeSpoiler-content');
    out.push({ t: 'spoiler', title, c: inner ? children(inner, depth) : [] });
    return;
  }
  if (hasClass(el, 'bbCodeInlineSpoiler')) {
    out.push({ t: 'ispoiler', c: children(el, depth) });
    return;
  }
  if (hasClass(el, 'bbCodeBlock--code')) {
    const code = el.querySelector('code, pre') ?? el;
    out.push({ t: 'pre', c: [(code.textContent ?? '').trim()] });
    return;
  }
  // Embedded videos etc.: shown as a link to open outside the app.
  if (tag === 'iframe' || hasClass(el, 'bbMediaWrapper', 'bbMediaJustifier') || el.hasAttribute('data-s9e-mediaembed')) {
    const frame = tag === 'iframe' ? el : el.querySelector('iframe');
    const href = safeExternalUrl(frame?.getAttribute('src') ?? el.getAttribute('data-s9e-mediaembed-src'));
    if (href) out.push({ t: 'media', href });
    return;
  }
  if (tag === 'img') {
    const smilie = hasClass(el, 'smilie');
    const alt = (el.getAttribute('alt') ?? '').trim();
    if (smilie && hasClass(el, 'smilie--emoji') && alt) return pushText(out, alt);
    const src = safeImageUrl(el.getAttribute('data-src')) ?? safeImageUrl(el.getAttribute('src'));
    if (src) out.push(smilie ? { t: 'img', src, alt, smilie: true } : { t: 'img', src, alt });
    else if (smilie && alt) pushText(out, alt);
    return;
  }
  if (tag === 'pre') {
    const t = (el.textContent ?? '').replace(/^\n+|\s+$/g, '');
    if (t) out.push({ t: 'pre', c: [t] });
    return;
  }
  if (tag === 'br') return void out.push({ t: 'br' });
  if (tag === 'hr') return void out.push({ t: 'hr' });
  if (tag === 'a') {
    const c = children(el, depth);
    const raw = el.getAttribute('href');
    const route = appRouteForQQ(raw);
    const href = safeExternalUrl(raw);
    if (href && c.length) out.push(route ? { t: 'a', href, route, c } : { t: 'a', href, c });
    else out.push(...c);
    return;
  }
  const simple = SIMPLE[tag];
  if (simple) {
    const c = children(el, depth);
    if (c.length) out.push({ t: simple, c } as CNode);
    return;
  }
  if (tag === 'td' || tag === 'th') {
    const c = children(el, depth);
    if (c.length) out.push(...c, ' ');
    return;
  }
  // div/span and anything unknown: keep what's inside; keep centring.
  const align = /text-align:\s*(center|right)/i.exec(el.getAttribute('style') ?? '')?.[1]?.toLowerCase();
  const c = children(el, depth);
  if (!c.length) return;
  if (align === 'center' || align === 'right') out.push({ t: align, c });
  else if (tag === 'div') out.push({ t: 'div', c });
  else for (const x of c) typeof x === 'string' ? pushText(out, x) : out.push(x);
}

export function cleanContent(el: Element): Content {
  const out = children(el, 0);
  // Trim leading/trailing spaces.
  if (typeof out[0] === 'string') out[0] = out[0].replace(/^\s+/, '');
  const last = out.length - 1;
  if (typeof out[last] === 'string') out[last] = (out[last] as string).replace(/\s+$/, '');
  return out.filter((x) => x !== '');
}

/** Plain words of some content (for tests and short previews). */
export function plainText(c: Content): string {
  let s = '';
  const go = (nodes: CNode[]) => {
    for (const n of nodes) {
      if (typeof n === 'string') s += n;
      else if (n.t === 'br' || n.t === 'hr') s += '\n';
      else if (n.t === 'img') s += n.smilie ? n.alt : '';
      else if (n.t === 'media') s += '';
      else go(n.c);
    }
  };
  go(c);
  return s;
}
