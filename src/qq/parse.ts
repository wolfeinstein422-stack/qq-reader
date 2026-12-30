// Reads the parts the app needs from QQ pages. Only plain text and checked
// links are taken out; nothing from QQ is ever shown as raw page code.
import { appRouteForQQ, safeImageUrl } from './site';
import { cleanContent, type Content } from './content';

export const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

export interface When {
  /** Seconds since 1970, or 0 if unknown. */
  time: number;
  label: string;
}

export function when(el: Element | null | undefined): When | undefined {
  const t = el?.matches('time') ? el : el?.querySelector('time');
  if (!t) return undefined;
  const time = Number(t.getAttribute('data-time') ?? 0) || Math.floor(Date.parse(t.getAttribute('datetime') ?? '') / 1000) || 0;
  return { time, label: t.getAttribute('data-date-string') || text(t) };
}

export interface PageCount {
  page: number;
  pages: number;
}

export function pageCount(root: ParentNode): PageCount {
  const nav = root.querySelector('.pageNav-main');
  if (!nav) return { page: 1, pages: 1 };
  let pages = 1;
  for (const a of nav.querySelectorAll('.pageNav-page a')) {
    const n = Number(text(a));
    if (Number.isInteger(n) && n > pages) pages = n;
  }
  const page = Number(text(nav.querySelector('.pageNav-page--current'))) || 1;
  return { page, pages: Math.max(pages, page) };
}

/** "slug.123" from a QQ forum, thread or member link. */
export function idFrom(href: string | null | undefined, kind: 'forums' | 'threads' | 'members'): string | null {
  const route = appRouteForQQ(href);
  const m = route && new RegExp(`^#/${kind}/([^/]+)`).exec(route);
  return m ? m[1]! : null;
}

// ---------- Forums page (QQ's front page) ----------

export interface ForumNode {
  id: string;
  title: string;
  description: string;
  threads: string;
  messages: string;
  latest?: { title: string; when?: When; by: string };
  subforums: { id: string; title: string }[];
  /** QQ marks it as holding unread threads (for guests: always). */
  unread?: boolean;
}

export interface ForumSection {
  title: string;
  forums: ForumNode[];
}

function stat(node: Element, label: string): string {
  for (const dl of node.querySelectorAll('.node-stats dl, .node-statsMeta dl')) {
    if (text(dl.querySelector('dt')) === label) return text(dl.querySelector('dd'));
  }
  return '';
}

function forumNode(node: Element): ForumNode | null {
  const link = node.querySelector('.node-title a');
  const id = idFrom(link?.getAttribute('href'), 'forums');
  if (!link || !id) return null;
  const latestTitle = node.querySelector('.node-extra-title');
  const subforums: ForumNode['subforums'] = [];
  for (const a of node.querySelectorAll('.node-subNodeFlatList a.subNodeLink--forum, .node-subNodeMenu a.subNodeLink--forum')) {
    const sid = idFrom(a.getAttribute('href'), 'forums');
    if (sid && !subforums.some((s) => s.id === sid)) subforums.push({ id: sid, title: text(a) });
  }
  return {
    id,
    title: text(link),
    description: text(node.querySelector('.node-description')),
    threads: stat(node, 'Threads'),
    messages: stat(node, 'Messages'),
    latest: latestTitle
      ? { title: text(latestTitle), when: when(node.querySelector('.node-extra-date')), by: text(node.querySelector('.node-extra-user')) }
      : undefined,
    subforums,
    ...(node.classList.contains('node--unread') ? { unread: true } : {}),
  };
}

export function parseForumIndex(doc: Document): ForumSection[] {
  const sections: ForumSection[] = [];
  for (const block of doc.querySelectorAll('.block--category')) {
    if (!block.classList.contains('block')) continue;
    const title = text(block.querySelector('.block-header a')) || text(block.querySelector('.block-header'));
    const forums: ForumNode[] = [];
    for (const n of block.querySelectorAll('.node--forum, .node--category')) {
      if (n.closest('.node-subNodeFlatList, .node-subNodeMenu')) continue;
      const f = forumNode(n);
      if (f) forums.push(f);
    }
    if (forums.length) sections.push({ title, forums });
  }
  return sections;
}

// ---------- One forum: its sub-forums and thread list ----------

export interface ThreadItem {
  id: string;
  title: string;
  labels: string[];
  author: string;
  started?: When;
  /** e.g. "Words: 113k" — only stories (threads with chapters) have it. */
  words?: string;
  isStory: boolean;
  replies: string;
  views: string;
  lastUpdate?: When;
  lastBy: string;
  tags: string[];
  /** The section QQ's own tag links list threads from. */
  tagForum?: string;
  sticky: boolean;
  /** Highest page number shown in the list (for opening chat threads on the newest page). */
  lastPage: number;
  /** QQ marks it unread for the logged-in member (new posts since they last read it). */
  unread: boolean;
}

export interface ForumPage extends PageCount {
  title: string;
  description: string;
  /** What it sits in: a section of the Forums page, or another forum (then with its id). */
  parent?: { title: string; id?: string };
  subforums: ForumNode[];
  threads: ThreadItem[];
}

function tagForumOf(item: Element): { tagForum?: string } {
  const id = idFrom(item.querySelector('.structItem-tagBlock .tagItem')?.getAttribute('href'), 'forums');
  return id ? { tagForum: id } : {};
}

function threadItem(item: Element): ThreadItem | null {
  const titleLink = item.querySelector('.structItem-title a[data-tp-primary], .structItem-title a:last-of-type');
  const id = idFrom(titleLink?.getAttribute('href'), 'threads');
  if (!titleLink || !id) return null;
  const labels = [...item.querySelectorAll('.structItem-title .label')].map(text).filter(Boolean);
  const wordsLink = [...item.querySelectorAll('.structItem-parts a')].find((a) => /\/threadmarks/.test(a.getAttribute('href') ?? ''));
  let lastPage = 1;
  for (const a of item.querySelectorAll('.structItem-pageJump a')) {
    const n = Number(text(a));
    if (Number.isInteger(n) && n > lastPage) lastPage = n;
  }
  const meta = (label: string) => {
    for (const dl of item.querySelectorAll('.structItem-cell--meta dl')) if (text(dl.querySelector('dt')) === label) return text(dl.querySelector('dd'));
    return '';
  };
  return {
    id,
    title: text(titleLink),
    labels,
    author: item.getAttribute('data-author') ?? text(item.querySelector('.structItem-parts .username')),
    started: when(item.querySelector('.structItem-startDate')),
    words: wordsLink ? text(wordsLink) : undefined,
    isStory: !!wordsLink,
    replies: meta('Replies'),
    views: meta('Views'),
    lastUpdate: when(item.querySelector('.structItem-cell--latest')),
    lastBy: text(item.querySelector('.structItem-cell--latest .username')),
    tags: [...item.querySelectorAll('.structItem-tagBlock .tagItem')].map(text).filter(Boolean),
    ...tagForumOf(item),
    sticky: !!item.closest('.structItemContainer-group--sticky') || !!item.querySelector('.structItem-status--sticky'),
    lastPage,
    unread: item.classList.contains('is-unread'),
  };
}

export function parseForumPage(doc: Document): ForumPage {
  const subforums: ForumNode[] = [];
  for (const n of doc.querySelectorAll('.node--forum')) {
    if (n.closest('.node-subNodeFlatList, .node-subNodeMenu')) continue;
    const f = forumNode(n);
    if (f) subforums.push(f);
  }
  const threads: ThreadItem[] = [];
  for (const item of doc.querySelectorAll('.structItem--thread')) {
    const t = threadItem(item);
    if (t && !threads.some((x) => x.id === t.id)) threads.push(t);
  }
  // Stickies first, keeping QQ's order otherwise.
  threads.sort((a, b) => Number(b.sticky) - Number(a.sticky));
  const crumb = [...doc.querySelectorAll('.p-breadcrumbs a')].at(-1);
  const up = crumb && crumb.getAttribute('href') !== '/' ? text(crumb) : '';
  const upId = idFrom(crumb?.getAttribute('href'), 'forums');
  return {
    title: text(doc.querySelector('.p-title-value')),
    description: text(doc.querySelector('.p-body-header .p-description')),
    ...(up ? { parent: { title: up, ...(upId ? { id: upId } : {}) } } : {}),
    subforums, 
    threads,
    ...pageCount(doc),
  };
}

// ---------- The member's watched threads (step 3.2) ----------

export interface WatchedPage extends PageCount {
  threads: ThreadItem[];
}

/** QQ's /watched/threads page: the same thread rows as a forum, in QQ's order (newest activity first). */
export function parseWatchedPage(doc: Document): WatchedPage {
  const threads: ThreadItem[] = [];
  for (const item of doc.querySelectorAll('.structItem--thread')) {
    const t = threadItem(item);
    if (t && !threads.some((x) => x.id === t.id)) threads.push({ ...t, sticky: false });
  }
  return { threads, ...pageCount(doc) };
}

// ---------- One thread page: its posts ----------

export interface Reactions {
  /** Reaction names shown on the post, e.g. ["Like", "Informative"]. */
  kinds: string[];
  count: number;
}

export interface Post {
  id: string;
  author: string;
  /** "name.123", for their profile (missing for guests and deleted members). */
  member?: string;
  isStarter: boolean;
  when?: When;
  number: string;
  threadmark?: string;
  reactions?: Reactions;
  body: Content;
}

export interface ThreadPage extends PageCount {
  id: string;
  title: string;
  starter: string;
  isStory: boolean;
  forum?: { id: string; title: string };
  posts: Post[];
}

export function reactionsOf(post: Element): Reactions | undefined {
  const bar = post.querySelector('.reactionsBar');
  if (!bar) return undefined;
  const kinds = [...bar.querySelectorAll('.reactionSummary img[alt]')].map((i) => i.getAttribute('alt')!.trim()).filter(Boolean);
  const link = bar.querySelector('.reactionsBar-link');
  if (!link) return kinds.length ? { kinds, count: kinds.length } : undefined;
  const names = link.querySelectorAll('bdi').length;
  const others = /and (\d[\d,]*) others?/.exec(text(link));
  const count = names + (others ? Number(others[1]!.replace(/,/g, '')) : 0);
  return { kinds: [...new Set(kinds)], count: count || kinds.length };
}

export function parseThreadPage(doc: Document, pageUrl: string): ThreadPage {
  const canonical = doc.querySelector('link[rel="canonical"]')?.getAttribute('href') ?? pageUrl;
  const id = idFrom(canonical, 'threads') ?? idFrom(pageUrl, 'threads') ?? '';
  const starter = text(doc.querySelector('.p-description .username')) || '';
  const crumbs = [...doc.querySelectorAll('.p-breadcrumbs a[href*="/forums/"]')];
  const last = crumbs.at(-1);
  const forumId = idFrom(last?.getAttribute('href'), 'forums');
  const posts: Post[] = [];
  for (const art of doc.querySelectorAll('article.message--post')) {
    const pid = /post-(\d+)/.exec(art.getAttribute('data-content') ?? '')?.[1];
    const bodyEl = art.querySelector('.message-body .bbWrapper');
    if (!pid || !bodyEl) continue;
    const author = art.getAttribute('data-author') ?? text(art.querySelector('.message-name'));
    const number =
      [...art.querySelectorAll('.message-attribution-opposite a')].map(text).find((t) => /^#\d[\d,]*$/.test(t)) ?? '';
    posts.push({
      id: pid,
      author,
      member: idFrom(art.querySelector('.message-name a[href], .message-avatar a[href]')?.getAttribute('href'), 'members') ?? undefined,
      isStarter: !!starter && author === starter,
      when: when(art.querySelector('.message-attribution-main')),
      number,
      threadmark: text(art.querySelector('.threadmarkLabel')) || undefined,
      reactions: reactionsOf(art),
      body: cleanContent(bodyEl),
    });
  }
  return {
    id,
    title: text(doc.querySelector('.p-title-value')),
    starter,
    isStory: !!doc.querySelector('.threadmarkLabel') || (!!id && !!doc.querySelector(`a[href*="/threads/${id}/threadmarks"]`)),
    forum: forumId ? { id: forumId, title: text(last) } : undefined,
    posts,
    ...pageCount(doc),
  };
}

// ---------- A member's profile (the Account page) ----------

export interface Member {
  name: string;
  avatar?: string;
  joined?: When;
  messages: string;
}

export function parseMember(doc: Document): Member {
  let messages = '';
  for (const dl of doc.querySelectorAll('.memberHeader-stats dl')) {
    if (text(dl.querySelector('dt')) === 'Messages') messages = text(dl.querySelector('dd'));
  }
  let joined: When | undefined;
  for (const dl of doc.querySelectorAll('.memberHeader-blurb dl')) {
    if (text(dl.querySelector('dt')) === 'Joined') joined = when(dl.querySelector('dd'));
  }
  return {
    name: text(doc.querySelector('.memberHeader-name .username')) || text(doc.querySelector('.memberHeader-name')),
    avatar: safeImageUrl(doc.querySelector('.memberHeader-avatar img')?.getAttribute('src')) ?? undefined,
    joined,
    messages,
  };
}
