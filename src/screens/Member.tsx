// A member's full profile: facts, the stories and threads they started, their
// posts, and what they wrote about themselves. Read-only.
import { getPage, QQError } from '../qq/fetcher';
import { memberSearchPath, parseAbout } from '../qq/member';
import { isNoResults, isResultsPath, parseSearchResults, resultsPage, type SearchResults } from '../qq/search';
import { useLoginChanges } from '../qq/session';
import { memberHash, type Route } from '../routes';
import { go } from '../navigate';
import { useQQ } from '../useQQ';
import { usePullToRefresh } from '../usePullToRefresh';
import { TopBar } from '../components/TopBar';
import { Loading } from '../components/Status';
import { Content } from '../components/Content';
import { PageButtons } from '../components/PageButtons';
import { loadProfile, MemberProblem, ProfileHead } from '../components/MemberSheet';
import { ResultRow } from './Search';
import { FollowButton } from './Authors';
import { authorSeen } from '../checks/store';
import { storyKey } from '../reading/store';
import { useEffect } from 'preact/hooks';

type MemberRoute = Extract<Route, { kind: 'member' }>;
const TITLES = { threads: 'Stories and threads', posts: 'All posts', about: 'About' } as const;
const EMPTY: SearchResults = { page: 1, pages: 1, results: [], url: '' };

function Home({ id }: { id: string }) {
  const login = useLoginChanges();
  const { data, error, loading, reload } = useQQ((fresh) => loadProfile(id, fresh), [id, login]);
  usePullToRefresh(() => reload(true));
  return (
    <section class="page">
      <TopBar title="Profile" />
      {loading && !data && <Loading />}
      {error && <MemberProblem error={error} onRetry={() => void reload(true)} />}
      {data && <ProfileHead p={data} name="" />}
      {data?.name && <div class="follow-line"><FollowButton id={id} name={data.name} /></div>}
      {data && (
        <ul class="list links">
          {(['threads', 'posts', 'about'] as const).map((v) => (
            <li class="row" key={v}>
              <a class="row-main" href={memberHash(id, v)} onClick={(e) => { e.preventDefault(); go(memberHash(id, v)); }}>
                <span class="row-title">{TITLES[v]}</span><span class="row-go">›</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Written({ id, view, r }: { id: string; view: 'threads' | 'posts'; r?: string }) {
  const login = useLoginChanges();
  const address = r && isResultsPath(r) ? r : memberSearchPath(id, view);
  const { data, error, loading, reload } = useQQ(async (fresh) => {
    try {
      const page = await getPage(address, { fresh });
      return parseSearchResults(page.doc, page.url);
    } catch (e) {
      if (e instanceof QQError && isNoResults(e.message)) return EMPTY;
      throw e;
    }
  }, [address, login]);
  usePullToRefresh(() => reload(true));
  useEffect(() => {
    if (data && view === 'threads') void authorSeen(storyKey(id)); // the new ones are on show here
  }, [data]);
  const pager = data?.url ? (
    <PageButtons page={data.page} pages={data.pages} hrefFor={(p) => memberHash(id, view, resultsPage(data.url, p))} onGo={go} />
  ) : null;
  return (
    <section class="page">
      <TopBar title={TITLES[view]} />
      {loading && !data && <Loading />}
      {error && <MemberProblem error={error} onRetry={() => void reload(true)} />}
      {data && (
        <section class="group">
          {pager}
          {data.results.length ? (
            <ul class="list">{data.results.map((x, i) => <ResultRow key={`${x.href ?? x.title}-${i}`} r={x} />)}</ul>
          ) : (
            <div class="empty"><p class="empty-heading">Nothing to show</p><p class="empty-text">QQ lists nothing here that you can see.</p></div>
          )}
          {pager}
        </section>
      )}
    </section>
  );
}

function About({ id }: { id: string }) {
  const login = useLoginChanges();
  const { data, error, loading, reload } = useQQ(async (fresh) => parseAbout((await getPage(`/members/${id}/about`, { fresh })).doc), [id, login]);
  usePullToRefresh(() => reload(true));
  return (
    <section class="page">
      <TopBar title="About" />
      {loading && !data && <Loading />}
      {error && <MemberProblem error={error} onRetry={() => void reload(true)} />}
      {data?.map((p, i) => (
        <section class="story-card about-part" key={i}>
          {p.heading && <h2 class="about-heading">{p.heading}</h2>}
          {p.facts.length > 0 && (
            <dl class="about-facts">
              {p.facts.map((f, k) => <div key={k}><dt>{f.label}</dt><dd><Content content={f.value} /></dd></div>)}
            </dl>
          )}
          {p.text && <Content content={p.text} />}
        </section>
      ))}
      {data && !data.length && <div class="empty"><p class="empty-text">Nothing written here.</p></div>}
    </section>
  );
}

export function MemberScreen({ route }: { route: MemberRoute }) {
  if (route.view === 'about') return <About id={route.id} />;
  if (route.view === 'threads' || route.view === 'posts') return <Written id={route.id} view={route.view} r={route.r} />;
  return <Home id={route.id} />;
}
