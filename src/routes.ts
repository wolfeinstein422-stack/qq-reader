// Which page of the app is open, read from the address (the part after #).
import { tabFromHash, type TabId } from './tabs';

export type Route =
  | { kind: 'tab'; tab: TabId }
  | { kind: 'forum'; id: string; page: number }
  | { kind: 'thread'; id: string; page: number; post?: string; latest?: boolean }
  | { kind: 'post'; post: string }
  /** t: kind of search, w: words to start with, s: what was searched, r: QQ result list address */
  | { kind: 'search'; t?: string; w?: string; s?: string; r?: string };

const ID = String.raw`[A-Za-z0-9_%-]*\.?\d+`;

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#\/?/, '').split('?')[0] ?? '';
  let m = new RegExp(`^forums/(${ID})(?:/page-(\\d+))?/?$`).exec(path);
  if (m) return { kind: 'forum', id: m[1]!, page: Math.max(1, Number(m[2] ?? 1)) };
  m = new RegExp(`^threads/(${ID})(?:/(?:page-(\\d+)|post-(\\d+)|(latest)))?/?$`).exec(path);
  if (m) {
    const r: Route = { kind: 'thread', id: m[1]!, page: Math.max(1, Number(m[2] ?? 1)) };
    if (m[3]) r.post = m[3];
    if (m[4]) r.latest = true;
    return r;
  }
  m = /^posts\/(\d+)\/?$/.exec(path);
  if (m) return { kind: 'post', post: m[1]! };
  if (path === 'search' || path === 'search/') {
    const q = new URLSearchParams(hash.split('?').slice(1).join('?'));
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
export function qqPathFor(r: Exclude<Route, { kind: 'tab' } | { kind: 'search' }>): string {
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

/** App address of the search page. */
export function searchHash(p: { t?: string; w?: string; s?: string; r?: string } = {}): string {
  const q = new URLSearchParams();
  for (const k of ['t', 'w', 's', 'r'] as const) if (p[k]) q.set(k, p[k]!);
  const qs = q.toString();
  return `#/search${qs ? `?${qs}` : ''}`;
}

/** Which bottom-menu button lights up for this page. */
export function tabForRoute(r: Route): TabId {
  return r.kind === 'tab' ? r.tab : 'forums';
}
