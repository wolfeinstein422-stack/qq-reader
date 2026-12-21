// Search QQ: words, kind of search, sort order, and a Filters panel holding
// every other option QQ's own search form offers. Results show the title,
// where and who, and the first lines.
import { useMemo, useState } from 'preact/hooks';
import { getPage, QQError } from '../qq/fetcher';
import {
  filterFields, filtersOn, formPath, isNoResults, isResultsPath, parseSearchForm, parseSearchResults, queryFor,
  resultsPage, searchPath, sortField, startValues, valuesFromQuery, WORDS,
  type Field, type SearchForm, type SearchResult, type SearchResults, type Values,
} from '../qq/search';
import { useLoginChanges } from '../qq/session';
import { searchHash, type Route } from '../routes';
import { go } from '../navigate';
import { useQQ } from '../useQQ';
import { usePullToRefresh } from '../usePullToRefresh';
import { timeLabel } from '../ui/format';
import { TopBar } from '../components/TopBar';
import { Loading, Problem } from '../components/Status';
import { PageButtons } from '../components/PageButtons';

type SearchRoute = Extract<Route, { kind: 'search' }>;

/** Stories are threads, so "Search threads" is where search starts. */
const DEFAULT_TYPE = 'post';

export function FieldInput({ f, v, set }: { f: Field; v: string[]; set: (next: string[]) => void }) {
  const id = `sf-${f.name.replace(/[^a-z0-9]/gi, '_')}${f.kind === 'check' ? `-${f.value}` : ''}`;
  if (f.kind === 'check') {
    const on = v.includes(f.value);
    return (
      <label class="sf-check" for={id}>
        <input id={id} type="checkbox" checked={on} onChange={() => set(on ? v.filter((x) => x !== f.value) : [...v, f.value])} />
        <span>{f.label}</span>
      </label>
    );
  }
  if (f.kind === 'choice') {
    return (
      <div class="sf-row">
        <label class="sf-label" for={id}>{f.label}</label>
        <select
          id={id}
          class="sf-input"
          multiple={f.multiple}
          size={f.multiple ? Math.min(6, f.choices.length) : undefined}
          onChange={(e) => {
            const el = e.currentTarget as HTMLSelectElement;
            set([...el.selectedOptions].map((o) => o.value));
          }}
        >
          {f.choices.map((c) => (
            <option key={c.value} value={c.value} selected={v.includes(c.value)}>
              {'  '.repeat(c.depth)}{c.label}
            </option>
          ))}
        </select>
      </div>
    );
  }
  return (
    <div class="sf-row">
      <label class="sf-label" for={id}>{f.label}</label>
      <input
        id={id}
        class="sf-input"
        type={(f.kind === 'number' ? 'number' : f.kind === 'date' ? 'date' : 'text') as 'text'}
        inputMode={f.kind === 'number' ? 'numeric' : undefined}
        min={f.kind === 'number' ? 0 : undefined}
        placeholder={f.placeholder}
        value={v[0] ?? ''}
        onInput={(e) => set([(e.currentTarget as HTMLInputElement).value])}
      />
    </div>
  );
}

export function ResultRow({ r }: { r: SearchResult }) {
  const body = (
    <>
      <span class="row-title">
        {r.labels.map((l) => (
          <span class="badge label" key={l}>{l}</span>
        ))}
        {r.title}
      </span>
      <span class="row-meta">
        {r.forum && <span>{r.forum}</span>}
        {r.author && <span>{r.author}</span>}
        {r.when && <span>{timeLabel(r.when)}</span>}
        {r.what && <span>{r.what}</span>}
      </span>
      {r.snippet && <span class="row-desc result-snippet">{r.snippet}</span>}
    </>
  );
  return (
    <li class="row result-row">
      {r.href ? (
        <a class="row-main" href={r.href} onClick={(e) => { e.preventDefault(); go(r.href!); }}>{body}</a>
      ) : (
        <div class="row-main" title="The app can't open this kind of result yet">{body}</div>
      )}
    </li>
  );
}

const EMPTY: SearchResults = { page: 1, pages: 1, results: [], url: '' };

export function SearchScreen({ route }: { route: SearchRoute }) {
  const loginChanges = useLoginChanges();
  const type = route.t ?? DEFAULT_TYPE;

  const form = useQQ(async (fresh) => {
    const f = parseSearchForm((await getPage(formPath(type), { fresh })).doc);
    if (!f) throw new QQError("The app couldn't read QQ's search page.", 'bad');
    return f;
  }, [type, loginChanges]);

  const resultsAddress = route.r && isResultsPath(route.r) ? route.r : route.s ? searchPath(route.s) : null;
  const results = useQQ(async (fresh) => {
    if (!resultsAddress) return null;
    try {
      const page = await getPage(resultsAddress, { fresh });
      return parseSearchResults(page.doc, page.url);
    } catch (e) {
      if (e instanceof QQError && isNoResults(e.message)) return EMPTY;
      throw e;
    }
  }, [resultsAddress, loginChanges]);

  usePullToRefresh(async () => {
    if (resultsAddress) return results.reload(true);
    return form.reload(true);
  });

  const f: SearchForm | undefined = form.data;
  const [panel, setPanel] = useState(false);

  // Starting choices: what was searched, or QQ's own. Worked out at once (not
  // a moment later), so words typed straight away are never wiped.
  const initial = useMemo<Values>(() => {
    if (!f) return {};
    const v = route.s ? valuesFromQuery(f, route.s) : startValues(f);
    if (!route.s && route.w) v[WORDS] = [route.w];
    return v;
  }, [f, route.s, route.w]);
  const [edit, setEdit] = useState<{ base: Values; v: Values }>({ base: initial, v: initial });
  const values = edit.base === initial ? edit.v : initial;
  const setValues = (next: Values | ((v: Values) => Values)) =>
    setEdit((e) => {
      const cur = e.base === initial ? e.v : initial;
      return { base: initial, v: typeof next === 'function' ? next(cur) : next };
    });

  const sort = useMemo(() => (f ? sortField(f) : undefined), [f]);
  const filters = useMemo(() => (f ? filterFields(f) : []), [f]);
  const on = f ? filtersOn(f, values) : 0;
  const words = values[WORDS]?.[0] ?? '';
  const setField = (name: string) => (next: string[]) => setValues((v) => ({ ...v, [name]: next }));

  const run = (v: Values = values) => {
    if (!f) return;
    setPanel(false);
    (document.activeElement as HTMLElement | null)?.blur?.();
    go(searchHash({ t: type, s: queryFor(f, v) }));
  };
  const submit = (e: Event) => {
    e.preventDefault();
    run();
  };

  const data = results.data;
  const pager = data && data.url && (
    <PageButtons
      page={data.page}
      pages={data.pages}
      hrefFor={(p) => searchHash({ t: type, s: route.s, r: resultsPage(data.url, p) })}
      onGo={go}
    />
  );

  return (
    <section class="page">
      <TopBar title="Search QQ" />
      {form.loading && !f && <Loading />}
      {form.error && <Problem error={form.error} onRetry={() => void form.reload(true)} />}
      {f && (
        <form class="search-form" role="search" onSubmit={submit}>
          <div class="search-box">
            <span class="search-icon" aria-hidden="true">🔍</span>
            <input
              class="search-input"
              type="search"
              enterKeyHint="search"
              aria-label="Search words"
              placeholder="Story name or words…"
              value={words}
              onInput={(e) => setField(WORDS)([(e.currentTarget as HTMLInputElement).value])}
            />
            {words && (
              <button type="button" class="icon-btn search-clear" aria-label="Clear words" onClick={() => setField(WORDS)([])}>✕</button>
            )}
          </div>
          <div class="search-bar">
            {f.kinds.length > 1 && (
              <select
                class="sf-input search-menu"
                aria-label="Kind of search"
                value={type}
                onChange={(e) => go(searchHash({ t: (e.currentTarget as HTMLSelectElement).value || '', w: words }))}
              >
                {f.kinds.map((k) => (
                  <option key={k.type} value={k.type}>{k.label}</option>
                ))}
              </select>
            )}
            {sort && (
              <select
                class="sf-input search-menu"
                aria-label={sort.label || 'Sort by'}
                value={values[sort.name]?.[0] ?? sort.start[0]}
                onChange={(e) => {
                  const next = { ...values, [sort.name]: [(e.currentTarget as HTMLSelectElement).value] };
                  setValues(next);
                  if (resultsAddress) run(next);
                }}
              >
                {sort.choices.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            )}
            {filters.length > 0 && (
              <button type="button" class={on ? 'btn small filters-btn on' : 'btn small filters-btn'} aria-expanded={panel} onClick={() => setPanel(!panel)}>
                ⚙ Filters{on ? ` (${on} on)` : ''}
              </button>
            )}
          </div>
          {panel && (
            <div class="filters-panel">
              {filters.map((x) => (
                <FieldInput key={`${x.name}-${x.kind === 'check' ? x.value : ''}`} f={x} v={values[x.name] ?? []} set={setField(x.name)} />
              ))}
              <div class="sheet-buttons">
                <button type="button" class="btn small" onClick={() => setValues((v) => ({ ...startValues(f), [WORDS]: v[WORDS] ?? [] }))}>Reset</button>
                <button type="submit" class="btn primary small">Search</button>
              </div>
            </div>
          )}
          {!panel && <button type="submit" class="btn primary wide-btn search-go">Search</button>}
        </form>
      )}

      {resultsAddress && results.loading && !data && <Loading what="Searching…" />}
      {results.error && <Problem error={results.error} onRetry={() => void results.reload(true)} />}
      {data && (
        <section class="group search-results">
          {pager}
          {data.results.length ? (
            <ul class="list">
              {data.results.map((r, i) => (
                <ResultRow key={`${r.href ?? r.title}-${i}`} r={r} />
              ))}
            </ul>
          ) : (
            <div class="empty"><p class="empty-heading">No results</p><p class="empty-text">Try other words or fewer filters.</p></div>
          )}
          {pager}
        </section>
      )}
    </section>
  );
}
