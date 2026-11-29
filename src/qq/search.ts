// Search on QQ. The app reads QQ's own search form and offers every option it
// finds there (so logged-in-only or new options appear by themselves), then
// reads the result list. Read-only: searching changes nothing on QQ.
import { appRouteForQQ, qqUrl } from './site';
import { pageCount, text, when, type PageCount, type When } from './parse';

// ---------- The search form ----------

export interface Choice {
  value: string;
  label: string;
  /** Sub-forums are indented under their forum. */
  depth: number;
}

interface Base {
  name: string;
  label: string;
  /** What QQ's form starts with (to count "filters on" and to reset). */
  start: string[];
}
export type Field =
  | (Base & { kind: 'text' | 'number' | 'date'; placeholder: string })
  | (Base & { kind: 'check'; value: string })
  | (Base & { kind: 'choice'; multiple: boolean; choices: Choice[] });

export interface SearchKind {
  /** QQ's type, e.g. "post", "thread"; "" means everything. */
  type: string;
  label: string;
}

export interface SearchForm {
  kinds: SearchKind[];
  /** The type this form is for. */
  type: string;
  fields: Field[];
  /** Hidden parts QQ's form always sends (e.g. search_type). */
  hidden: [string, string][];
}

/** The field the search words go in. */
export const WORDS = 'keywords';

/** The "order by" field, shown as its own menu. */
export function sortField(f: SearchForm): Extract<Field, { kind: 'choice' }> | undefined {
  return f.fields.find(
    (x): x is Extract<Field, { kind: 'choice' }> =>
      x.kind === 'choice' && !x.multiple && (x.name === 'order' || x.name === 'o' || /order|sort/i.test(x.label)),
  );
}

/** Every field that belongs in the Filters panel. */
export function filterFields(f: SearchForm): Field[] {
  const sort = sortField(f);
  return f.fields.filter((x) => x.name !== WORDS && x !== sort);
}

const clean = (s: string) => s.replace(/[:：]\s*$/, '').trim();

/** The words describing a field: its own label, else the row's label. */
function labelFor(doc: Document, el: Element): string {
  const id = el.getAttribute('id');
  const own = id ? doc.querySelector(`label[for="${CSS.escape(id)}"]`) : null;
  const row = el.closest('.formRow, dl, .inputGroup');
  const rowLabel = row?.querySelector('dt label, .formRow-label, dt');
  return clean(text(own) || text(rowLabel) || el.getAttribute('placeholder') || el.getAttribute('aria-label') || el.getAttribute('name') || '');
}

function findForm(doc: Document): HTMLFormElement | null {
  for (const form of doc.querySelectorAll('form')) {
    const action = form.getAttribute('action') ?? '';
    if (/\/search\/search\/?(\?|$)/.test(action) || /^search\/search/.test(action)) return form as HTMLFormElement;
  }
  return null;
}

/** Turns every input, checkbox, radio and list in a QQ form into a field. */
export function readFields(doc: Document, form: Element): { fields: Field[]; hidden: [string, string][] } {
  const fields: Field[] = [];
  const hidden: [string, string][] = [];
  const seen = new Set<string>();
  const radios = new Map<string, Extract<Field, { kind: 'choice' }>>();

  for (const el of form.querySelectorAll('input, select, textarea')) {
    const name = el.getAttribute('name');
    if (!name || name === '_xfToken' || name.startsWith('_xf')) continue;
    if (el.hasAttribute('disabled')) continue;
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') ?? (tag === 'select' ? 'select' : 'text')).toLowerCase();
    if (type === 'submit' || type === 'button' || type === 'reset' || type === 'file' || type === 'image' || type === 'password') continue;

    if (type === 'hidden') {
      hidden.push([name, el.getAttribute('value') ?? '']);
      continue;
    }
    if (type === 'radio') {
      let f = radios.get(name);
      if (!f) {
        const group = el.closest('.formRow, dl');
        f = { kind: 'choice', name, label: clean(text(group?.querySelector('dt')) || name), start: [], multiple: false, choices: [] };
        radios.set(name, f);
        fields.push(f);
      }
      const value = el.getAttribute('value') ?? '';
      const label = clean(text(el.closest('label')) || value);
      f.choices.push({ value, label, depth: 0 });
      if (el.hasAttribute('checked')) f.start = [value];
      continue;
    }
    if (type === 'checkbox') {
      const value = el.getAttribute('value') ?? '1';
      if (seen.has(`${name}=${value}`)) continue;
      seen.add(`${name}=${value}`);
      const label = clean(text(el.closest('label')) || labelFor(doc, el));
      fields.push({ kind: 'check', name, label, value, start: el.hasAttribute('checked') ? [value] : [] });
      continue;
    }
    if (tag === 'select') {
      if (seen.has(name)) continue;
      seen.add(name);
      const choices: Choice[] = [];
      const start: string[] = [];
      for (const o of el.querySelectorAll('option')) {
        const value = o.getAttribute('value') ?? text(o);
        const raw = o.textContent ?? '';
        // QQ marks sub-forums with leading spaces or dashes.
        const lead = /^[\s \-–—]*/.exec(raw)?.[0] ?? '';
        const depth = Math.min(4, Math.floor(lead.replace(/\s/g, ' ').length / 3) + (o.parentElement?.tagName === 'OPTGROUP' ? 1 : 0));
        choices.push({ value, label: text(o).replace(/^[-–—\s]+/, ''), depth });
        if (o.hasAttribute('selected')) start.push(value);
      }
      const multiple = el.hasAttribute('multiple');
      if (!multiple && !start.length && choices[0]) start.push(choices[0].value);
      fields.push({ kind: 'choice', name, label: labelFor(doc, el), start, multiple, choices });
      continue;
    }
    if (seen.has(name)) continue;
    seen.add(name);
    const kind = type === 'number' ? 'number' : type === 'date' ? 'date' : 'text';
    const value = tag === 'textarea' ? text(el) : el.getAttribute('value') ?? '';
    fields.push({ kind, name, label: name === WORDS ? 'Words' : labelFor(doc, el), placeholder: el.getAttribute('placeholder') ?? '', start: value ? [value] : [] });
  }
  return { fields, hidden };
}

/** Reads QQ's search page. Returns null if there is no search form on it. */
export function parseSearchForm(doc: Document): SearchForm | null {
  const form = findForm(doc);
  if (!form) return null;
  const { fields, hidden } = readFields(doc, form);

  // The kinds of search: QQ's tabs at the top of the search page.
  const kinds: SearchKind[] = [];
  for (const a of doc.querySelectorAll('.tabs a[href*="search"], .tabs-tab[href*="search"]')) {
    const url = qqUrl(a.getAttribute('href'));
    if (!url) continue;
    const u = new URL(url);
    if (!/^\/search\/?$/.test(u.pathname)) continue;
    const type = u.searchParams.get('type') ?? '';
    if (!kinds.some((k) => k.type === type)) kinds.push({ type, label: text(a) || type || 'Everything' });
  }
  const type = hidden.find(([n]) => n === 'search_type')?.[1] ?? '';
  if (!kinds.some((k) => k.type === type)) kinds.unshift({ type, label: type ? type[0]!.toUpperCase() + type.slice(1) : 'Everything' });

  return { kinds, type, fields, hidden };
}

/** Chosen values, by field name (a list, because some fields take several). */
export type Values = Record<string, string[]>;

/** Any QQ form the app has read. */
export type FormFields = Pick<SearchForm, 'fields' | 'hidden'>;

export function startValues(f: FormFields): Values {
  const v: Values = {};
  for (const x of f.fields) {
    // Checkboxes can share a name (each with its own value): they share one list.
    if (x.kind === 'check') v[x.name] = [...(v[x.name] ?? []), ...x.start];
    else v[x.name] = [...x.start];
  }
  return v;
}

export const same = (a: string[] = [], b: string[] = []) => a.length === b.length && a.every((x) => b.includes(x));

/** How many filters (not words or sort) differ from QQ's start. */
export function filtersOn(f: SearchForm, v: Values): number {
  return changed(filterFields(f), v).length;
}

/** The fields whose choice differs from QQ's start. */
export function changed(fields: Field[], v: Values): Field[] {
  return fields.filter((x) =>
    x.kind === 'check' ? (v[x.name] ?? []).includes(x.value) !== x.start.includes(x.value) : !same(v[x.name], x.start),
  );
}

/** What gets sent to QQ, as the part after "?". */
export function queryFor(f: FormFields, v: Values): string {
  const q = new URLSearchParams();
  for (const [n, val] of f.hidden) q.append(n, val);
  for (const x of f.fields) {
    if (x.kind === 'check') {
      if ((v[x.name] ?? []).includes(x.value)) q.append(x.name, x.value);
      continue;
    }
    for (const val of v[x.name] ?? []) if (val !== '' || x.kind === 'choice') q.append(x.name, val);
  }
  return q.toString();
}

/** Turns a saved query back into chosen values (to show what was searched). */
export function valuesFromQuery(f: FormFields, query: string): Values {
  const q = new URLSearchParams(query);
  const v: Values = {};
  for (const x of f.fields) v[x.name] = q.getAll(x.name);
  return v;
}

/** The QQ address of QQ's search page for a type. */
export function formPath(type: string): string {
  return type ? `/search/?type=${encodeURIComponent(type)}` : '/search/';
}

/** The QQ address that runs a search. */
export function searchPath(query: string): string {
  return `/search/search?${query}`;
}

/** True for a QQ address of a search result list (safe to load from the app's address). */
export function isResultsPath(path: string | null | undefined): boolean {
  const url = qqUrl(path);
  if (!url) return false;
  const u = new URL(url);
  return /^\/search\/(search|\d+)(\/(page-\d+)?)?\/?$/.test(u.pathname);
}

// ---------- The results ----------

export interface SearchResult {
  title: string;
  /** App page to open, or null if the app can't show it. */
  href: string | null;
  /** First lines (QQ's snippet). */
  snippet: string;
  author: string;
  when?: When;
  /** e.g. "Forum: Creative Writing" → "Creative Writing" */
  forum: string;
  /** e.g. "Thread", "Post #12", "Threadmark" */
  what: string;
  labels: string[];
}

export interface SearchResults extends PageCount {
  results: SearchResult[];
  /** QQ address of this result list (page numbers are added to it). */
  url: string;
}

/** QQ's "no results" answer (comes as a message, not a list). */
export const isNoResults = (msg: string) => /no results|nothing (was )?found|no matches/i.test(msg);

export function parseSearchResults(doc: Document, url: string): SearchResults {
  const results: SearchResult[] = [];
  const rows = doc.querySelectorAll('.block-body > li.block-row, .block-body > .block-row, li.searchResult');
  for (const row of rows) {
    const link = row.querySelector('.contentRow-title a[href], h3 a[href]');
    if (!link) continue;
    const labels = [...row.querySelectorAll('.contentRow-title .label, .contentRow-title .labelLink')].map((l) => text(l)).filter(Boolean);
    const titleEl = link.cloneNode(true) as Element;
    titleEl.querySelectorAll('.label, .labelLink, .label-append').forEach((l) => l.remove());
    const minor = row.querySelector('.contentRow-minor');
    let forum = '';
    let what = '';
    for (const li of minor?.querySelectorAll('li') ?? []) {
      const t = text(li);
      if (/^(forum|in)\s*:/i.test(t)) forum = t.replace(/^(forum|in)\s*:\s*/i, '');
      else if (/^(thread|post|threadmark|profile post|reply|status|tag|conversation)/i.test(t) && !what) what = t;
    }
    if (!forum) forum = text(minor?.querySelector('a[href*="/forums/"]'));
    const author = text(row.querySelector('.contentRow-minor .username, .username')) || text(minor?.querySelector('li'));
    results.push({
      title: text(titleEl) || text(link),
      href: appRouteForQQ(link.getAttribute('href')),
      snippet: plainOf(row.querySelector('.contentRow-snippet')),
      author,
      when: when(minor ?? row),
      forum,
      what,
      labels,
    });
  }
  return { ...pageCount(doc), results, url };
}

/** Words only: page code (scripts, styles) left out. */
function plainOf(el: Element | null): string {
  if (!el) return '';
  const c = el.cloneNode(true) as Element;
  c.querySelectorAll('script, style, noscript, template').forEach((x) => x.remove());
  return text(c);
}

/** QQ address for another page of the same result list. */
export function resultsPage(url: string, page: number): string {
  const full = qqUrl(url);
  if (!full) return url;
  const u = new URL(full);
  u.pathname = u.pathname.replace(/\/page-\d+\/?$/, '/');
  if (page > 1) u.searchParams.set('page', String(page));
  else u.searchParams.delete('page');
  return u.pathname + u.search;
}
