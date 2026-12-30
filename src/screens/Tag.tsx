// Every thread in a forum section that carries a tag (from tapping a tag on a story).
import { getPage } from '../qq/fetcher';
import { parseForumPage } from '../qq/parse';
import { useLoginChanges } from '../qq/session';
import { forumHash, tagHash, tagPath, type Route } from '../routes';
import { go, restoreScroll, useFirstShow } from '../navigate';
import { useQQ } from '../useQQ';
import { usePullToRefresh } from '../usePullToRefresh';
import { TopBar } from '../components/TopBar';
import { Loading, Problem } from '../components/Status';
import { PageButtons } from '../components/PageButtons';
import { ThreadRow } from './Forum';

export function TagScreen({ route }: { route: Extract<Route, { kind: 'tag' }> }) {
  const { id, tag, page } = route;
  const loginChanges = useLoginChanges();
  const { data, error, loading, reload } = useQQ(
    async (fresh) => {
      const p = parseForumPage((await getPage(tagPath(id, tag, page), { fresh })).doc);
      // Pinned threads can show on every list: keep only those with the tag.
      return { ...p, threads: p.threads.filter((t) => !t.sticky || t.tags.some((x) => x.toLowerCase() === tag.toLowerCase())) };
    },
    [id, tag, page, loginChanges],
  );
  usePullToRefresh(() => reload(true));
  useFirstShow(data, () => restoreScroll());
  const pager = data && <PageButtons page={data.page} pages={data.pages} hrefFor={(p) => tagHash(id, tag, p)} onGo={go} />;
  const forum = forumHash(id);
  return (
    <section class="page tag-page">
      <TopBar
        title={`Tag: ${tag}`}
        over={data?.title ? <a href={forum} onClick={(e) => { e.preventDefault(); go(forum); }}>‹ {data.title}</a> : undefined}
      />
      {loading && !data && <Loading />}
      {error && <Problem error={error} onRetry={() => void reload(true)} />}
      {data && (
        <>
          {pager}
          {data.threads.length ? (
            <ul class="list">{data.threads.map((t) => <ThreadRow key={t.id} t={t} />)}</ul>
          ) : (
            <div class="empty"><p class="empty-text">No stories with this tag here.</p></div>
          )}
          {pager}
        </>
      )}
    </section>
  );
}
