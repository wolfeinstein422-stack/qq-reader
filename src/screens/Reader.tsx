// Reader: one chapter of a story, with Previous / Next at the bottom.
import { getPage, QQError } from '../qq/fetcher';
import { parseChapterPage, readerPath, type ChapterPage, type ChapterPost, type Neighbour } from '../qq/chapters';
import { useLoginChanges } from '../qq/session';
import { chaptersHash, readHash, type Route } from '../routes';
import { go, restoreScroll, useFirstShow } from '../navigate';
import { useQQ } from '../useQQ';
import { usePullToRefresh } from '../usePullToRefresh';
import { timeLabel } from '../ui/format';
import { TopBar } from '../components/TopBar';
import { Loading, Problem } from '../components/Status';
import { Content } from '../components/Content';

type ReadRoute = Extract<Route, { kind: 'read' }>;

interface Loaded {
  chapter: ChapterPost;
  page: ChapterPage;
  /** QQ reader page it came from, or undefined if it came from a thread page. */
  r?: number;
}

/**
 * Finds the chapter: first on the QQ reader page the address names (several
 * chapters per request), else on the thread page that holds the post.
 */
async function findChapter(route: ReadRoute, fresh: boolean): Promise<Loaded> {
  if (route.r) {
    try {
      const p = await getPage(readerPath(route.id, route.r), { fresh });
      const page = parseChapterPage(p.doc, p.url);
      const chapter = page.posts.find((x) => x.id === route.post);
      if (chapter) return { chapter, page, r: route.r };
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
  return { chapter, page };
}

/** Address of the chapter before or after, on the same kind of page if possible. */
function neighbourHash(route: ReadRoute, d: Loaded, n: Neighbour, step: -1 | 1): string {
  const id = d.page.id || route.id;
  if (d.r) {
    const here = d.page.posts.some((x) => x.id === n.post);
    return readHash(id, n.post, { group: route.group, r: here ? d.r : Math.max(1, d.r + step) });
  }
  return readHash(id, n.post, { group: route.group, t: n.threadPage });
}

const SVG = { width: 22, height: 22, viewBox: '0 0 24 24', 'aria-hidden': true } as const;

export function ReaderScreen({ route }: { route: ReadRoute }) {
  const loginChanges = useLoginChanges();
  const { data, error, loading, reload } = useQQ((fresh) => findChapter(route, fresh), [route.id, route.post, route.r, route.t, loginChanges]);
  usePullToRefresh(() => reload(true));
  useFirstShow(data, () => restoreScroll());

  const id = data?.page.id || route.id;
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
      <TopBar
        title={c ? c.threadmark || 'Chapter' : 'Chapter'}
        over={data?.page.title}
        actions={
          <a class="icon-btn" href={list} aria-label="Chapter list" onClick={toList}>
            <svg {...SVG}>
              <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none" />
            </svg>
          </a>
        }
      />
      {loading && !data && <Loading />}
      {error && <Problem error={error} onRetry={() => void reload(true)} />}
      {c && (
        <>
          <article class="chapter" id={`post-${c.id}`}>
            <p class="chapter-meta">
              {c.author}
              {c.when && <> · {timeLabel(c.when)}</>}
            </p>
            <Content content={c.body} />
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
    </section>
  );
}
