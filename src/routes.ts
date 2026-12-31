// Which page of the app is open, read from the address (the part after #).
import { tabFromHash, type TabId } from './tabs';

export type Route =
  | { kind: 'tab'; tab: TabId }
  | { kind: 'forum'; id: string; page: number }
  /** posts: asked for a numbered page of posts, so a story doesn't open on its overview. */
  | { kind: 'thread'; id: string; page: number; post?: string; latest?: boolean; posts?: boolean }
  /** Threads of one forum section that carry a tag. f: other filters on, as QQ writes them. */
  | { kind: 'tag'; id: string; tag: string; page: number; f?: string }
  | { kind: 'post'; post: string }
  /** A story's chapter list. group: QQ's chapter group (1 = main chapters). */
  | { kind: 'chapters'; id: string; group: number; page: number }
  /** One chapter. r: QQ reader page that should hold it; t: thread page that holds it; o: spot in its text to open at; flow: Reader mode (the next chapters follow on). */
  | { kind: 'read'; id: string; post: string; group: number; r?: number; t?: number; o?: number; flow?: boolean }
  /** A story's bookmarks. */
  | { kind: 'bookmarks'; id: string }
  /** Search inside a whole saved story. q: words to start with. */
  | { kind: 'storysearch'; id: string; q?: string }
  /** Authors the owner follows. */
  | { kind: 'authors' }
  /** The reading log. */
  | { kind: 'log' }
  /** t: kind of search, w: words to start with, s: what was searched, r: QQ result list address */
  | { kind: 'search'; t?: string; w?: string; s?: string; r?: string }
  /** The Settings page. */
  | { kind: 'settings' }
  /** The member's watched threads on QQ (Library tab). */
  | { kind: 'watched'; page: number }
  /** A member's profile, or one of its lists. r: QQ result list address (further pages of a list). */
  | { kind: 'member'; id: string; view: MemberView; r?: string };

export type MemberView = 'home' | 'threads' | 'posts' | 'about';

const ID = String.raw`[A-Za-z0-9_%-]*\.?\d+`;

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').split('?')[0] ?? '';
  const q = new URLSearchParams(hash.split('?').slice(1).join('?'));
  const num = (k: string) => {
    const n = Number(q.get(k));
    return Number.isInteger(n) && n >= 1 ? n : undefined;
  };
  let m = new RegExp(`^threads/(${ID})/chapters/?$`).exec(path);
  if (m) return { kind: 'chapters', id: m[1]!, group: num('g') ?? 1, page: num('p') ?? 1 };
  m = new RegExp(`^threads/(${ID})/read/(\\d+)/?$`).exec(path);
  if (m) {
    const r: Route = { kind: 'read', id: m[1]!, post: m[2]!, group: num('g') ?? 1 };
    if (num('r')) r.r = num('r');
    if (num('t')) r.t = num('t');
    const o = Number(q.get('o'));
    if (q.has('o') && Number.isInteger(o) && o >= 0) r.o = o;
    if (q.get('m') === 'all') r.flow = true;
    return r;
  }
  m = new RegExp(`^threads/(${ID})/bookmarks/?$`).exec(path);
  if (m) return { kind: 'bookmarks', id: m[1]! };
  m = new RegExp(`^forums/(${ID})/tagged/?$`).exec(path);
  if (m && q.get('tag')) return { kind: 'tag', id: m[1]!, tag: q.get('tag')!, page: num('p') ?? 1, ...(q.get('f') ? { f: q.get('f')! } : {}) };
  m = new RegExp(`^forums/(${ID})(?:/page-(\\d+))?/?$`).exec(path);
  if (m) return { kind: 'forum', id: m[1]!, page: Math.max(1, Number(m[2] ?? 1)) };
  m = new RegExp(`^threads/(${ID})(?:/(?:page-(\\d+)|post-(\\d+)|(latest)))?/?$`).exec(path);
  if (m) {
    const r: Route = { kind: 'thread', id: m[1]!, page: Math.max(1, Number(m[2] ?? 1)) };
    if (m[2]) r.posts = true;
    if (m[3]) r.post = m[3];
    if (m[4]) r.latest = true;
    return r;
  }
  m = /^posts\/(\d+)\/?$/.exec(path);
  if (m) return { kind: 'post', post: m[1]! };
  m = new RegExp(`^members/(${ID})(?:/(threads|posts|about))?/?$`).exec(path);
  if (m) {
    const r: Route = { kind: 'member', id: m[1]!, view: (m[2] as MemberView | undefined) ?? 'home' };
    const list = q.get('r');
    if (list) r.r = list;
    return r;
  }
  m = new RegExp(`^threads/(${ID})/search/?$`).exec(path);
  if (m) return { kind: 'storysearch', id: m[1]!, ...(q.get('q') ? { q: q.get('q')! } : {}) };
  if (path === 'authors') return { kind: 'authors' };
  if (path === 'log') return { kind: 'log' };
  if (path === 'settings' || path === 'settings/') return { kind: 'settings' };
  m = /^library\/watched(?:\/page-(\d+))?\/?$/.exec(path);
  if (m) return { kind: 'watched', page: Math.max(1, Number(m[1] ?? 1)) };
  if (path === 'search' || path === 'search/') {
    const r: Route = { kind: 'search' };
    for (const k of ['t', 'w', 's', 'r'] as const) {
      const v = q.get(k);
      if (v !== null) r[k] = v;
    }
    return r;
  }
  return { kind: 'tab', tab: tabFromHash(hash) };
}

/** The QQ address to load for a forum, thread or post page. */
export function qqPathFor(r: Extract<Route, { kind: 'forum' | 'thread' | 'post' }>): string {
  if (r.kind === 'forum') return `/forums/${r.id}/${r.page > 1 ? `page-${r.page}` : ''}`;
  if (r.kind === 'post') return `/posts/${r.post}/`;
  if (r.post) return `/threads/${r.id}/post-${r.post}`;
  if (r.latest) return `/threads/${r.id}/latest`;
  return `/threads/${r.id}/${r.page > 1 ? `page-${r.page}` : ''}`;
}

export function forumHash(id: string, page = 1): string {
  return `#/forums/${id}${page > 1 ? `/page-${page}` : ''}`;
}

export function threadHash(id: string, page = 1): string {
  return `#/threads/${id}${page > 1 ? `/page-${page}` : ''}`;
}

/** App address of a numbered page of a thread's posts (page 1 too, so a story's posts open rather than its overview). */
export function postsHash(id: string, page = 1): string {
  return `#/threads/${id}/page-${page}`;
}

/** App address of the threads in a forum section that carry a tag. */
export function tagHash(forum: string, tag: string, page = 1, f = ''): string {
  const q = new URLSearchParams({ tag });
  if (page > 1) q.set('p', String(page));
  if (f) q.set('f', f);
  return `#/forums/${forum}/tagged?${q}`;
}

/** QQ address of the same list (as QQ's own tag links write it). */
export function tagPath(forum: string, tag: string, page = 1, f = ''): string {
  return `/forums/${forum}/${page > 1 ? `page-${page}` : ''}?${new URLSearchParams({ 'tags[0]': tag })}${f ? `&${new URLSearchParams(f)}` : ''}`;
}

/** App address of a story's overview and chapter list. */
export function chaptersHash(id: string, group = 1, page = 1): string {
  const q = new URLSearchParams();
  if (group !== 1) q.set('g', String(group));
  if (page > 1) q.set('p', String(page));
  const qs = q.toString();
  return `#/threads/${id}/chapters${qs ? `?${qs}` : ''}`;
}

/** App address of one chapter. r: reader page that should hold it; t: thread page that holds it; o: spot to open at; flow: Reader mode. */
export function readHash(id: string, post: string, opts: { group?: number; r?: number; t?: number; o?: number; flow?: boolean } = {}): string {
  const q = new URLSearchParams();
  if (opts.group && opts.group !== 1) q.set('g', String(opts.group));
  if (opts.r) q.set('r', String(opts.r));
  else if (opts.t) q.set('t', String(opts.t));
  if (opts.o !== undefined) q.set('o', String(opts.o));
  if (opts.flow) q.set('m', 'all');
  const qs = q.toString();
  return `#/threads/${id}/read/${post}${qs ? `?${qs}` : ''}`;
}

/** App address of a story's bookmarks. */
export function bookmarksHash(id: string): string {
  return `#/threads/${id}/bookmarks`;
}

/** App address of the search page. */
export function searchHash(p: { t?: string; w?: string; s?: string; r?: string } = {}): string {
  const q = new URLSearchParams();
  for (const k of ['t', 'w', 's', 'r'] as const) if (p[k]) q.set(k, p[k]!);
  const qs = q.toString();
  return `#/search${qs ? `?${qs}` : ''}`;
}

/** App address of a member's profile, or one of its lists. */
export function memberHash(id: string, view: MemberView = 'home', r?: string): string {
  return `#/members/${id}${view === 'home' ? '' : `/${view}`}${r ? `?${new URLSearchParams({ r })}` : ''}`;
}

/** App address of the search inside a saved story. */
export function storySearchHash(id: string, q = ''): string {
  return `#/threads/${id}/search${q ? `?${new URLSearchParams({ q })}` : ''}`;
}

export const AUTHORS_HASH = '#/authors';
export const LOG_HASH = '#/log';
export const SETTINGS_HASH = '#/settings';

/** True for an address of a page in this app (from a notification: never trusted blindly). */
export function isRoute(hash: string): boolean {
  if (!/^#\/[A-Za-z0-9_%./?=&-]{0,290}$/.test(hash) || hash.includes('..')) return false;
  const r = parseRoute(hash);
  return r.kind !== 'tab' || hashForTabCheck(hash);
}
const hashForTabCheck = (h: string) => ['#/forums', '#/library', '#/history', '#/account'].includes(h.replace(/\/$/, ''));

export function watchedHash(page = 1): string {
  return page > 1 ? `#/library/watched/page-${page}` : '#/library/watched';
}

/** QQ address of the watched-threads list. unread=0 asks for all of them (QQ may default to unread only). */
export function watchedQQPath(page = 1): string {
  return `/watched/threads/${page > 1 ? `page-${page}` : ''}?unread=0`;
}

/** Which bottom-menu button lights up for this page. */
export function tabForRoute(r: Route): TabId {
  if (r.kind === 'watched') return 'library';
  return r.kind === 'tab' ? r.tab : 'forums';
}
