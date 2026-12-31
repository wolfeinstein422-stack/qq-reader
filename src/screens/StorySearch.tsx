// Search inside a whole saved story: every chapter kept on the phone. Tap a
// match to open the chapter at that line. Needs no internet.
import { useEffect, useMemo, useState } from 'preact/hooks';
import { useSavedStory } from '../offline/store';
import { readSaved } from '../export/saved';
import { contentText, hitsIn, type Hit } from '../export/text';
import { fold } from '../reading/findInPage';
import { chaptersHash, readHash, storySearchHash, type Route } from '../routes';
import { go, restoreScroll, useFirstShow } from '../navigate';
import { TopBar } from '../components/TopBar';
import { Loading } from '../components/Status';

const WAIT_MS = 250;
/** More than this many matches aren't listed. */
export const MAX_HITS = 200;

interface Ready {
  post: string;
  title: string;
  group: number;
  r?: number;
  text: string;
  folded: string;
}

/** The last story read in, so Back from a chapter shows the matches at once. */
let kept: { key: string; at: number; list: Ready[] } | null = null;

export function StorySearchScreen({ route }: { route: Extract<Route, { kind: 'storysearch' }> }) {
  const story = useSavedStory(route.id);
  const n = story ? Object.keys(story.posts).length : 0;
  const [list, setList] = useState<Ready[] | null>(() => (story && kept?.key === story.key && kept.at === n ? kept.list : null));
  const [typed, setTyped] = useState(route.q ?? '');
  const [query, setQuery] = useState(route.q ?? '');

  useEffect(() => {
    if (!story || list) return;
    let gone = false;
    const out: Ready[] = [];
    void readSaved(story, (c) => {
      const text = contentText(c.body);
      out.push({ post: c.post, title: c.title, group: c.group, r: c.r, text, folded: fold(text) });
    }, () => gone).then(() => {
      if (gone) return;
      kept = { key: story.key, at: n, list: out };
      setList(out);
    });
    return () => void (gone = true);
  }, [story?.key]);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(typed);
      // The address remembers the words, so Back from a chapter finds them again.
      const hash = storySearchHash(route.id, typed.trim());
      if (location.hash.startsWith(`#/threads/${route.id}/search`)) history.replaceState(history.state, '', hash);
    }, WAIT_MS);
    return () => clearTimeout(t);
  }, [typed]);

  const { hits, more } = useMemo(() => {
    const found: { c: Ready; h: Hit }[] = [];
    for (const c of list ?? []) {
      if (found.length > MAX_HITS) break;
      for (const h of hitsIn(c.text, c.folded, query, MAX_HITS + 1 - found.length)) found.push({ c, h });
    }
    return { hits: found.slice(0, MAX_HITS), more: found.length > MAX_HITS };
  }, [list, query]);
  useFirstShow(list, () => restoreScroll());

  const back = chaptersHash(route.id);
  const chapters = new Set(hits.map((x) => x.c.post)).size;
  const long = [...query.trim()].length >= 2;
  return (
    <section class="page story-search">
      <TopBar title="Search in story" over={<a href={back} onClick={(e) => { e.preventDefault(); go(back); }}>‹ {story?.title || 'Story'}</a>} />
      {!n ? (
        <div class="empty">
          <p class="empty-heading">Nothing saved yet</p>
          <p class="empty-text">This searches the chapters saved on your phone. Save the story first.</p>
        </div>
      ) : (
        <>
          <input
            type="search"
            class="findbar-input"
            enterkeyhint="search"
            autocomplete="off"
            placeholder={`Find in ${n} saved chapter${n === 1 ? '' : 's'}`}
            aria-label="Find in this story"
            value={typed}
            onInput={(e) => setTyped(e.currentTarget.value)}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          />
          {!list ? (
            <Loading what="Reading the saved chapters…" />
          ) : (
            <>
              <p class="set-hint" role="status">
                {!long ? 'Type at least 2 letters.' : !hits.length ? 'No matches.' : more ? `Only the first ${MAX_HITS} matches are shown. Type more letters.` : `${hits.length} match${hits.length === 1 ? '' : 'es'} in ${chapters} chapter${chapters === 1 ? '' : 's'}`}
              </p>
              {hits.length > 0 && (
                <ul class="list">
                  {hits.map(({ c, h }) => {
                    const href = readHash(route.id, c.post, { group: c.group, r: c.r, o: h.at });
                    return (
                      <li class="row" key={`${c.post}-${h.at}`}>
                        <a class="row-main" href={href} onClick={(e) => { e.preventDefault(); go(href); }}>
                          <span class="row-title">{c.title}</span>
                          <span class="hit-text">{h.before}<mark>{h.match}</mark>{h.after}</span>
                        </a>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
