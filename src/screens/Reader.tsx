// Reader: one chapter of a story, with Previous / Next at the bottom.
import { getPage, QQError } from '../qq/fetcher';
import { parseChapterPage, readerPath, type ChapterPage, type ChapterPost, type Neighbour } from '../qq/chapters';
import { useLoginChanges } from '../qq/session';
import { useMemo, useRef, useState } from 'preact/hooks';
import { bookmarksHash, chaptersHash, readHash, type Route } from '../routes';
import { useReadingSpot, type ChapterPlace } from '../reading/useReadingSpot';
import { go } from '../navigate';
import { useQQ } from '../useQQ';
import { useRecordVisit } from '../history/store';
import { savedPost } from '../offline/store';
import { SaveChapterButton } from '../components/SaveButtons';
import { usePullToRefresh } from '../usePullToRefresh';
import { timeLabel } from '../ui/format';
import { MemberName } from '../components/MemberSheet';
import { TopBar } from '../components/TopBar';
import { TextButton, TextSheet } from '../components/TextSettings';
import { FindBar, FindButton } from '../components/FindBar';
import { Loading, Problem } from '../components/Status';
import { ChapterText } from '../components/ChapterText';

export type ReadRoute = Extract<Route, { kind: 'read' }>;

export interface Loaded {
  chapter: ChapterPost;
  page: ChapterPage;
  /** QQ reader page it came from, or undefined if it came from a thread page. */
  r?: number;
  /** The page as loaded, for "Save chapter" (no new request needed). */
  raw: { url: string; html: string; saved?: boolean };
}

/** Reader page number in a QQ reader address, if it is one. */
function readerPageOf(url: string): number | undefined {
  const m = /\/reader\/(?:page-(\d+))?\/?$/.exec(new URL(url).pathname);
  return m ? Number(m[1] ?? 1) : undefined;
}

/**
 * Finds the chapter: first on the QQ reader page the address names (several
 * chapters per request), else on the thread page that holds the post.
 */
export async function findChapter(route: ReadRoute, fresh: boolean): Promise<Loaded> {
  // Saved for offline reading: straight from the phone (pull to refresh still asks QQ).
  const saved = savedPost(route.post);
  if (saved && !fresh) {
    try {
      const p = await getPage(saved);
      const page = parseChapterPage(p.doc, p.url);
      const chapter = page.posts.find((x) => x.id === route.post);
      if (chapter) return { chapter, page, r: readerPageOf(saved), raw: { url: saved, html: p.html, saved: true } };
    } catch {
      // Saved copy unreadable: load it from QQ as usual.
    }
  }
  if (route.r) {
    try {
      const p = await getPage(readerPath(route.id, route.r), { fresh });
      const page = parseChapterPage(p.doc, p.url);
      const chapter = page.posts.find((x) => x.id === route.post);
      if (chapter) return { chapter, page, r: route.r, raw: { url: p.url, html: p.html, saved: p.saved } };
    } catch (e) {
      // A missing reader page is fine (the thread page is tried next); no connection is not.
      if (!(e instanceof QQError) || e.kind !== 'notfound') throw e;
    }
  }
  const path = route.t ? `/threads/${route.id}/${route.t > 1 ? `page-${route.t}` : ''}` : `/posts/${route.post}/`;
  const p = await getPage(path, { fresh });
  const page = parseChapterPage(p.doc, p.url);
  const chapter = page.posts.find((x) => x.id === route.post);
  if (!chapter) throw new QQError("This chapter wasn't found on QQ. It may have been moved or deleted.", 'notfound');
  return { chapter, page, raw: { url: p.url, html: p.html, saved: p.saved } };
}

/** Address of the chapter before or after, on the same kind of page if possible. */
export function neighbourHash(route: ReadRoute, d: Loaded, n: Neighbour, step: -1 | 1): string {
  const id = d.page.id || route.id;
  if (d.r) {
    const here = d.page.posts.some((x) => x.id === n.post);
    return readHash(id, n.post, { group: route.group, flow: route.flow, r: here ? d.r : Math.max(1, d.r + step) });
  }
  return readHash(id, n.post, { group: route.group, flow: route.flow, t: n.threadPage });
}

export const SVG = { width: 22, height: 22, viewBox: '0 0 24 24', 'aria-hidden': true } as const;

export function ReaderScreen({ route }: { route: ReadRoute }) {
  const loginChanges = useLoginChanges();
  const { data, error, loading, reload } = useQQ((fresh) => findChapter(route, fresh), [route.id, route.post, route.r, route.t, loginChanges]);
  usePullToRefresh(() => reload(true));

  const id = data?.page.id || route.id;
  useRecordVisit(data ? { id, title: data.page.title, story: true } : null);
  const textRef = useRef<HTMLDivElement>(null);
  const place = useMemo<ChapterPlace | null>(
    () =>
      data
        ? {
            thread: id,
            post: route.post,
            group: route.group,
            ...(data.r ? { r: data.r } : route.t ? { t: route.t } : {}),
            story: data.page.title,
            chapter: data.chapter.threadmark || 'Chapter',
          }
        : null,
    [data],
  );
  useReadingSpot(textRef, place, route.o);

  const [textOpen, setTextOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const list = chaptersHash(id, route.group);
  const toList = (e: Event) => {
    e.preventDefault();
    go(list);
  };
  const c = data?.chapter;
  const prev = data && c?.prev ? neighbourHash(route, data, c.prev, -1) : null;
  const next = data && c?.next ? neighbourHash(route, data, c.next, 1) : null;
  const step = (href: string | null) => (e: Event) => {
    e.preventDefault();
    if (href) go(href);
  };

  return (
    <section class="page reader-page">
      {findOpen && data && <FindBar root={() => textRef.current} version={data} onClose={() => setFindOpen(false)} />}
      <TopBar
        title={c ? c.threadmark || 'Chapter' : 'Chapter'}
        over={data?.page.title}
        actions={
          <>
          {data && <FindButton onClick={() => setFindOpen(true)} />}
          <TextButton onClick={() => setTextOpen(true)} />
          <a class="icon-btn" href={bookmarksHash(id)} aria-label="Bookmarks" onClick={(e) => { e.preventDefault(); go(bookmarksHash(id)); }}>
            <svg {...SVG}>
              <path d="M6 3h12v18l-6-4-6 4z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none" />
            </svg>
          </a>
          <a class="icon-btn" href={list} aria-label="Chapter list" onClick={toList}>
            <svg {...SVG}>
              <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none" />
            </svg>
          </a>
          </>
        }
      />
      {loading && !data && <Loading />}
      {error && <Problem error={error} onRetry={() => void reload(true)} />}
      {c && (
        <>
          <article class="chapter" id={`post-${c.id}`}>
            <p class="chapter-meta">
              <MemberName id={c.member} name={c.author} />
              {c.when && <> · {timeLabel(c.when)}</>}
            </p>
            {data && <SaveChapterButton thread={id} post={route.post} raw={data.raw} />}
            {place && <ChapterText chapter={c} place={place} textRef={textRef} />}
          </article>
          <nav class="chapter-nav" aria-label="Chapters">
            <a class={prev ? 'btn chapter-step' : 'btn chapter-step disabled'} href={prev ?? list} aria-disabled={!prev} onClick={step(prev)}>
              ‹ Previous
            </a>
            <a class="btn chapter-step" href={list} onClick={toList}>
              Chapters
            </a>
            <a class={next ? 'btn chapter-step' : 'btn chapter-step disabled'} href={next ?? list} aria-disabled={!next} onClick={step(next)}>
              Next ›
            </a>
          </nav>
        </>
      )}
      {textOpen && <TextSheet onClose={() => setTextOpen(false)} />}
    </section>
  );
}
