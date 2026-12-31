// One forum: its sub-forums, then its threads (stickies on top), page by page.
import { useRef, useState } from 'preact/hooks';
import { getPage } from '../qq/fetcher';
import {
  activeChips, filterFieldsOf, filtersPath, forumQuery, isDefault, parseForumFilters, saveQuery, savedQuery, sortFieldsOf,
  sortLabel, valuesFor, type ForumFilters,
} from '../qq/forumFilters';
import { QQError } from '../qq/fetcher';
import type { Values } from '../qq/search';
import { FieldInput } from './Search';
import { parseForumPage, type ForumNode, type ThreadItem } from '../qq/parse';
import { useLoginChanges, useSession } from '../qq/session';
import { chaptersHash, forumHash, qqPathFor, tagHash, tagPath, threadHash } from '../routes';
import { go, restoreScroll, useFirstShow } from '../navigate';
import { useQQ } from '../useQQ';
import { usePullToRefresh } from '../usePullToRefresh';
import { timeLabel } from '../ui/format';
import { TopBar } from '../components/TopBar';
import { Loading, Problem } from '../components/Status';
import { Initials } from '../components/Initials';
import { showNote } from '../auth';
import { setSettings, useSetting } from '../settings';
import { isHidden, useHidden } from '../hidden';
import { PageButtons } from '../components/PageButtons';
import { Star } from '../components/Star';
import { exactCount, markAllSeen, markSeen, newBadge, useSeenChanges } from '../reading/seen';

/** Stories open on their overview (facts and chapters); chat threads open on their newest page. */
export function openHashFor(t: ThreadItem): string {
  return t.isStory ? chaptersHash(t.id) : threadHash(t.id, t.lastPage);
}

export function ThreadRow({ t }: { t: ThreadItem }) {
  useSeenChanges();
  const hideTags = useSetting('hideTags');
  const href = openHashFor(t);
  const badge = newBadge(t);
  return (
    <li class={`row tile-row thread-row${t.sticky ? ' sticky' : ''}${badge ? ' unread' : ''}`}>
      <Initials name={t.author} />
      <div class="thread-info">
        <a class="thread-link" href={href} onClick={(e) => { e.preventDefault(); markSeen(t.id, exactCount(t.replies)); go(href); }}>
          {badge && <span class="new-dot" role="img" aria-label={badge} />}
          {t.sticky && <span class="badge">Sticky</span>}
          {t.labels.map((l) => (
            <span class="thread-label" key={l}>{l} </span>
          ))}
          <span class="thread-title">{t.title}</span>
        </a>
        <span class="row-meta thread-meta">
          <span>{t.author}</span>
          {t.words && <span>{t.words}</span>}
        </span>
        {t.tags.length > 0 && !hideTags && (
          <span class="chips thread-tags">
            {t.tags.map((tag) =>
              t.tagForum ? (
                <a class="chip small tag" key={tag} href={tagHash(t.tagForum, tag)} aria-label={`Stories tagged ${tag}`} onClick={(e) => { e.preventDefault(); go(tagHash(t.tagForum!, tag)); }}>{tag}</a>
              ) : (
                <span class="chip small" key={tag}>{tag}</span>
              ),
            )}
          </span>
        )}
        <span class="row-meta thread-meta">
          {t.replies && <span>Replies: <b>{t.replies}</b></span>}
          {t.lastUpdate && <span>{timeLabel(t.lastUpdate)}</span>}
          {badge && badge !== 'New' && <span class="new-count">{badge}</span>}
        </span>
      </div>
    </li>
  );
}

/** A sub-forum at the top of a forum page. */
function SubforumRow({ f }: { f: ForumNode }) {
  const { loggedIn } = useSession(); // QQ calls everything unread for guests
  const href = forumHash(f.id);
  return (
    <li class="row tile-row subforum-row">
      <svg class="subforum-icon" viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
        <path d="M12 4c5 0 9 3 9 7s-4 7-9 7c-1 0-2-.1-3-.4L4.5 20l1-3.6C4 15 3 13.1 3 11c0-4 4-7 9-7z" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" fill="none" />
        <path d="M8 11h.01M12 11h.01M16 11h.01" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
      </svg>
      <div class="thread-info">
        <a class="thread-link" href={href} onClick={(e) => { e.preventDefault(); go(href); }}>
          <span class="thread-title">{f.title}</span>
          {f.unread && loggedIn && <> <span class="badge new">New</span></>}
        </a>
        <span class="row-meta thread-meta">
          {f.threads && <span>Threads: {f.threads}</span>}
          {f.messages && <span>Messages: {f.messages}</span>}
        </span>
        {f.latest && (
          <>
            <span class="subforum-latest">{f.latest.title}</span>
            <span class="row-meta thread-meta">
              {f.latest.when && <span>{timeLabel(f.latest.when)}</span>}
              {f.latest.by && <span>{f.latest.by}</span>}
            </span>
          </>
        )}
      </div>
    </li>
  );
}

/** Chips for the tag and filters that are on, and the Filters panel (with QQ's sort order). */
function FilterBar({ id, query, tag, onApply }: { id: string; query: string; tag?: string; onApply: (q: string) => void }) {
  const loginChanges = useLoginChanges();
  const [open, setOpen] = useState(false);
  // QQ's Filters menu is only asked for when needed: when opened, or to name
  // filters that are already on.
  const [wanted, setWanted] = useState(!!query);
  const menu = useQQ<ForumFilters | null>(async (fresh) => {
    if (!wanted) return null;
    const f = parseForumFilters((await getPage(filtersPath(id), { fresh })).doc);
    if (!f) throw new QQError("The app couldn't read this forum's filters on QQ.", 'bad');
    return f;
  }, [id, wanted, loginChanges]);
  const f = menu.data ?? undefined;
  const [draft, setDraft] = useState<Values | null>(null);
  const current = f ? valuesFor(f, query) : {};
  const values = draft ?? current;
  const chips = f ? activeChips(f, current) : [];
  const setField = (name: string) => (next: string[]) => setDraft({ ...values, [name]: next });
  const toggle = () => {
    setWanted(true);
    setDraft(null);
    setOpen(!open);
  };
  const apply = (v: Values) => {
    if (!f) return;
    setOpen(false);
    setDraft(null);
    onApply(isDefault(f, v) ? '' : forumQuery(f, v));
  };
  const on = chips.length || (!f && query ? 1 : 0);

  return (
    <div class="forum-filters">
      <div class="filter-row">
        {(tag || chips.length > 0) && (
          <div class="chips filter-chips">
            {tag && (
              <button type="button" class="chip" aria-label={`Remove tag ${tag}`} onClick={() => go(forumHash(id))}>
                {tag} ✕
              </button>
            )}
            {chips.map((c) => (
              <button
                type="button"
                class="chip"
                key={c.field.name}
                aria-label={`Remove filter ${c.label}`}
                onClick={() => apply({ ...current, [c.field.name]: [...c.field.start] })}
              >
                {c.label} ✕
              </button>
            ))}
          </div>
        )}
        <div class="filter-buttons">
          {f && !isDefault({ fields: sortFieldsOf(f), hidden: [] }, current) && (
            <button type="button" class="btn small filters-btn on" aria-expanded={open} onClick={toggle}>
              ⇅ {sortLabel(f, current)}
            </button>
          )}
          <button type="button" class={on ? 'btn small filters-btn on' : 'btn small filters-btn'} aria-expanded={open} onClick={toggle}>
            ⚙ Filters{chips.length ? ` (${chips.length} on)` : ''}
          </button>
        </div>
      </div>
      {open && (
        <div class="filters-panel">
          {menu.loading && !f && <Loading />}
          {menu.error && <Problem error={menu.error} onRetry={() => void menu.reload(true)} />}
          {f && (
            <>
              {[...sortFieldsOf(f), ...filterFieldsOf(f)].map((x) => (
                <FieldInput key={`${x.name}-${x.kind === 'check' ? x.value : ''}`} f={x} v={values[x.name] ?? []} set={setField(x.name)} />
              ))}
              <div class="sheet-buttons">
                <button type="button" class="btn small" onClick={() => apply(valuesFor(f, ''))}>Reset</button>
                <button type="button" class="btn primary small" onClick={() => apply(values)}>Apply</button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * `tag`: only threads with this tag. Then the forum's remembered filters stay
 * out of it; filters chosen here (`extra`) last as long as the tag does.
 */
export function ForumScreen({ id, page, tag, extra = '' }: { id: string; page: number; tag?: string; extra?: string }) {
  const loginChanges = useLoginChanges();
  const [query, setQuery] = useState(() => (tag ? extra : savedQuery(id)));
  const { data, error, loading, reload } = useQQ(
    async (fresh) => {
      const path = tag ? tagPath(id, tag, page, query) : qqPathFor({ kind: 'forum', id, page }) + (query ? `?${query}` : '');
      const p = parseForumPage((await getPage(path, { fresh })).doc);
      if (!tag) return p;
      // Pinned threads can show on every list: keep only those with the tag.
      return { ...p, threads: p.threads.filter((t) => !t.sticky || t.tags.some((x) => x.toLowerCase() === tag.toLowerCase())) };
    },
    [id, page, tag, query, loginChanges],
  );
  const pageHash = (p: number) => (tag ? tagHash(id, tag, p, query) : forumHash(id, p));
  const applyFilters = (q: string) => {
    if (tag) return go(tagHash(id, tag, 1, q));
    saveQuery(id, q);
    setQuery(q);
    if (page > 1) go(forumHash(id));
  };
  usePullToRefresh(() => reload(true));
  useFirstShow(data, () => restoreScroll());

  // Keep the forum's name while a filtered list loads.
  const lastTitle = useRef('');
  if (data?.title) lastTitle.current = data.title;
  const title = data?.title || lastTitle.current || 'Forum';
  const pager = data && (
    <PageButtons page={data.page} pages={data.pages} hrefFor={pageHash} onGo={go} />
  );
  const hideTags = useSetting('hideTags');
  const hidden = useHidden();
  const [showAll, setShowAll] = useState(false);
  const wanted = data?.threads.filter((t) => !isHidden(t, hidden, tag)) ?? [];
  const left = (data?.threads.length ?? 0) - wanted.length;
  const threads = showAll ? (data?.threads ?? []) : wanted;
  useSeenChanges();
  const up = data?.parent && (data.parent.id ? forumHash(data.parent.id) : '#/forums');
  return (
    <section class="page forum-page">
      <TopBar
        title={title}
        over={up && <a href={up} onClick={(e) => { e.preventDefault(); go(up); }}>‹ {data!.parent!.title}</a>}
        actions={data?.title ? <Star id={id} title={data.title} /> : undefined}
      />
      {data?.description && <p class="forum-about">{data.description}</p>}
      {data && data.subforums.length > 0 && (
        <section class="group">
          <h2 class="group-title">Sub-forums</h2>
          <ul class="list">
            {data.subforums.map((f) => (
              <SubforumRow key={f.id} f={f} />
            ))}
          </ul>
        </section>
      )}
      {data && data.threads.length > 0 && (
        <div class="list-tools">
          <button
            type="button"
            class="btn small"
            disabled={!threads.some((t) => newBadge(t))}
            onClick={() => {
              markAllSeen(threads);
              showNote('Marked read in this app only', 2500);
            }}
          >
            Mark page read
          </button>
          <button type="button" class="btn small" onClick={() => setSettings({ hideTags: !hideTags })}>{hideTags ? 'Show tags' : 'Hide tags'}</button>
        </div>
      )}
      <FilterBar id={id} query={query} tag={tag} onApply={applyFilters} />
      {loading && !data && <Loading />}
      {error && <Problem error={error} onRetry={() => void reload(true)} />}
      {data && (
        <section class="group">
          {pager}
          {left > 0 && (
            <p class="hidden-line">
              {left} {showAll ? 'hidden ' : ''}{left === 1 ? 'thread' : 'threads'} {showAll ? 'shown' : 'hidden'} ·{' '}
              <button type="button" class="link-btn" onClick={() => setShowAll(!showAll)}>{showAll ? 'Hide' : 'Show'}</button>
            </p>
          )}
          {threads.length ? (
            <ul class="list">
              {threads.map((t) => (
                <ThreadRow key={t.id} t={t} />
              ))}
            </ul>
          ) : (
            <div class="empty"><p class="empty-text">{left ? 'Every thread on this page is hidden by your choices in Settings.' : tag && !query ? 'No stories with this tag here.' : query ? 'No threads match these filters.' : 'No threads here.'}</p></div>
          )}
          {pager}
        </section>
      )}
    </section>
  );
}
