// Addresses on Questionable Questing and how they map to pages in the app.

export const QQ_ORIGIN = 'https://forum.questionablequesting.com';

/** Turns a QQ link (relative or full) into a full QQ address, or null if it points elsewhere. */
export function qqUrl(href: string | null | undefined): string | null {
  if (!href) return null;
  try {
    const u = new URL(href, QQ_ORIGIN + '/');
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    if (u.hostname !== 'forum.questionablequesting.com' && u.hostname !== 'questionablequesting.com') return null;
    u.protocol = 'https:';
    u.hostname = 'forum.questionablequesting.com';
    return u.toString();
  } catch {
    return null;
  }
}

/** A full web address for any link (for outside links), or null if unsafe (javascript:, data:, …). */
export function safeExternalUrl(href: string | null | undefined): string | null {
  if (!href) return null;
  try {
    const u = new URL(href, QQ_ORIGIN + '/');
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Address of a picture: QQ pictures and https pictures only. */
export function safeImageUrl(src: string | null | undefined): string | null {
  if (!src || src.startsWith('data:')) return null;
  try {
    const u = new URL(src, QQ_ORIGIN + '/');
    return u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

const ID = String.raw`[A-Za-z0-9_%-]*\.?\d+`;

/**
 * The app page (address after #) for a QQ link, or null if the app can't show it.
 * Forums: #/forums/slug.19[/page-2]; threads: #/threads/slug.41752[/page-3|/post-123|/latest]; posts: #/posts/123;
 * members: #/members/name.12[/about];
 * chapter lists: #/threads/slug.41752/chapters[?g=2]; chapters: #/threads/slug.41752/read/123?r=1
 */
export function appRouteForQQ(href: string | null | undefined): string | null {
  const full = qqUrl(href);
  if (!full) return null;
  const u = new URL(full);
  const path = u.pathname;
  /** The post the link points to (…#post-123), if any. It wins over the page number: the app opens the page holding it. */
  const post = /^#post-(\d+)$/.exec(u.hash)?.[1];
  if (post && (path === '/' || path === '')) return `#/posts/${post}`;
  if (path === '/' || path === '/forums/' || path === '') return '#/forums';
  let m = new RegExp(`^/forums/(${ID})/(?:page-(\\d+))?$`).exec(path);
  if (m) return `#/forums/${m[1]}${m[2] && m[2] !== '1' ? `/page-${m[2]}` : ''}`;
  m = new RegExp(`^/threads/(${ID})/(?:(page-\\d+|post-\\d+|latest|unread)/?)?$`).exec(path);
  if (m) {
    const extra = m[2] && m[2] !== 'page-1' ? `/${m[2] === 'unread' ? 'latest' : m[2]}` : '';
    if (post) return `#/threads/${m[1]}/post-${post}`;
    return `#/threads/${m[1]}${extra}`;
  }
  // A story's chapter list, and QQ's reader pages.
  m = new RegExp(`^/threads/(${ID})/threadmarks/?$`).exec(path);
  if (m) {
    const g = Number(u.searchParams.get('threadmark_category'));
    return `#/threads/${m[1]}/chapters${Number.isInteger(g) && g > 1 ? `?g=${g}` : ''}`;
  }
  m = new RegExp(`^/threads/(${ID})/reader/(?:page-(\\d+)/?)?$`).exec(path);
  if (m) {
    if (!post) return `#/threads/${m[1]}/chapters`;
    // Side stories have their own reader pages, which the app doesn't use: it finds the chapter by its post instead.
    const g = Number(u.searchParams.get('threadmark_category'));
    if (u.searchParams.has('threadmark_category')) return `#/threads/${m[1]}/read/${post}${Number.isInteger(g) && g > 1 ? `?g=${g}` : ''}`;
    return `#/threads/${m[1]}/read/${post}?r=${m[2] ?? 1}`;
  }
  m = new RegExp(`^/members/(${ID})(/about)?/?$`).exec(path);
  if (m) return `#/members/${m[1]}${m[2] ?? ''}`;
  m = /^\/posts\/(\d+)\/?$/.exec(path);
  if (m) return `#/posts/${m[1]}`;
  if (path.startsWith('/goto/post')) {
    const id = u.searchParams.get('id');
    if (id && /^\d+$/.test(id)) return `#/posts/${id}`;
  }
  return null;
}
