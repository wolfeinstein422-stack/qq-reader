// Reader mode: the story's chapters one after another in a single long scroll.
// The next chapter is fetched as the owner nears the end of what's loaded, one
// at a time, so nothing is downloaded that isn't about to be read.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { memo } from 'preact/compat';
import { QQError } from '../qq/fetcher';
import { useLoginChanges } from '../qq/session';
import { plainText } from '../qq/content';
import type { Neighbour } from '../qq/chapters';
import { bookmarksHash, chaptersHash, parseRoute, readHash } from '../routes';
import { TOP_GAP, useReadingSpot, type ChapterPlace } from '../reading/useReadingSpot';
import { markDone } from '../reading/store';
import { go, goInstead, main } from '../navigate';
import { useQQ } from '../useQQ';
import { useRecordVisit } from '../history/store';
import { usePullToRefresh } from '../usePullToRefresh';
import { timeLabel } from '../ui/format';
import { TopBar } from '../components/TopBar';
import { TextButton, TextSheet } from '../components/TextSettings';
import { FindBar, FindButton } from '../components/FindBar';
import { Loading, Problem } from '../components/Status';
import { ChapterText } from '../components/ChapterText';
import { findChapter, neighbourHash, SVG, type Loaded, type ReadRoute } from './Reader';

interface Item {
  loaded: Loaded;
  place: ChapterPlace;
  /** App address that opens Reader mode at this chapter. */
  hash: string;
  words: string;
  text: { current: HTMLDivElement | null };
}

function wordsLabel(d: Loaded): string {
  const n = plainText(d.chapter.body).split(/\s+/).filter(Boolean).length;
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k words` : `${n} word${n === 1 ? '' : 's'}`;
}

function makeItem(d: Loaded, route: ReadRoute, hash?: string): Item {
  const at = { ...(d.r ? { r: d.r } : route.t ? { t: route.t } : {}) };
  const thread = d.page.id || route.id;
  return {
    loaded: d,
    place: { thread, post: d.chapter.id, group: route.group, ...at, flow: true, story: d.page.title, chapter: d.chapter.threadmark || 'Chapter' },
    hash: hash ?? readHash(thread, d.chapter.id, { group: route.group, ...at, flow: true }),
    words: wordsLabel(d),
    text: { current: null },
  };
}

async function loadNext(from: Item, n: Neighbour): Promise<Item> {
  const { loaded: d, place } = from;
  const route = parseRoute(neighbourHash({ kind: 'read', id: place.thread, post: place.post, group: place.group, flow: true }, d, n, 1)) as ReadRoute;
  // QQ sends several chapters per page: usually the next one is already here.
  const here = d.page.posts.find((p) => p.id === n.post);
  return makeItem(here ? { ...d, chapter: here } : await findChapter(route, false), route);
}

const FlowChapter = memo(function FlowChapter({ item }: { item: Item }) {
  const c = item.loaded.chapter;
  return (
    <article class="chapter flow-chapter" id={`post-${c.id}`}>
      <h2 class="flow-title">{item.place.chapter}</h2>
      <p class="chapter-meta">{[timeLabel(c.when), item.words].filter(Boolean).join(' · ')}</p>
      <ChapterText chapter={c} place={item.place} textRef={item.text} />
    </article>
  );
});

export function ReaderModeScreen({ route }: { route: ReadRoute }) {
  // Logging in or out loads a chapter that couldn't be shown before, but never
  // replaces chapters being read: that would lose the place in the scroll.
  const loginChanges = useLoginChanges();
  const showing = useRef(false);
  const loadedAt = useRef(loginChanges);
  if (!showing.current) loadedAt.current = loginChanges;
  const { data, error, loading, reload } = useQQ((fresh) => findChapter(route, fresh), [route.id, route.post, route.r, route.t, loadedAt.current]);
  showing.current = !!data;
  usePullToRefresh(() => reload(true));

  const startHash = useRef(location.hash);
  const first = useMemo(() => (data ? makeItem(data, route, startHash.current) : null), [data]);
  const [added, setAdded] = useState<{ to: Item | null; list: Item[] }>({ to: null, list: [] });
  const items = useMemo(() => (first ? [first, ...(added.to === first ? added.list : [])] : []), [first, added]);
  const [post, setPost] = useState(route.post);
  const cur = Math.max(0, items.findIndex((x) => x.place.post === post));
  const now = items[cur];

  // The chapter at the top of the screen is the one whose spot is saved.
  const textRef = useRef<HTMLElement | null>(null);
  const address = useRef(startHash.current);
  const list = useRef<HTMLDivElement>(null);
  const [findOpen, setFindOpen] = useState(false);
  useLayoutEffect(() => {
    textRef.current = now?.text.current ?? null;
    if (now && now.hash !== address.current) {
      // The address follows along, so Back (from bookmarks, say) returns to this chapter.
      history.replaceState(history.state, '', now.hash);
      address.current = now.hash;
    }
    // Chapters well off screen keep their height but aren't laid out or drawn,
    // so a long session stays smooth. While searching, all of them are needed.
    [...(list.current?.children ?? [])].forEach((el, i) => {
      const s = (el as HTMLElement).style;
      const far = !findOpen && Math.abs(i - cur) > 1;
      if (far && !s.contentVisibility) {
        s.height = `${el.getBoundingClientRect().height}px`;
        s.contentVisibility = 'hidden';
      } else if (!far && s.contentVisibility) {
        s.height = '';
        s.contentVisibility = '';
      }
    });
  }, [now, items, findOpen]);
  useReadingSpot(textRef, now?.place ?? null, route.o, () => address.current);
  useRecordVisit(data ? { id: data.page.id || route.id, title: data.page.title, story: true } : null);

  // ---------- Fetching the next chapter ----------
  const [problem, setProblem] = useState<QQError | null>(null);
  const [fetching, setFetching] = useState(false);
  const busy = useRef(false);
  const alive = useRef(true);
  useEffect(() => () => void (alive.current = false), []);
  const last = items.at(-1);
  // Saved chapters may be older than QQ: the last one asked again (Check for new chapters).
  const [checked, setChecked] = useState<{ post: string; loaded: Loaded } | null>(null);
  const lastNow = last && checked?.post === last.place.post ? { ...last, loaded: checked.loaded } : last;
  const more = lastNow?.loaded.chapter.next;
  const ended = !!last && (!more || items.some((x) => x.place.post === more.post));
  const fetchNext = async () => {
    if (busy.current || !first || !lastNow || !more || ended) return;
    busy.current = true;
    setFetching(true);
    setProblem(null);
    try {
      const item = await loadNext(lastNow, more);
      if (alive.current) setAdded((a) => ({ to: first, list: [...(a.to === first ? a.list : []), item] }));
    } catch (e) {
      if (alive.current) setProblem(e instanceof QQError ? e : new QQError('Something went wrong reading the next chapter.', 'bad'));
    }
    busy.current = false;
    if (alive.current) setFetching(false);
  };

  const checkNew = async () => {
    if (busy.current || !last) return;
    busy.current = true;
    setFetching(true);
    setProblem(null);
    const { thread, post, group, r, t } = last.place;
    try {
      const loaded = await findChapter({ kind: 'read', id: thread, post, group, r, t, flow: true }, true);
      if (alive.current) setChecked({ post, loaded });
    } catch (e) {
      if (alive.current) setProblem(e instanceof QQError ? e : new QQError('Something went wrong checking for new chapters.', 'bad'));
    }
    busy.current = false;
    if (alive.current) setFetching(false);
  };

  // ---------- Following the scroll ----------
  const follow = () => {
    const m = main();
    const els = list.current?.children;
    if (!m || !els?.length) return;
    const line = m.getBoundingClientRect().top + TOP_GAP + 1;
    let i = Math.min(cur, els.length - 1);
    while (i > 0 && els[i]!.getBoundingClientRect().top > line) i--;
    while (i + 1 < els.length && els[i + 1]!.getBoundingClientRect().top <= line) i++;
    // The end of the story: a last chapter shorter than the screen never reaches the top line.
    if (ended && m.scrollTop > 0 && m.scrollTop + m.clientHeight >= m.scrollHeight - 4) i = els.length - 1;
    if (i !== cur) {
      for (let k = cur; k < i; k++) markDone(items[k]!.place.thread, items[k]!.place.post);
      setPost(items[i]!.place.post);
    }
    // Two screens before the end. Not after a problem (Try again does it) nor while searching (it would start over).
    if (!problem && !findOpen && m.scrollHeight - m.scrollTop - m.clientHeight < m.clientHeight * 2) void fetchNext();
  };
  const latest = useRef(follow);
  latest.current = follow;
  useEffect(() => {
    const m = main();
    if (!m) return;
    const on = () => latest.current();
    m.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    return () => {
      m.removeEventListener('scroll', on);
      window.removeEventListener('resize', on);
    };
  }, []);
  // Short chapters: keep going until there's enough to scroll.
  useEffect(() => latest.current(), [items, findOpen, checked]);

  const [textOpen, setTextOpen] = useState(false);
  const id = data?.page.id || route.id;
  const chapters = chaptersHash(id, route.group);
  const marks = bookmarksHash(id);
  const prev = first?.loaded.chapter.prev;
  const prevHash = first && prev ? neighbourHash(route, first.loaded, prev, -1) : null;
  const open = (href: string) => (e: Event) => {
    e.preventDefault();
    go(href);
  };
  // Takes this page's place in Back's list: this chapter follows below it anyway.
  const swap = (href: string) => (e: Event) => {
    e.preventDefault();
    goInstead(href);
  };
  return (
    <section class="page reader-page flow-page">
      {findOpen && data && <FindBar root={() => list.current} version={items} onClose={() => setFindOpen(false)} />}
      <TopBar
        title={data?.page.title || 'Reader mode'}
        over={now && <span class="flow-now">{now.place.chapter}</span>}
        actions={
          <>
            {data && <FindButton onClick={() => setFindOpen(true)} />}
            <TextButton onClick={() => setTextOpen(true)} />
            <a class="icon-btn" href={marks} aria-label="Bookmarks" onClick={open(marks)}>
              <svg {...SVG}>
                <path d="M6 3h12v18l-6-4-6 4z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none" />
              </svg>
            </a>
            <a class="icon-btn" href={chapters} aria-label="Chapter list" onClick={open(chapters)}>
              <svg {...SVG}>
                <path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" fill="none" />
              </svg>
            </a>
          </>
        }
      />
      {loading && !data && <Loading />}
      {error && <Problem error={error} onRetry={() => void reload(true)} />}
      {first && (
        <>
          {prevHash && <a class="btn small flow-prev" href={prevHash} onClick={swap(prevHash)}>‹ Previous chapter</a>}
          <div class="flow" ref={list}>
            {items.map((x) => <FlowChapter key={x.place.post} item={x} />)}
          </div>
          {fetching && <Loading what={ended ? 'Checking for new chapters…' : 'Loading the next chapter…'} />}
          {problem && <Problem error={problem} onRetry={() => void (ended ? checkNew() : fetchNext())} />}
          {ended && (
            <div class="flow-end">
              {lastNow?.loaded.raw.saved ? (
                <>
                  <p>That's the last chapter saved on this phone.</p>
                  <button type="button" class="btn small" disabled={fetching} onClick={() => void checkNew()}>Check for new chapters</button>
                </>
              ) : (
                <p>That's the last chapter for now.</p>
              )}
              <a class="btn small flow-prev" href={chapters} onClick={open(chapters)}>Back to the story</a>
            </div>
          )}
        </>
      )}
      {textOpen && <TextSheet onClose={() => setTextOpen(false)} />}
    </section>
  );
}
