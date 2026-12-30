// Stories: QQ's chapter list ("threadmarks") and the pages that show chapters.
// QQ's chapter add-on isn't part of the standard forum software, and this
// workspace can't open QQ, so the list page is read from hand-written pages
// in its layout (tests/fixtures/qq-madeup/threadmarks*.html) plus the real
// chapter rows and post markup in the saved story page. Everything here is
// read defensively: missing parts are left out rather than guessed.
import { idFrom, parseThreadPage, text, when, type Post, type When } from './parse';
import { qqUrl } from './site';

/** QQ's reader pages show this many chapters each (used only as a first guess; see `findChapter`). */
export const READER_PER_PAGE = 10;
/** Chapter group 1 is the story's main chapters. */
export const MAIN_GROUP = 1;

export interface Chapter {
  /** The post that holds the chapter. */
  post: string;
  title: string;
  /** e.g. "3.9k" */
  words?: string;
  when?: When;
  /** QQ marks chapters the logged-in owner hasn't read yet. */
  isNew: boolean;
  /** Sub-chapters are indented (0 = normal). */
  depth: number;
}

export interface ChapterGroup {
  /** QQ's number for the group (1 = main chapters). */
  id: number;
  /** e.g. "Sidestory (1)" */
  label: string;
}

export interface ChapterList {
  id: string;
  title: string;
  author: string;
  /** The author's "name.123", for their profile. */
  member?: string;
  forum?: { id: string; title: string };
  /** Story facts from QQ's header, e.g. Words: 113k (dates as labels). */
  info: { label: string; value: string; when?: When }[];
  groups: ChapterGroup[];
  /** QQ's "Statistics" line and who wrote how many chapters. */
  stats?: { label: string; rows: { name: string; total: string }[] };
  group: number;
  chapters: Chapter[];
  page: number;
  pages: number;
  /** QQ address of another page of this list. */
  pagePath: (page: number) => string;
}

/** The chapter rows inside any part of a QQ page (the list page, or the box on a story's first page). */
export function chapterRows(root: ParentNode): Chapter[] {
  const out: Chapter[] = [];
  for (const row of root.querySelectorAll('.structItem--threadmark')) {
    if (row.classList.contains('structItem--threadmark-filler')) continue;
    const link = row.querySelector('.structItem-title a[data-tp-primary], .structItem-title a');
    const post = postIdOf(link);
    if (!link || !post || out.some((c) => c.post === post)) continue;
    let words: string | undefined;
    for (const dl of row.querySelectorAll('.structItem-cell--meta dl')) {
      if (text(dl.querySelector('dt')) === 'Words') words = text(dl.querySelector('dd')) || undefined;
    }
    const depth = Number(/threadmark_depth(\d+)/.exec(row.querySelector('[class*="threadmark_depth"]')?.className ?? '')?.[1] ?? 0);
    out.push({
      post,
      title: text(link) || 'Chapter',
      words,
      when: when(row.querySelector('.structItem-cell--latest')),
      isNew: row.classList.contains('is-unread') || !!row.querySelector('.message-newIndicator'),
      depth: Math.min(depth, 4),
    });
  }
  return out;
}

/** The post number a chapter link points to (…/post-123, #post-123 or /posts/123/…). */
export function postIdOf(link: Element | null | undefined): string | null {
  if (!link) return null;
  for (const attr of ['href', 'data-preview-url']) {
    const v = link.getAttribute(attr) ?? '';
    const m = /(?:\/post-|#post-|\/posts\/)(\d+)/.exec(v);
    if (m) return m[1]!;
  }
  return null;
}

const groupOf = (href: string | null | undefined): number | null => {
  const url = qqUrl(href);
  const n = url ? Number(new URL(url).searchParams.get('threadmark_category')) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
};

/** Reads QQ's chapter list page (`/threads/x.1/threadmarks`). */
export function parseChapterList(doc: Document, pageUrl: string, wantedGroup = MAIN_GROUP): ChapterList {
  const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? pageUrl;
  const id = idFrom(canonical, 'threads') ?? idFrom(pageUrl, 'threads') ?? '';
  const header = doc.querySelector('.threadmarkListingHeader');
  const title =
    text(header?.querySelector('.threadmarkListingHeader-title')) ||
    text(doc.querySelector('.p-title-value')).replace(/^Threadmarks for:\s*/i, '');
  const author = text(header?.querySelector('.username')) || text(doc.querySelector('.p-description .username'));

  const by = header?.querySelector('a.username') ?? doc.querySelector('.p-description a.username');
  const member = idFrom(by?.getAttribute('href'), 'members') ?? undefined;

  const info: ChapterList['info'] = [];
  for (const dl of header?.querySelectorAll('dl') ?? []) {
    const label = text(dl.querySelector('dt'));
    const dd = dl.querySelector('dd');
    if (!label || !dd) continue;
    const w = when(dd);
    info.push({ label, value: w?.label || text(dd), when: w });
  }

  const groups: ChapterGroup[] = [];
  let active: number | null = null;
  for (const a of doc.querySelectorAll('.tabs a[href*="/threadmarks"], .tabs-tab[href*="/threadmarks"]')) {
    // The main tab's address may carry no group number (seen on the real story page).
    const href = a.getAttribute('href') ?? '';
    const g = groupOf(href) ?? (/\/threadmarks\/?$/.test(href) ? MAIN_GROUP : null);
    if (!g || groups.some((x) => x.id === g)) continue;
    groups.push({ id: g, label: text(a) || `Group ${g}` });
    if (a.classList.contains('is-active')) active = g;
  }
  const group = active ?? groupOf(pageUrl) ?? wantedGroup;

  const crumbs = [...doc.querySelectorAll('.p-breadcrumbs a[href*="/forums/"]')];
  const last = crumbs.at(-1);
  const forumId = idFrom(last?.getAttribute('href'), 'forums');

  // Which body holds this group's rows (the page may carry several groups).
  const body = doc.querySelector(`.block-body--threadmarkBody.category-${group}`) ?? doc.querySelector('.block--threadmarks') ?? doc;
  const stats = readStats((body instanceof Element && body.closest('[role="tabpanel"]')) || doc);
  const { page, pages, pagePath } = listPaging(doc, id, group);
  return { id, title, author, member, forum: forumId ? { id: forumId, title: text(last) } : undefined, info, groups, stats, group, chapters: chapterRows(body), page, pages, pagePath };
}

function readStats(root: ParentNode): ChapterList['stats'] {
  const label = [...root.querySelectorAll('.block-formSectionHeader')].map(text).find((t) => /^Statistics\b/i.test(t));
  if (!label) return undefined;
  const rows: { name: string; total: string }[] = [];
  for (const tr of root.querySelectorAll('.dataList-row:not(.dataList-row--header)')) {
    const cells = tr.querySelectorAll('.dataList-cell');
    if (cells.length > 1) rows.push({ name: text(cells[0]), total: text(cells[1]) });
  }
  return { label, rows };
}

/** QQ address of a chapter list page. */
export function chapterListPath(threadId: string, group = MAIN_GROUP): string {
  return `/threads/${threadId}/threadmarks${group !== MAIN_GROUP ? `?threadmark_category=${group}` : ''}`;
}

function listPaging(doc: Document, id: string, group: number) {
  const nav = doc.querySelector('.pageNav-main');
  let page = 1;
  let pages = 1;
  // Learn how QQ writes "page N" from one of its own page links.
  let pattern: { href: string; n: number } | null = null;
  for (const a of nav?.querySelectorAll('.pageNav-page a') ?? []) {
    const n = Number(text(a));
    if (!Number.isInteger(n)) continue;
    pages = Math.max(pages, n);
    if (a.closest('.pageNav-page--current')) page = n;
    const href = a.getAttribute('href') ?? '';
    if (n > 1 && !pattern && new RegExp(`(page-|[?&]page=)${n}\\b`).test(href)) pattern = { href, n };
  }
  page = Math.max(1, Number(text(nav?.querySelector('.pageNav-page--current'))) || page);
  const base = chapterListPath(id, group);
  const pagePath = (p: number): string => {
    if (p <= 1) return base;
    if (pattern) {
      const u = new URL(qqUrl(pattern.href)!);
      return u.pathname.replace(`page-${pattern.n}`, `page-${p}`) + u.search.replace(new RegExp(`([?&]page=)${pattern.n}\\b`), `$1${p}`);
    }
    return `${base}${base.includes('?') ? '&' : '?'}page=${p}`;
  };
  return { page, pages: Math.max(pages, page), pagePath };
}

// ---------- One chapter ----------

export interface Neighbour {
  post: string;
  /** Thread page the neighbour is on, if the link says (for loading it without the reader). */
  threadPage?: number;
}

export interface ChapterPost extends Post {
  group?: number;
  prev?: Neighbour;
  next?: Neighbour;
}

export interface ChapterPage {
  id: string;
  /** The story's title. */
  title: string;
  posts: ChapterPost[];
  page: number;
  pages: number;
}

function neighbour(link: Element | null): Neighbour | undefined {
  const post = postIdOf(link);
  if (!post) return undefined;
  const page = /\/page-(\d+)/.exec(link!.getAttribute('href') ?? '')?.[1];
  return { post, threadPage: page ? Number(page) : 1 };
}

/** Reads a page that holds chapters: QQ's reader page, or an ordinary thread page. */
export function parseChapterPage(doc: Document, pageUrl: string): ChapterPage {
  const t = parseThreadPage(doc, pageUrl);
  const posts: ChapterPost[] = t.posts.map((p) => {
    const art = doc.querySelector(`article.message--post[data-content="post-${p.id}"]`);
    const g = /threadmark-category-(\d+)/.exec(art?.className ?? '')?.[1];
    // Only the chapter's own header (not quotes inside the post).
    const head = art?.querySelector('.message-cell--threadmark-header') ?? art;
    return {
      ...p,
      group: g ? Number(g) : undefined,
      prev: neighbour(head?.querySelector('a.threadmark-control--previous') ?? null),
      next: neighbour(head?.querySelector('a.threadmark-control--next') ?? null),
    };
  });
  const title = t.title.replace(/^Reader mode for:\s*|^Threadmarks for:\s*/i, '');
  return { id: t.id, title, posts, page: t.page, pages: t.pages };
}

/** QQ address of a reader page for the main chapters. */
export function readerPath(threadId: string, page: number): string {
  return `/threads/${threadId}/reader/${page > 1 ? `page-${page}` : ''}`;
}

/** Which reader page holds the Nth main chapter (N counted from 1). */
export function readerPageFor(position: number): number {
  return Math.max(1, Math.ceil(position / READER_PER_PAGE));
}
