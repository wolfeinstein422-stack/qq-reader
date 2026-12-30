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
import { parseForumPage, type ThreadItem } from '../qq/parse';
import { useLoginChanges } from '../qq/session';
import { chaptersHash, forumHash, qqPathFor, threadHash } from '../routes';
import { go, restoreScroll, useFirstShow } from '../navigate';
import { useQQ } from '../useQQ';
import { usePullToRefresh } from '../usePullToRefresh';
import { timeLabel } from '../ui/format';
import { TopBar } from '../components/TopBar';
import { Loading, Problem } from '../components/Status';
import { ForumRow } from '../components/ForumRow';
import { PageButtons } from '../components/PageButtons';
import { Star } from '../components/Star';
import { exactCount, markSeen, newBadge, useSeenChanges } from '../reading/seen';

/** Stories open on their overview (facts and chapters); chat threads open on their newest page. */
export function openHashFor(t: ThreadItem): string {
  return t.isStory ? chaptersHash(t.id) : threadHash(t.id, t.lastPage);
}

export function ThreadRow({ t }: { t: ThreadItem }) {
  useSeenChanges();
  const href = openHashFor(t);
  const badge = newBadge(t);
  return (
    <li class={t.sticky ? 'row thread-row sticky' : 'row thread-row'}>
      <a class="row-main" href={href} onClick={(e) => { e.preventDefault(); markSeen(t.id, exactCount(t.replies)); go(href); }}>
        <span class="row-title">
          {badge && <span class="badge new">{badge}</span>}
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

/** Sort menu, Filters panel and chips for the filters that are on. */
function FilterBar({ id, query, onApply }: { id: string; query: string; onApply: (q: string) => void }) {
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
      <div class="search-bar">
        <button type="button" class={f && !isDefault({ fields: sortFieldsOf(f), hidden: [] }, current) ? 'btn small filters-btn on' : 'btn small filters-btn'} aria-expanded={open} onClick={toggle}>
          ⇅ {f ? sortLabel(f, current) : 'Sort'}
        </button>
        <button type="button" class={on ? 'btn small filters-btn on' : 'btn small filters-btn'} aria-expanded={open} onClick={toggle}>
          ⚙ Filters{chips.length ? ` (${chips.length} on)` : ''}
        </button>
      </div>
      {f && chips.length > 0 && (
        <div class="chips filter-chips">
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

export function ForumScreen({ id, page }: { id: string; page: number }) {
  const loginChanges = useLoginChanges();
  const [query, setQuery] = useState(() => savedQuery(id));
  const { data, error, loading, reload } = useQQ(
    async (fresh) => parseForumPage((await getPage(qqPathFor({ kind: 'forum', id, page }) + (query ? `?${query}` : ''), { fresh })).doc),
    [id, page, query, loginChanges],
  );
  const applyFilters = (q: string) => {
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
    <PageButtons page={data.page} pages={data.pages} hrefFor={(p) => forumHash(id, p)} onGo={go} />
  );
  return (
    <section class="page">
      <TopBar title={title} actions={data?.title ? <Star id={id} title={data.title} /> : undefined} />
      <FilterBar id={id} query={query} onApply={applyFilters} />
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
            <div class="empty"><p class="empty-text">{query ? 'No threads match these filters.' : 'No threads here.'}</p></div>
          )}
          {pager}
        </section>
      )}
    </section>
  );
}
