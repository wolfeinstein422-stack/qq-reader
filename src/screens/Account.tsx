// Account page: QQ profile picture, name, join date, message count, links to
// Library and History, and Log out (with "Are you sure?").
import { getPage } from '../qq/fetcher';
import { parseMember } from '../qq/parse';
import { useSession } from '../qq/session';
import { useQQ } from '../useQQ';
import { usePullToRefresh } from '../usePullToRefresh';
import { go } from '../navigate';
import { askLogOut, logIn } from '../auth';
import { TopBar } from '../components/TopBar';
import { Loading, Problem } from '../components/Status';
import { Initials } from '../components/Initials';

function LoggedIn({ userId, name }: { userId?: string; name?: string }) {
  const { data, error, loading, reload } = useQQ(
    async (fresh) => (userId ? parseMember((await getPage(`/members/${userId}/`, { fresh })).doc) : undefined),
    [userId],
  );
  usePullToRefresh(() => reload(true));
  const shownName = data?.name || name || 'Your account';
  return (
    <>
      {loading && !data && <Loading />}
      {error && <Problem error={error} onRetry={() => void reload(true)} />}
      <div class="profile">
        {data?.avatar ? (
          <img class="profile-pic" src={data.avatar} alt="" width={96} height={96} referrerpolicy="no-referrer" />
        ) : (
          <span class="profile-pic"><Initials name={shownName} /></span>
        )}
        <div class="profile-name">{shownName}</div>
        <dl class="profile-stats">
          {data?.joined && (
            <div><dt>Joined</dt><dd>{data.joined.label}</dd></div>
          )}
          {data?.messages && (
            <div><dt>Messages</dt><dd>{data.messages}</dd></div>
          )}
        </dl>
      </div>
      <ul class="list links">
        <li class="row"><a class="row-main" href="#/library" onClick={(e) => { e.preventDefault(); go('#/library'); }}><span class="row-title">Library</span><span class="row-go">›</span></a></li>
        <li class="row"><a class="row-main" href="#/history" onClick={(e) => { e.preventDefault(); go('#/history'); }}><span class="row-title">History</span><span class="row-go">›</span></a></li>
      </ul>
      <button type="button" class="btn danger wide-btn" onClick={askLogOut}>Log out</button>
    </>
  );
}

export function AccountScreen() {
  const session = useSession();
  // First visit before any QQ page was read: ask QQ once (its front page).
  const check = useQQ(async (fresh) => (session.known ? null : getPage('/', { fresh })), [session.known]);
  return (
    <section class="page">
      <TopBar title="Account" />
      {!session.known ? (
        check.error ? <Problem error={check.error} onRetry={() => void check.reload(true)} /> : <Loading />
      ) : session.loggedIn ? (
        <LoggedIn userId={session.userId} name={session.name} />
      ) : (
        <div class="empty">
          <p class="empty-heading">Not logged in</p>
          <p class="empty-text">Log in to see your account and the NSFW sections. You log in on QQ's own page; the app never sees or saves your password.</p>
          <div class="problem-actions">
            <button type="button" class="btn primary" onClick={() => void logIn()}>Log in</button>
          </div>
        </div>
      )}
    </section>
  );
}
