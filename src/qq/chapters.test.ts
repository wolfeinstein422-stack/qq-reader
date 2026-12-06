import { describe, expect, it } from 'vitest';
import { chapterRows, parseChapterList, parseChapterPage, readerPageFor } from './chapters';
import { appRouteForQQ } from './site';
import { parseRoute, readHash, chaptersHash } from '../routes';
import { fixtureDoc, madeupDoc, storyReaderPage } from '../testing/fixtures';

const STORY = 'reaching-for-home-exalted-si-halo.41752';
const URL1 = `https://forum.questionablequesting.com/threads/${STORY}/threadmarks`;

describe('Chapter rows (real QQ markup from the saved story page)', () => {
  it("reads the first 2 and last 3 rows it shows, skipping QQ's '16 hidden' filler row", () => {
    const rows = chapterRows(fixtureDoc('thread-story.html'));
    expect(rows.map((r) => [r.post, r.title, r.words, r.when?.label, r.isNew])).toEqual([
      ['13937046', 'Chapter 1 — The Welcoming Party', '3.9k', 'Nov 10, 2026', true],
      ['13937063', 'Chapter 2 — The Unmasking', '4.4k', 'Nov 10, 2026', true],
      ['14038517', 'Chapter 19 — The Deal', '6.9k', 'Nov 27, 2026', true],
      ['14043619', 'Chapter 20 — The Mission', '7.5k', 'Nov 28, 2026', true],
      ['14049590', 'Chapter 21 — The Spartan-IVs', '5.9k', 'Nov 29, 2026', true],
    ]);
  });
});

describe('Chapter list page (made-up page in QQ layout)', () => {
  it('story info, chapter groups and all 21 chapters in order', () => {
    const list = parseChapterList(madeupDoc('threadmarks.html'), URL1);
    expect(list.id).toBe(STORY);
    expect(list.title).toBe('Reaching for home (Exalted SI/Halo)');
    expect(list.author).toBe('Yzarc');
    expect(list.forum).toEqual({ id: 'creative-writing.19', title: 'Creative Writing' });
    expect(list.info.map((x) => x.label)).toEqual(['Created', 'Updated', 'Threadmarks', 'Words']); // not Watchers
    expect(list.info.find((x) => x.label === 'Threadmarks')!.value).toBe('21');
    expect(list.groups).toEqual([{ id: 1, label: 'Threadmarks (21)' }, { id: 2, label: 'Sidestory (1)' }]);
    expect(list.group).toBe(1);
    expect(list.chapters).toHaveLength(21);
    expect(list.chapters[0]!.title).toBe('Chapter 1 — The Welcoming Party');
    expect(list.chapters[20]!.title).toBe('Chapter 21 — The Spartan-IVs');
    expect(list.chapters.filter((c) => c.isNew).map((c) => c.post)).toEqual(['14043619', '14049590']);
    expect([list.page, list.pages]).toEqual([1, 1]);
  });

  it('second group is read as the active one', () => {
    const list = parseChapterList(madeupDoc('threadmarks-sidestory.html'), `${URL1}?threadmark_category=2`);
    expect(list.group).toBe(2);
    expect(list.chapters.map((c) => c.title)).toEqual(['Omake — Shore Leave']);
  });

  it('an empty page or a page without the header still works', () => {
    const list = parseChapterList(new DOMParser().parseFromString('<html><body></body></html>', 'text/html'), URL1);
    expect(list).toMatchObject({ id: STORY, title: '', author: '', groups: [], group: 1, chapters: [], page: 1, pages: 1 });
  });

  it("long lists: other pages use the address pattern from QQ's own page links", () => {
    const html = (href: (n: number) => string) =>
      new DOMParser().parseFromString(
        `<ul class="pageNav-main"><li class="pageNav-page pageNav-page--current"><a href="${href(1)}">1</a></li><li class="pageNav-page"><a href="${href(2)}">2</a></li><li class="pageNav-page"><a href="${href(7)}">7</a></li></ul>`,
        'text/html',
      );
    const a = parseChapterList(html((n) => `/threads/${STORY}/threadmarks/page-${n}?threadmark_category=1`), URL1);
    expect([a.page, a.pages]).toEqual([1, 7]);
    expect(a.pagePath(5)).toBe(`/threads/${STORY}/threadmarks/page-5?threadmark_category=1`);
    expect(a.pagePath(1)).toBe(`/threads/${STORY}/threadmarks`);
    const b = parseChapterList(html((n) => `/threads/${STORY}/threadmarks?threadmark_category=1&page=${n}`), URL1);
    expect(b.pagePath(3)).toBe(`/threads/${STORY}/threadmarks?threadmark_category=1&page=3`);
  });
});

describe('Chapter pages', () => {
  it('reader page: only chapters, each knowing the chapter before and after', () => {
    const page = parseChapterPage(new DOMParser().parseFromString(storyReaderPage(1)!, 'text/html'), `https://forum.questionablequesting.com/threads/${STORY}/reader/`);
    expect(page.id).toBe(STORY);
    expect(page.posts).toHaveLength(10);
    expect([page.page, page.pages]).toEqual([1, 3]);
    const [first, second] = page.posts;
    expect(first!.threadmark).toBe('Chapter 1 — The Welcoming Party');
    expect(first!.group).toBe(1);
    expect(first!.prev).toBeUndefined();
    expect(first!.next?.post).toBe('13937063');
    expect(second!.prev?.post).toBe('13937046');
    expect(page.posts.at(-1)!.next?.post).toBe('13992815'); // chapter 11, on reader page 2
  });

  it('thread page: posts that are not chapters have no Previous / Next', () => {
    const page = parseChapterPage(fixtureDoc('thread-story.html'), `https://forum.questionablequesting.com/threads/${STORY}/`);
    const plain = page.posts.find((p) => p.id === '13956610')!;
    expect(plain.threadmark).toBeUndefined();
    expect(plain.prev).toBeUndefined();
    expect(plain.next).toBeUndefined();
    const last = page.posts.find((p) => p.id === '14049590')!;
    expect(last.next).toBeUndefined();
    expect(last.prev).toEqual({ post: '14043619', threadPage: 1 });
  });

  it('reader page number for a chapter position (10 per page)', () => {
    expect([1, 10, 11, 21].map(readerPageFor)).toEqual([1, 1, 2, 3]);
    expect(readerPageFor(0)).toBe(1);
  });
});

describe('Chapter addresses', () => {
  it('app addresses round-trip', () => {
    expect(parseRoute(chaptersHash(STORY, 2, 3))).toEqual({ kind: 'chapters', id: STORY, group: 2, page: 3 });
    expect(parseRoute(chaptersHash(STORY))).toEqual({ kind: 'chapters', id: STORY, group: 1, page: 1 });
    expect(parseRoute(readHash(STORY, '123', { r: 2 }))).toEqual({ kind: 'read', id: STORY, post: '123', group: 1, r: 2 });
    expect(parseRoute(readHash(STORY, '123', { group: 2, t: 4 }))).toEqual({ kind: 'read', id: STORY, post: '123', group: 2, t: 4 });
    expect(parseRoute(`#/threads/${STORY}/read/123?r=abc&g=-1`)).toEqual({ kind: 'read', id: STORY, post: '123', group: 1 });
  });

  it('QQ chapter-list and reader links open in the app', () => {
    expect(appRouteForQQ(`/threads/${STORY}/threadmarks`)).toBe(`#/threads/${STORY}/chapters`);
    expect(appRouteForQQ(`/threads/${STORY}/threadmarks?threadmark_category=2`)).toBe(`#/threads/${STORY}/chapters?g=2`);
    expect(appRouteForQQ(`/threads/${STORY}/reader/`)).toBe(`#/threads/${STORY}/chapters`);
    expect(appRouteForQQ(`/threads/${STORY}/reader/page-2#post-99`)).toBe(`#/threads/${STORY}/read/99?r=2`);
  });
});
