// A thread page: its posts, read-only, page by page.
import { useEffect, useState } from 'preact/hooks';
import { memo } from 'preact/compat';
import { getPage } from '../qq/fetcher';
import { parseThreadPage, type Post } from '../qq/parse';
import { useLoginChanges } from '../qq/session';
import { chaptersHash, forumHash, postsHash, qqPathFor, type Route } from '../routes';
import { placeHash, useReading } from '../reading/store';
import { go, hasSavedScroll, restoreScroll, scrollToPost, useFirstShow } from '../navigate';
import { useQQ } from '../useQQ';
import { useRecordVisit } from '../history/store';
import { markSeen } from '../reading/seen';
import { usePullToRefresh } from '../usePullToRefresh';
import { timeLabel } from '../ui/format';
import { MemberName } from '../components/MemberSheet';
import { TopBar } from '../components/TopBar';
import { TextButton, TextSheet } from '../components/TextSettings';
import { FindBar, FindButton } from '../components/FindBar';
import { Loading, Problem } from '../components/Status';
import { PageButtons } from '../components/PageButtons';
import { Initials } from '../components/Initials';
import { Content } from '../components/Content';

type ThreadRoute = Extract<Route, { kind: 'thread' | 'post' }>;

// Drawn once per post: a settings change or a tap that shows the menu doesn't rebuild every post.
const PostView = memo(function PostView({ p }: { p: Post }) {
  return (
    <article class={p.threadmark ? 'post marked' : 'post'} id={`post-${p.id}`}>
      {p.threadmark && <div class="post-mark">{p.threadmark}</div>}
      <header class="post-head">
        <MemberName id={p.member} name={p.author} class="post-by">
          <Initials name={p.author} />
          <span class="post-who">
            <span class="post-name">
              {p.author}
              {p.isStarter && <span class="badge author">Author</span>}
            </span>
            <span class="post-when">{timeLabel(p.when)}</span>
          </span>
        </MemberName>
        {p.number && <span class="post-num">{p.number}</span>}
      </header>
      <Content content={p.body} />
      {p.reactions && p.reactions.count > 0 && (
        <footer class="post-foot" aria-label="Reactions">
          <span class="react-icon" aria-hidden="true">♥</span>
          <span>{p.reactions.kinds.join(', ') || 'Reactions'}</span>
          <span class="react-count">{p.reactions.count}</span>
        </footer>
      )}
    </article>
  );
});

/** A thread opened without naming a page or post: a story goes to its overview instead of its posts. */
export function ThreadScreen({ route }: { route: ThreadRoute }) {
  const loginChanges = useLoginChanges();
  const key = qqPathFor(route);
  const { data, error, loading, reload } = useQQ(
    async (fresh) => {
      const page = await getPage(key, { fresh });
      return parseThreadPage(page.doc, page.url);
    },
    [key, loginChanges],
  );
  const overview = route.kind === 'thread' && !route.posts && !route.post && !route.latest && data?.isStory && data.id;
  useEffect(() => {
    // Replaces this address, so Back goes to where the thread was opened from.
    if (overview) location.replace(chaptersHash(overview));
  }, [overview]);
  usePullToRefresh(() => reload(true));

  useFirstShow(overview ? undefined : data, () => {
    if (hasSavedScroll()) restoreScroll(); // Back to this page: where the owner was, not the linked post again.
    else if (route.post) scrollToPost(route.post);
    else if (route.kind === 'thread' && route.latest) document.querySelector('.post:last-of-type')?.scrollIntoView();
  });

  const id = data?.id || (route.kind === 'thread' ? route.id : '');
  useRecordVisit(data && !overview ? { id, title: data.title, story: data.isStory, page: data.page } : null);
  // On the newest page the owner has seen every reply: no "New" badge until more come.
  useEffect(() => {
    if (data && !overview && data.page >= data.pages) markSeen(id);
  }, [data]);
  const spot = useReading(id).spot;
  const storyHref = spot ? placeHash(spot) : chaptersHash(id);
  const hrefFor = (p: number) => postsHash(id, p);
  const [textOpen, setTextOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(false);
  const forum = data?.forum;
  if (overview) return <section class="page"><Loading /></section>;
  return (
    <section class="page thread-page">
      {findOpen && data && (
        <FindBar root={() => document.querySelector('.thread-page .posts')} version={data} onClose={() => setFindOpen(false)} />
      )}
      <TopBar
        title={data?.title || 'Thread'}
        over={
          forum ? (
            <a href={forumHash(forum.id)} onClick={(e) => { e.preventDefault(); go(forumHash(forum.id)); }}>
              {forum.title}
            </a>
          ) : undefined
        }
        actions={
          <>
            {data?.posts.length ? <FindButton onClick={() => setFindOpen(true)} /> : null}
            <TextButton onClick={() => setTextOpen(true)} />
            {data?.isStory && id && (
              <a class="btn small chapters-btn" href={storyHref} onClick={(e) => { e.preventDefault(); go(storyHref); }}>
                {spot ? 'Continue' : 'Chapters'}
              </a>
            )}
          </>
        }
      />
      {loading && !data && <Loading />}
      {error && <Problem error={error} onRetry={() => void reload(true)} />}
      {data && (
        <>
          <PageButtons page={data.page} pages={data.pages} hrefFor={hrefFor} onGo={go} />
          {data.posts.length ? (
            <div class="posts">
              {data.posts.map((p) => (
                <PostView key={p.id} p={p} />
              ))}
            </div>
          ) : (
            <div class="empty"><p class="empty-text">No posts on this page.</p></div>
          )}
          <PageButtons page={data.page} pages={data.pages} hrefFor={hrefFor} onGo={go} wide />
        </>
      )}
      {textOpen && <TextSheet onClose={() => setTextOpen(false)} />}
    </section>
  );
}
