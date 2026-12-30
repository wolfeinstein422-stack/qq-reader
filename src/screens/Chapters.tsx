// A story's overview, like the top of its page on QQ: tags, facts, description,
// then QQ's chapter groups as tabs and one row per chapter.
import { getPage, QQError } from '../qq/fetcher';
import { chapterListPath, MAIN_GROUP, parseChapterList, readerPageFor, type Chapter, type ChapterList } from '../qq/chapters';
import { useLoginChanges } from '../qq/session';
import { bookmarksHash, chaptersHash, forumHash, postsHash, readHash, tagHash, type Route } from '../routes';
import { placeHash, useBookmarks, useReading } from '../reading/store';
import { savedLabel } from '../ui/format';
import { go, restoreScroll, useFirstShow } from '../navigate';
import { useQQ } from '../useQQ';
import { usePullToRefresh } from '../usePullToRefresh';
import { timeLabel } from '../ui/format';
import { MemberName } from '../components/MemberSheet';
import { TopBar } from '../components/TopBar';
import { Loading, Problem } from '../components/Status';
import { PageButtons } from '../components/PageButtons';
import { SaveStoryPanel } from '../components/SaveButtons';
import { useSavedStory } from '../offline/store';
import { LibraryButton } from '../components/LibraryButton';
import { updateLibraryInfo } from '../library/store';
import { useRecordVisit } from '../history/store';
import { markSeen } from '../reading/seen';
import { storySeen } from '../checks/store';
import { storyKey } from '../reading/store';
import { useEffect, useRef, useState } from 'preact/hooks';
import { parseOverview, type Overview } from '../qq/overview';
import { Content } from '../components/Content';

type ChaptersRoute = Extract<Route, { kind: 'chapters' }>;

/** Where tapping a chapter goes. Main chapters open on QQ's reader page, when we can tell which one holds them. */
function chapterHash(list: ChapterList, index: number, c: Chapter, flow?: boolean): string {
  const opts: { group: number; r?: number; flow?: boolean } = { group: list.group, flow };
  if (list.group === MAIN_GROUP) {
    // Chapters before this list page: only known if every list page holds the same number as this one.
    const before = list.page === 1 ? 0 : list.page < list.pages ? (list.page - 1) * list.chapters.length : -1;
    if (before >= 0) opts.r = readerPageFor(before + index + 1);
  }
  return readHash(list.id, c.post, opts);
}

const open = (href: string) => (e: Event) => {
  e.preventDefault();
  go(href);
};

/** The author's description; a long one starts folded, so the chapters stay near. */
function Description({ over }: { over: Overview }) {
  const box = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (el && !open) setLong(el.scrollHeight > el.clientHeight + 4);
  }, [over]);
  return (
    <div class="story-about">
      <div ref={box} class={open ? 'story-about-text' : 'story-about-text folded'}>
        <Content content={over.description} />
      </div>
      {long && (
        <button type="button" class="story-more" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Show less' : 'Show more'}
        </button>
      )}
    </div>
  );
}

export function ChaptersScreen({ route }: { route: ChaptersRoute }) {
  const loginChanges = useLoginChanges();
  // The story's first page (facts, tags, description). Without it, e.g. offline,
  // the chapter list page still shows its own facts.
  const first = useRef<Promise<Overview | null>>(Promise.resolve(null));
  const noConnection = useRef(false);
  const shown = useRef<Overview | null>(null);
  const top = useQQ<Overview | null>(
    (fresh) => {
      noConnection.current = false;
      first.current = getPage(`/threads/${route.id}/`, { fresh })
        .then((p) => parseOverview(p.doc, p.url))
        .catch((e) => {
          noConnection.current = e instanceof QQError && e.kind === 'offline';
          return null;
        });
      // A refresh that got no answer leaves what's on screen alone.
      return first.current.then((o) => (shown.current = o ?? (noConnection.current ? shown.current : null)));
    },
    [route.id, loginChanges],
  );
  const { data, error, loading, reload } = useQQ(
    async (fresh) => {
      // Short stories: the first page already holds every chapter, so the list page isn't asked for.
      const over = await first.current;
      if (over?.complete && route.group === MAIN_GROUP && route.page === 1) return over.list;
      const path = chapterListPath(route.id, route.group);
      // QQ just didn't answer: show a saved list now rather than after another long wait.
      const copy = noConnection.current && !fresh ? await getPage(path, { offline: true }).catch(() => null) : null;
      let page = copy ?? (await getPage(path, { fresh }));
      let list = parseChapterList(page.doc, page.url, route.group);
      if (route.page > 1 && list.pages > 1) {
        page = await getPage(list.pagePath(Math.min(route.page, list.pages)), { fresh });
        list = parseChapterList(page.doc, page.url, route.group);
      }
      return list;
    },
    [route.id, route.group, route.page, loginChanges],
  );
  const refresh = async () => {
    const topOk = top.reload(true); // sets `first`, which the list waits for
    const listOk = await reload(true);
    return (await topOk) && listOk;
  };
  usePullToRefresh(refresh);
  useFirstShow(data, () => restoreScroll());

  const over = top.data ?? undefined;
  const facts = over?.list ?? data; // the first page has more facts than the list page
  const id = data?.id || route.id;
  const title = over?.title || data?.title || '';
  const author = facts?.author || data?.author || '';
  const forum = facts?.forum ?? data?.forum;
  const groups = data && data.groups.length > 1 ? data.groups : (over?.list.groups ?? data?.groups ?? []);
  const stats = data?.stats ?? (route.group === MAIN_GROUP ? over?.list.stats : undefined);
  const firstChapter = data && route.group === MAIN_GROUP && route.page === 1 ? data.chapters[0] : undefined;
  const reading = useReading(route.id);
  const marks = useBookmarks(route.id);
  const spot = reading.spot;
  useRecordVisit(data ? { id: data.id || route.id, title, story: true } : null);
  // The chapter list shows every chapter, so new chapters have been seen.
  useEffect(() => {
    if (data) {
      markSeen(data.id || route.id);
      void storySeen(storyKey(data.id || route.id));
    }
  }, [data]);
  // Keep a listed story's title and author current (QQ titles get edited).
  useEffect(() => {
    if (data) updateLibraryInfo(data.id || route.id, title, author);
  }, [data]);
  const saved = useSavedStory(route.id);
  // Continue: the saved spot, or the next chapter once that one was read to the end.
  let cont: { href: string; title: string; pct: number; next?: boolean } | null = spot ? { href: placeHash(spot), title: spot.chapter, pct: spot.pct } : null;
  if (spot && data && spot.pct >= 100) {
    const i = data.chapters.findIndex((c) => c.post === spot.post);
    const next = i >= 0 ? data.chapters[i + 1] : undefined;
    if (next) cont = { href: chapterHash(data, i + 1, next, spot.flow), title: next.title, pct: 0, next: true };
  }
  // Reader mode carries on from the reading spot, if it's in the chapter group on show.
  let flowHref: string | null = null;
  if (data?.chapters[0]) {
    const at = spot && spot.group === data.group ? spot : undefined;
    const i = at ? data.chapters.findIndex((c) => c.post === at.post) : -1;
    if (at && at.pct < 100) flowHref = placeHash({ ...at, flow: true });
    else if (at && data.chapters[i + 1] && i >= 0) flowHref = chapterHash(data, i + 1, data.chapters[i + 1]!, true);
    // Finished, and its neighbours are on another page of the list: Reader mode finds the next one itself.
    else if (at && data.pages > 1) flowHref = placeHash({ ...at, flow: true });
    else flowHref = chapterHash(data, 0, data.chapters[0], true);
  }
  return (
    <section class="page chapters-page">
      <TopBar
        title={
          over?.labels.length ? (
            <>
              <span class="title-label">{over.labels.join(' ')}</span> {title}
            </>
          ) : (
            title || 'Chapters'
          )
        }
        over={forum ? <a href={forumHash(forum.id)} onClick={open(forumHash(forum.id))}>‹ {forum.title}</a> : undefined}
      />
      {facts && (
        <>
          <div class="story-by">
            {author && <MemberName id={facts.member ?? data?.member} name={author} class="story-author" />}
            {over?.started && <span>· {timeLabel(over.started)}</span>}
            {over?.tags.map((t) =>
              t.forum ? (
                <a class="chip small tag" key={t.name} href={tagHash(t.forum, t.name)} aria-label={`Stories tagged ${t.name}`} onClick={open(tagHash(t.forum, t.name))}>{t.name}</a>
              ) : (
                <span class="chip small" key={t.name}>{t.name}</span>
              ),
            )}
          </div>
          {(facts.info.length > 0 || !!over?.description.length) && (
            <div class="story-card">
              {facts.info.length > 0 && (
                <dl class="story-info">
                  {facts.info.map((x) => (
                    <div key={x.label}>
                      <dt>{x.label}</dt>
                      <dd>{x.when ? timeLabel(x.when) : x.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {!!over?.description.length && <Description over={over} />}
            </div>
          )}
        </>
      )}
      {cont && (
        <a class="continue-card" href={cont.href} onClick={open(cont.href)}>
          <span class="continue-label">▶ Continue reading</span>
          <span class="continue-chapter">{cont.title}</span>
          <span class="continue-bar" aria-hidden="true"><span style={{ width: `${cont.pct}%` }} /></span>
          <span class="continue-meta">{cont.next ? 'Next chapter' : cont.pct >= 100 ? 'Finished' : `about ${cont.pct}%`} · last read {savedLabel(spot!.at)}</span>
        </a>
      )}
      {facts && (
        <div class="story-actions">
          {!cont && firstChapter && (
            <a class="btn small primary" href={chapterHash(data!, 0, firstChapter)} onClick={open(chapterHash(data!, 0, firstChapter))}>▶ Start reading</a>
          )}
          <LibraryButton thread={id} title={title} author={author} />
          <a class="btn small" href={postsHash(id)} onClick={open(postsHash(id))}>All posts</a>
          <a class="btn small marks-btn" href={bookmarksHash(id)} aria-label={`Bookmarks (${marks.length})`} onClick={open(bookmarksHash(id))}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 3h12v18l-6-4-6 4z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none" />
            </svg>
            {marks.length}
          </a>
          <SaveStoryPanel thread={id} />
        </div>
      )}
      {facts && (groups.length > 0 || stats || flowHref) && (
        <div class="story-box">
          {groups.length > 0 && (
            <nav class="story-tabs" aria-label="Chapter groups">
              {groups.map((g) => (
                <a
                  key={g.id}
                  class={g.id === route.group ? 'story-tab on' : 'story-tab'}
                  href={chaptersHash(id, g.id)}
                  aria-current={g.id === route.group ? 'page' : undefined}
                  onClick={open(chaptersHash(id, g.id))}
                >
                  {g.label}
                </a>
              ))}
            </nav>
          )}
          {stats && (
            <details class="story-stats">
              <summary>{stats.label}</summary>
              {stats.rows.map((r) => <p key={r.name}><span>{r.name}</span><span>{r.total}</span></p>)}
            </details>
          )}
          {flowHref && (
            <div class="story-mode">
              <span>{groups.find((g) => g.id === route.group)?.label ?? 'Threadmarks'}</span>
              <a class="btn small" href={flowHref} onClick={open(flowHref)}>📖 Reader mode</a>
            </div>
          )}
        </div>
      )}
      {loading && !data && <Loading />}
      {error && <Problem error={error} onRetry={() => void refresh()} />}
      {data && (
        <>
          <PageButtons page={data.page} pages={data.pages} hrefFor={(p) => chaptersHash(id, data.group, p)} onGo={go} />
          {data.chapters.length ? (
            <ol class="list chapter-list">
              {data.chapters.map((c, i) => {
                const href = chapterHash(data, i, c);
                const here = spot?.post === c.post && spot.pct < 100;
                const done = !here && reading.done.has(c.post);
                return (
                  <li class="row chapter-row" key={c.post} style={c.depth ? { paddingLeft: `${c.depth * 16}px` } : undefined}>
                    <a class="row-main" href={href} onClick={open(href)}>
                      <span class="row-title">
                        {c.title}
                      </span>
                      <span class="row-meta">
                        {c.words && <span>{c.words} words</span>}
                        {c.when && <span>{timeLabel(c.when)}</span>}
                      </span>
                    </a>
                    {c.isNew && <span class="badge new chapter-new">New</span>}
                    {here && <span class="chapter-mark here" role="img" title="Reading now" aria-label="Reading now">●</span>}
                    {done && <span class="chapter-mark done" role="img" title="Read" aria-label="Read">✓</span>}
                    {saved?.posts[c.post] && <span class="chapter-mark saved" role="img" title="Saved for offline" aria-label="Saved for offline">⬇</span>}
                  </li>
                );
              })}
            </ol>
          ) : (
            <div class="empty"><p class="empty-text">No chapters here.</p></div>
          )}
          <PageButtons page={data.page} pages={data.pages} hrefFor={(p) => chaptersHash(id, data.group, p)} onGo={go} wide />
        </>
      )}
    </section>
  );
}
