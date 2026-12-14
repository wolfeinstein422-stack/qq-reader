// Watched threads (step 3.2): the member's watched list from QQ, read-only.
// Library tab, beside "My stories". Needs the owner to be logged in.
import { useState } from 'preact/hooks';
import { getPage } from '../qq/fetcher';
import { parseWatchedPage } from '../qq/parse';
import { useLoginChanges, useSession } from '../qq/session';
import { logIn } from '../auth';
import { watchedHash, watchedQQPath } from '../routes';
import { go, restoreScroll, useFirstShow } from '../navigate';
import { useQQ } from '../useQQ';
import { usePullToRefresh } from '../usePullToRefresh';
import { TopBar } from '../components/TopBar';
import { Loading, Problem } from '../components/Status';
import { PageButtons } from '../components/PageButtons';
import { LibrarySwitch } from '../components/LibrarySwitch';
import { ThreadRow } from './Forum';
import { markAllSeen, newBadge, useSeenChanges } from '../reading/seen';

function LoggedOut() {
  return (
    <div class="empty">
      <p class="empty-heading">Log in to see your watched threads</p>
      <p class="empty-text">Threads you watch on QQ show here, newest activity first. The app only reads the list; it never watches or unwatches anything.</p>
      <div class="problem-actions">
        <button type="button" class="btn primary" onClick={() => void logIn()}>
          Log in
        </button>
      </div>
    </div>
  );
}

function WatchedList({ page }: { page: number }) {
  const loginChanges = useLoginChanges();
  const [onlyNew, setOnlyNew] = useState(false);
  const { data, error, loading, reload } = useQQ(
    async (fresh) => parseWatchedPage((await getPage(watchedQQPath(page), { fresh })).doc),
    [page, loginChanges],
  );
  usePullToRefresh(() => reload(true));
  useFirstShow(data, () => restoreScroll());
  useSeenChanges();
  const shown = data ? (onlyNew ? data.threads.filter((t) => newBadge(t)) : data.threads) : [];
  const fresh = data?.threads.filter((t) => newBadge(t)).length ?? 0;
  const pager = data && <PageButtons page={data.page} pages={data.pages} hrefFor={watchedHash} onGo={go} />;
  return (
    <>
      {loading && !data && <Loading />}
      {error && <Problem error={error} onRetry={() => void reload(true)} />}
      {data && (
        <section class="group">
          {data.threads.length > 0 && (
            <label class="save-pics watched-filter">
              <input type="checkbox" checked={onlyNew} onChange={(e) => setOnlyNew((e.target as HTMLInputElement).checked)} />
              <span>Only threads with new posts{fresh ? ` (${fresh})` : ''}</span>
            </label>
          )}
          {fresh > 0 || data.threads.some((t) => newBadge(t)) ? (
            <div class="watched-tools">
              <button type="button" class="btn small" onClick={() => markAllSeen(data.threads)}>
                Mark this page read
              </button>
              <span class="muted small-note">In the app only; QQ isn't changed.</span>
            </div>
          ) : null}
          {pager}
          {shown.length ? (
            <ul class="list">
              {shown.map((t) => (
                <ThreadRow key={t.id} t={t} />
              ))}
            </ul>
          ) : (
            <div class="empty">
              <p class="empty-text">
                {data.threads.length ? 'No new posts in your watched threads on this page.' : "You aren't watching any threads on QQ yet."}
              </p>
            </div>
          )}
          {pager}
        </section>
      )}
    </>
  );
}

export function WatchedScreen({ page }: { page: number }) {
  const session = useSession();
  return (
    <section class="page watched-page">
      <TopBar title="Library" over="Watched threads on QQ" />
      <LibrarySwitch on="watched" />
      {session.known && !session.loggedIn ? <LoggedOut /> : <WatchedList page={page} />}
    </section>
  );
}
