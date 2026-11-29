// Forums page: QQ's sections grouped like on QQ (Writing, Off-Topic, …).
import { getPage } from '../qq/fetcher';
import { parseForumIndex } from '../qq/parse';
import { useLoginChanges, useSession } from '../qq/session';
import { useQQ } from '../useQQ';
import { usePullToRefresh } from '../usePullToRefresh';
import { restoreScroll, useFirstShow } from '../navigate';
import { logIn } from '../auth';
import { TopBar } from '../components/TopBar';
import { Loading, Problem } from '../components/Status';
import { ForumRow } from '../components/ForumRow';

export function ForumsScreen() {
  const session = useSession();
  const loginChanges = useLoginChanges();
  const { data, error, loading, reload } = useQQ(async (fresh) => parseForumIndex((await getPage('/', { fresh })).doc), [loginChanges]);
  usePullToRefresh(() => reload(true));
  useFirstShow(data, () => restoreScroll());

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
