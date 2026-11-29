// A forum's thread filters and sort order, read from QQ's own Filters menu
// (so every option QQ has appears), and remembered per forum on the phone.
import { changed, readFields, same, startValues, type Field, type Values } from './search';

export interface ForumFilters {
  fields: Field[];
  hidden: [string, string][];
}

/** QQ's address of a forum's Filters menu. */
export const filtersPath = (forumId: string) => `/forums/${forumId}/filters`;

export function parseForumFilters(doc: Document): ForumFilters | null {
  for (const form of doc.querySelectorAll('form')) {
    if (/\/forums\/[^/]+\/filters\/?$/.test(form.getAttribute('action') ?? '')) {
      const { fields } = readFields(doc, form);
      // QQ's form token and "apply" are only for QQ's own menu; never sent.
      return { fields, hidden: [] };
    }
  }
  return null;
}

const isSort = (x: Field) => x.name === 'order' || x.name === 'direction';
export const sortFieldsOf = (f: ForumFilters) => f.fields.filter(isSort);
export const filterFieldsOf = (f: ForumFilters) => f.fields.filter((x) => !isSort(x));

/** QQ's starting choices, with the remembered ones on top. */
export function valuesFor(f: ForumFilters, query: string): Values {
  const v = startValues(f);
  const q = new URLSearchParams(query);
  for (const name of new Set(q.keys())) if (f.fields.some((x) => x.name === name)) v[name] = q.getAll(name).filter((x) => x !== '');
  for (const name of Object.keys(v)) if (q.has(name) && q.getAll(name).every((x) => x === '')) v[name] = [];
  return v;
}

/** What goes after "?" on the forum's address: only choices that differ from QQ's start. */
export function forumQuery(f: ForumFilters, v: Values): string {
  const q = new URLSearchParams();
  for (const x of changed(f.fields, v)) {
    if (x.kind === 'check') {
      if ((v[x.name] ?? []).includes(x.value)) q.append(x.name, x.value);
      continue;
    }
    const vals = v[x.name] ?? [];
    if (!vals.length || (vals.length === 1 && vals[0] === '')) {
      // Cleared a box that QQ fills in: send it empty so QQ knows.
      q.append(x.name, '');
      continue;
    }
    for (const val of vals) q.append(x.name, val);
  }
  return q.toString();
}

/** Words for a chosen value ("Quest" rather than "1"). */
export function shown(x: Field, v: string[]): string {
  if (x.kind === 'choice') return v.map((val) => x.choices.find((c) => c.value === val)?.label ?? val).join(', ');
  if (x.kind === 'check') return '';
  return v.join(', ');
}

/** Small labels for the filters that are on, e.g. "Prefix: Quest". */
export function activeChips(f: ForumFilters, v: Values): { field: Field; label: string }[] {
  return changed(filterFieldsOf(f), v).map((x) => {
    const val = shown(x, v[x.name] ?? []);
    return { field: x, label: x.kind === 'check' ? x.label : `${x.label}: ${val || 'none'}` };
  });
}

/** The current sort in words, e.g. "Title ↑". */
export function sortLabel(f: ForumFilters, v: Values): string {
  const order = f.fields.find((x) => x.name === 'order');
  const dir = f.fields.find((x) => x.name === 'direction');
  const o = order ? shown(order, v[order.name] ?? []) : '';
  const d = v['direction']?.[0];
  return (o || 'Sort') + (dir && d ? (d === 'asc' ? ' ↑' : ' ↓') : '');
}

export const isDefault = (f: ForumFilters, v: Values) => f.fields.every((x) => (x.kind === 'check' ? (v[x.name] ?? []).includes(x.value) === x.start.includes(x.value) : same(v[x.name], x.start)));

// ---------- Remembered on the phone, one entry per forum ----------

const KEY = 'qq-forum-filters';

function readAll(): Record<string, string> {
  try {
    const raw = localStorage.getItem(KEY);
    const all = raw ? (JSON.parse(raw) as unknown) : {};
    return all && typeof all === 'object' ? (all as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function savedQuery(forumId: string): string {
  const q = readAll()[forumId];
  return typeof q === 'string' ? q : '';
}

export function saveQuery(forumId: string, query: string): void {
  try {
    const all = readAll();
    if (query) all[forumId] = query;
    else delete all[forumId];
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage full or blocked: filters still work until the app closes */
  }
}

