// Reader: one chapter of a story, with Previous / Next at the bottom.
import { getPage, QQError } from '../qq/fetcher';
import { parseChapterPage, readerPath, type ChapterPage, type ChapterPost, type Neighbour } from '../qq/chapters';
import { useLoginChanges } from '../qq/session';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { bookmarksHash, chaptersHash, readHash, type Route } from '../routes';
import { addBookmark, removeBookmark, setBookmarkNote, useBookmarks, type Bookmark } from '../reading/store';
import { useReadingSpot, type ChapterPlace } from '../reading/useReadingSpot';
import { offsetAtY, offsetOf, paragraphAt, rangeOf, relocate, skipSpace, snippetAt, textMap } from '../reading/textPos';
import { ParagraphSheet, copyText } from '../components/ParagraphSheet';
import { showNote } from '../auth';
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
import { Content } from '../components/Content';

type ReadRoute = Extract<Route, { kind: 'read' }>;

interface Loaded {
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
async function findChapter(route: ReadRoute, fresh: boolean): Promise<Loaded> {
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
function neighbourHash(route: ReadRoute, d: Loaded, n: Neighbour, step: -1 | 1): string {
  const id = d.page.id || route.id;
  if (d.r) {
    const here = d.page.posts.some((x) => x.id === n.post);
    return readHash(id, n.post, { group: route.group, r: here ? d.r : Math.max(1, d.r + step) });
  }
  return readHash(id, n.post, { group: route.group, t: n.threadPage });
}

const SVG = { width: 22, height: 22, viewBox: '0 0 24 24', 'aria-hidden': true } as const;

/**
 * Where a press and hold landed in the chapter's text: the line at that
 * height, found by the app itself (the browser's own lookup fails on some
 * browsers for text that can't be selected).
 */
function offsetAtPoint(text: HTMLElement, y: number, target: EventTarget | null): number {
  const map = textMap(text);
  const r = text.getBoundingClientRect();
  if (r.height > 0 && y >= r.top && y <= r.bottom) return offsetAtY(map, y);
  // No layout (tests without a screen): the paragraph that was touched.
  return target instanceof Node && text.contains(target) ? Math.max(0, offsetOf(map, target, 0)) : -1;
}

interface Held {
  offset: number;
  text: string;
  mark?: Bookmark;
}

const HOLD_MS = 500;

/** Teal stripes beside bookmarked paragraphs; redrawn when the text's size changes. */
function useStripes(text: { current: HTMLElement | null }, marks: Bookmark[], shown: unknown) {
  const [stripes, setStripes] = useState<{ id: string; top: number; height: number }[]>([]);
  useEffect(() => {
    const el = text.current;
    if (!el) return;
    const draw = () => {
      if (!marks.length) return setStripes((s) => (s.length ? [] : s));
      const map = textMap(el);
      const base = el.getBoundingClientRect().top;
      const out: { id: string; top: number; height: number }[] = [];
      for (const b of marks) {
        const p = paragraphAt(map, relocate(map, b.offset, b.para, b.snippet));
        const range = rangeOf(map, p.start, Math.max(p.start + 1, p.end));
        const rs = range && typeof range.getClientRects === 'function' ? [...range.getClientRects()].filter((r) => r.height) : [];
        if (!rs.length) continue;
        const top = Math.min(...rs.map((r) => r.top));
        const bottom = Math.max(...rs.map((r) => r.bottom));
        out.push({ id: b.id, top: top - base, height: bottom - top });
      }
      // Only redraw when a stripe really moved (pictures loading resize the text often).
      setStripes((old) =>
        old.length === out.length && old.every((x, i) => x.id === out[i]!.id && Math.abs(x.top - out[i]!.top) < 0.5 && Math.abs(x.height - out[i]!.height) < 0.5) ? old : out,
      );
    };
    draw();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(el);
    return () => ro.disconnect();
  }, [marks, shown]);
  return stripes;
}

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

  const allMarks = useBookmarks(id);
  const marks = useMemo(() => allMarks.filter((b) => b.post === route.post), [allMarks, route.post]);
  const stripes = useStripes(textRef, marks, data);
  const [held, setHeld] = useState<Held | null>(null);

  // Press and hold a paragraph: open its sheet.
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number; fired?: boolean } | null>(null);
  const lastHold = useRef(0);
  const openHeld = (y: number, target: EventTarget | null) => {
    const el = textRef.current;
    if (!el) return;
    const o = offsetAtPoint(el, y, target);
    if (o < 0) return;
    const map = textMap(el);
    // Held on the gap between paragraphs: take the next one.
    const p = paragraphAt(map, skipSpace(map, o));
    const paraText = map.text.slice(p.start, p.end).trim();
    if (!paraText) return;
    const mark = marks.find((b) => {
      const at = relocate(map, b.offset, b.para, b.snippet);
      return at >= p.start && at <= p.end;
    });
    setHeld({ offset: p.start, text: paraText, mark });
  };
  const cancelHold = () => {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  };
  const onTouchStart = (e: TouchEvent) => {
    cancelHold();
    if (e.touches.length !== 1) return;
    const t = e.touches[0]!;
    const target = e.target;
    const h: NonNullable<typeof hold.current> = { x: t.clientX, y: t.clientY, timer: setTimeout(() => {
      h.fired = true;
      lastHold.current = Date.now();
      openHeld(t.clientY, target);
    }, HOLD_MS) };
    hold.current = h;
  };
  const onTouchEnd = (e: TouchEvent) => {
    // Lifting the finger after a hold must not count as a tap (it would close the sheet straight away).
    if (hold.current?.fired) e.preventDefault();
    cancelHold();
  };
  const onTouchMove = (e: TouchEvent) => {
    const t = e.touches[0];
    if (hold.current && t && Math.hypot(t.clientX - hold.current.x, t.clientY - hold.current.y) > 10) cancelHold();
  };
  const onContextMenu = (e: MouseEvent) => {
    // Android also reports a press and hold this way: don't open the sheet twice.
    e.preventDefault();
    const h = hold.current;
    if (h) {
      // During a press and hold: open now (if not already), and still ignore the finger lifting.
      clearTimeout(h.timer);
      if (!h.fired) {
        h.fired = true;
        lastHold.current = Date.now();
        openHeld(h.y, e.target);
      }
      return;
    }
    if (Date.now() - lastHold.current > 1000) openHeld(e.clientY, e.target);
  };
  // Touch start/move: added as "passive" so the phone never waits for the app before scrolling.
  const touchHandlers = useRef({ onTouchStart, onTouchMove });
  touchHandlers.current = { onTouchStart, onTouchMove };
  const hasText = !!data;
  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const start = (e: TouchEvent) => touchHandlers.current.onTouchStart(e);
    const move = (e: TouchEvent) => touchHandlers.current.onTouchMove(e);
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      cancelHold();
    };
  }, [hasText]);
  // The chapter itself is drawn once per chapter, not again when the sheet or stripes change.
  const body = useMemo(() => (data ? <Content content={data.chapter.body} /> : null), [data?.chapter]);

  const saveHeld = (note: string) => {
    if (!held || !place) return;
    if (held.mark) {
      setBookmarkNote(held.mark.id, note);
      showNote('Note saved', 2000);
    } else {
      const el = textRef.current;
      const map = el ? textMap(el) : null;
      const s = map ? snippetAt(map, held.offset) : { para: held.offset, snippet: held.text.slice(0, 160) };
      const b = addBookmark({ ...place, offset: held.offset, ...s }, note);
      showNote(b ? 'Bookmarked' : "Couldn't save the bookmark (the phone's storage may be full)", 2500);
    }
    setHeld(null);
  };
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
            <div
              class="chapter-text"
              ref={textRef}
              onTouchEnd={onTouchEnd}
              onTouchCancel={cancelHold}
              onContextMenu={onContextMenu}
            >
              {body}
              {stripes.map((x) => (
                <div key={x.id} class="bookmark-stripe" data-no-text style={{ top: `${x.top}px`, height: `${x.height}px` }} aria-hidden="true" />
              ))}
            </div>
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
      {held && (
        <ParagraphSheet
          text={held.text}
          note={held.mark?.note}
          bookmarked={!!held.mark}
          onSave={saveHeld}
          onRemove={() => {
            if (held.mark) removeBookmark(held.mark.id);
            showNote('Bookmark removed', 2000);
            setHeld(null);
          }}
          onCopy={() => {
            const t = held.text;
            setHeld(null);
            void copyText(t).then((ok) => showNote(ok ? 'Copied' : "Couldn't copy", 2000));
          }}
          onClose={() => setHeld(null)}
        />
      )}
    </section>
  );
}
