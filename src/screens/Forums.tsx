// Forums page: QQ's sections grouped like on QQ (Writing, Off-Topic, …).
import { useEffect } from 'preact/hooks';
import { getPage } from '../qq/fetcher';
import { parseForumIndex } from '../qq/parse';
import { useSession } from '../qq/session';
import { useQQ } from '../useQQ';
import { usePullToRefresh } from '../usePullToRefresh';
import { restoreScroll } from '../navigate';
import { logIn } from '../auth';
import { TopBar } from '../components/TopBar';
import { Loading, Problem } from '../components/Status';
import { ForumRow } from '../components/ForumRow';

export function ForumsScreen() {
  const session = useSession();
  const { data, error, loading, reload } = useQQ(async (fresh) => parseForumIndex((await getPage('/', { fresh })).doc), [session.loggedIn]);
  usePullToRefresh(() => reload(true));
  useEffect(() => {
    if (data) restoreScroll();
  }, [data]);

  return (
    <section class="page">
      <TopBar title="Forums" />
      {loading && !data && <Loading />}
      {error && <Problem error={error} onRetry={() => void reload(true)} />}
      {data?.map((s) => (
        <section class="group" key={s.title}>
          <h2 class="group-title">{s.title}</h2>
          <ul class="list">
            {s.forums.map((f) => (
              <ForumRow key={f.id} f={f} />
            ))}
          </ul>
        </section>
      ))}
      {data && session.known && !session.loggedIn && (
        <button type="button" class="login-line" onClick={() => void logIn()}>
          <span>Log in to see more sections</span>
          <span class="login-line-go">Log in ›</span>
        </button>
      )}
    </section>
  );
}
