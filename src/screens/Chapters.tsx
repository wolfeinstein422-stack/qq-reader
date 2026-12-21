// A story's chapter list: story info, QQ's chapter groups, and one row per chapter.
import { getPage } from '../qq/fetcher';
import { chapterListPath, MAIN_GROUP, parseChapterList, readerPageFor, type Chapter, type ChapterList } from '../qq/chapters';
import { useLoginChanges } from '../qq/session';
import { bookmarksHash, chaptersHash, forumHash, readHash, threadHash, type Route } from '../routes';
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
import { useEffect } from 'preact/hooks';

type ChaptersRoute = Extract<Route, { kind: 'chapters' }>;

/** Where tapping a chapter goes. Main chapters open on QQ's reader page, when we can tell which one holds them. */
function chapterHash(list: ChapterList, index: number, c: Chapter): string {
  const opts: { group: number; r?: number } = { group: list.group };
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

export function ChaptersScreen({ route }: { route: ChaptersRoute }) {
  const loginChanges = useLoginChanges();
  const { data, error, loading, reload } = useQQ(
    async (fresh) => {
      const first = chapterListPath(route.id, route.group);
      let page = await getPage(first, { fresh });
      let list = parseChapterList(page.doc, page.url, route.group);
      if (route.page > 1 && list.pages > 1) {
        page = await getPage(list.pagePath(Math.min(route.page, list.pages)), { fresh });
        list = parseChapterList(page.doc, page.url, route.group);
      }
      return list;
    },
    [route.id, route.group, route.page, loginChanges],
  );
  usePullToRefresh(() => reload(true));
  useFirstShow(data, () => restoreScroll());

  const id = data?.id || route.id;
  const forum = data?.forum;
  const reading = useReading(route.id);
  const marks = useBookmarks(route.id);
  const spot = reading.spot;
  useRecordVisit(data ? { id: data.id || route.id, title: data.title, story: true } : null);
  // The chapter list shows every chapter, so new chapters have been seen.
  useEffect(() => {
    if (data) {
      markSeen(data.id || route.id);
      void storySeen(storyKey(data.id || route.id));
    }
  }, [data]);
  // Keep a listed story's title and author current (QQ titles get edited).
  useEffect(() => {
    if (data) updateLibraryInfo(data.id || route.id, data.title, data.author);
  }, [data]);
  const saved = useSavedStory(route.id);
  // Continue: the saved spot, or the next chapter once that one was read to the end.
  let cont: { href: string; title: string; pct: number; next?: boolean } | null = spot ? { href: placeHash(spot), title: spot.chapter, pct: spot.pct } : null;
  if (spot && data && spot.pct >= 100) {
    const i = data.chapters.findIndex((c) => c.post === spot.post);
    const next = i >= 0 ? data.chapters[i + 1] : undefined;
    if (next) cont = { href: chapterHash(data, i + 1, next), title: next.title, pct: 0, next: true };
  }
  return (
    <section class="page chapters-page">
      <TopBar
        title={data?.title || 'Chapters'}
        over={forum ? <a href={forumHash(forum.id)} onClick={open(forumHash(forum.id))}>{forum.title}</a> : undefined}
        actions={
          <a class="btn small marks-btn" href={bookmarksHash(id)} aria-label={`Bookmarks (${marks.length})`} onClick={open(bookmarksHash(id))}>
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 3h12v18l-6-4-6 4z" stroke="currentColor" stroke-width="2" stroke-linejoin="round" fill="none" />
            </svg>
            {marks.length}
          </a>
        }
      />
      {cont && (
        <a class="continue-card" href={cont.href} onClick={open(cont.href)}>
          <span class="continue-label">▶ Continue reading</span>
          <span class="continue-chapter">{cont.title}</span>
          <span class="continue-bar" aria-hidden="true"><span style={{ width: `${cont.pct}%` }} /></span>
          <span class="continue-meta">{cont.next ? 'Next chapter' : cont.pct >= 100 ? 'Finished' : `about ${cont.pct}%`} · last read {savedLabel(spot!.at)}</span>
        </a>
      )}
      {loading && !data && <Loading />}
      {error && <Problem error={error} onRetry={() => void reload(true)} />}
      {data && (
        <>
          <div class="story-card">
            {data.author && <p class="story-by">by <MemberName id={data.member} name={data.author} class="story-author" /></p>}
            {data.info.length > 0 && (
              <dl class="story-info">
                {data.info.map((x) => (
                  <div key={x.label}>
                    <dt>{x.label}</dt>
                    <dd>{x.when ? timeLabel(x.when) : x.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <a class="btn small story-thread" href={threadHash(id)} onClick={open(threadHash(id))}>Open thread</a>
            <LibraryButton thread={id} title={data.title} author={data.author} />
            <SaveStoryPanel thread={id} />
          </div>

          {data.groups.length > 1 && (
            <nav class="chips group-chips" aria-label="Chapter groups">
              {data.groups.map((g) => (
                <a
                  key={g.id}
                  class={g.id === data.group ? 'chip on' : 'chip'}
                  href={chaptersHash(id, g.id)}
                  aria-current={g.id === data.group ? 'page' : undefined}
                  onClick={open(chaptersHash(id, g.id))}
                >
                  {g.label}
                </a>
              ))}
            </nav>
          )}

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
                        {c.isNew && <span class="badge">New</span>}
                        {c.title}
                      </span>
                      <span class="row-meta">
                        {c.words && <span>{c.words} words</span>}
                        {c.when && <span>{timeLabel(c.when)}</span>}
                      </span>
                    </a>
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
