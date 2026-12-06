// A story's chapter list: story info, QQ's chapter groups, and one row per chapter.
import { getPage } from '../qq/fetcher';
import { chapterListPath, MAIN_GROUP, parseChapterList, readerPageFor, type Chapter, type ChapterList } from '../qq/chapters';
import { useLoginChanges } from '../qq/session';
import { chaptersHash, forumHash, readHash, threadHash, type Route } from '../routes';
import { go, restoreScroll, useFirstShow } from '../navigate';
import { useQQ } from '../useQQ';
import { usePullToRefresh } from '../usePullToRefresh';
import { timeLabel } from '../ui/format';
import { TopBar } from '../components/TopBar';
import { Loading, Problem } from '../components/Status';
import { PageButtons } from '../components/PageButtons';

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
  return (
    <section class="page chapters-page">
      <TopBar
        title={data?.title || 'Chapters'}
        over={forum ? <a href={forumHash(forum.id)} onClick={open(forumHash(forum.id))}>{forum.title}</a> : undefined}
      />
      {loading && !data && <Loading />}
      {error && <Problem error={error} onRetry={() => void reload(true)} />}
      {data && (
        <>
          <div class="story-card">
            {data.author && <p class="story-by">by <span class="story-author">{data.author}</span></p>}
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
