// One forum: its sub-forums, then its threads (stickies on top), page by page.
import { useEffect } from 'preact/hooks';
import { getPage } from '../qq/fetcher';
import { parseForumPage, type ThreadItem } from '../qq/parse';
import { useSession } from '../qq/session';
import { forumHash, qqPathFor, threadHash } from '../routes';
import { go, restoreScroll } from '../navigate';
import { useQQ } from '../useQQ';
import { usePullToRefresh } from '../usePullToRefresh';
import { timeLabel } from '../ui/format';
import { TopBar } from '../components/TopBar';
import { Loading, Problem } from '../components/Status';
import { ForumRow } from '../components/ForumRow';
import { PageButtons } from '../components/PageButtons';
import { Star } from '../components/Star';

/** Stories open on page 1; chat threads open on their newest page. */
export function openHashFor(t: ThreadItem): string {
  return threadHash(t.id, t.isStory ? 1 : t.lastPage);
}

function ThreadRow({ t }: { t: ThreadItem }) {
  const href = openHashFor(t);
  return (
    <li class={t.sticky ? 'row thread-row sticky' : 'row thread-row'}>
      <a class="row-main" href={href} onClick={(e) => { e.preventDefault(); go(href); }}>
        <span class="row-title">
          {t.sticky && <span class="badge">Sticky</span>}
          {t.labels.map((l) => (
            <span class="badge label" key={l}>{l}</span>
          ))}
          {t.title}
        </span>
        <span class="row-meta">
          <span>{t.author}</span>
          {t.words && <span>{t.words}</span>}
          {t.replies && <span>{t.replies} replies</span>}
        </span>
        <span class="row-meta muted">
          {t.lastUpdate && <span>Updated {timeLabel(t.lastUpdate)}</span>}
          {t.lastBy && t.lastBy !== t.author && <span>by {t.lastBy}</span>}
        </span>
        {t.tags.length > 0 && (
          <span class="chips">
            {t.tags.slice(0, 8).map((tag) => (
              <span class="chip small" key={tag}>{tag}</span>
            ))}
            {t.tags.length > 8 && <span class="chip small">+{t.tags.length - 8}</span>}
          </span>
        )}
      </a>
    </li>
  );
}

export function ForumScreen({ id, page }: { id: string; page: number }) {
  const session = useSession();
  const { data, error, loading, reload } = useQQ(
    async (fresh) => parseForumPage((await getPage(qqPathFor({ kind: 'forum', id, page }), { fresh })).doc),
    [id, page, session.loggedIn],
  );
  usePullToRefresh(() => reload(true));
  useEffect(() => {
    if (data) restoreScroll();
  }, [data]);

  const title = data?.title || 'Forum';
  const pager = data && (
    <PageButtons page={data.page} pages={data.pages} hrefFor={(p) => forumHash(id, p)} onGo={go} />
  );
  return (
    <section class="page">
      <TopBar title={title} actions={data?.title ? <Star id={id} title={data.title} /> : undefined} />
      {loading && !data && <Loading />}
      {error && <Problem error={error} onRetry={() => void reload(true)} />}
      {data && data.subforums.length > 0 && (
        <section class="group">
          <h2 class="group-title">Sub-forums</h2>
          <ul class="list">
            {data.subforums.map((f) => (
              <ForumRow key={f.id} f={f} />
            ))}
          </ul>
        </section>
      )}
      {data && (
        <section class="group">
          {data.subforums.length > 0 && <h2 class="group-title">Threads</h2>}
          {pager}
          {data.threads.length ? (
            <ul class="list">
              {data.threads.map((t) => (
                <ThreadRow key={t.id} t={t} />
              ))}
            </ul>
          ) : (
            <div class="empty"><p class="empty-text">No threads here.</p></div>
          )}
          {pager}
        </section>
      )}
    </section>
  );
}
