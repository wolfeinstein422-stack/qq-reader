// Library (step 3.1): one list of the owner's stories, those they added and
// those saved for offline reading, most recently read first.
import { useState } from 'preact/hooks';
import { useSaved, type SavedStory } from '../offline/store';
import { deleteAllSaved, deleteSaved } from '../offline/save';
import { addToLibrary, forgetStory, removeFromLibrary, setShelf, setStoryAlerts, SHELVES, useLibrary, type LibraryEntry, type ShelfId } from '../library/store';
import { setSettings, useSetting } from '../settings';
import { freshChapters, useCheckResults, useCheckSettings } from '../checks/store';
import { getReading, placeHash, useReading } from '../reading/store';
import { askGetNew, SaveProgress, SavingButtons } from '../components/SaveButtons';
import { confirm } from '../components/ConfirmSheet';
import { ShelfSheet } from '../components/ShelfSheet';
import { chaptersHash } from '../routes';
import { go } from '../navigate';
import { sizeLabel } from '../ui/format';
import { TopBar } from '../components/TopBar';
import { LibrarySwitch } from '../components/LibrarySwitch';

interface Item {
  key: string;
  id: string;
  title: string;
  author: string;
  saved?: SavedStory;
  /** When it was last read, else added. */
  at: number;
  /** Has a Library entry (stories saved before step 3.1 may not). */
  listed?: boolean;
  alerts?: boolean;
  shelf?: ShelfId;
  note?: string;
}

/** Stories added (and not taken out), plus saved stories with no Library entry (saved before step 3.1). */
export function libraryItems(entries: LibraryEntry[], saved: SavedStory[]): Item[] {
  const byKey = new Map(saved.map((s) => [s.key, s]));
  const items: Item[] = [];
  const seen = new Set<string>();
  for (const e of entries) {
    seen.add(e.key);
    if (e.out) continue;
    const s = byKey.get(e.key);
    items.push({ key: e.key, id: e.id, title: e.title || s?.title || '', author: e.author || s?.author || '', saved: s, at: e.added, listed: true, alerts: e.alerts !== false, shelf: e.shelf, note: e.note });
  }
  for (const s of saved) if (!seen.has(s.key)) items.push({ key: s.key, id: s.id, title: s.title, author: s.author, saved: s, at: s.at });
  for (const it of items) it.at = Math.max(it.at, getReading(it.id).spot?.at ?? 0);
  return items.sort((a, b) => b.at - a.at);
}

export type LibrarySort = 'read' | 'new' | 'title';
const SORTS: { id: LibrarySort; label: string }[] = [
  { id: 'read', label: 'Last read' },
  { id: 'new', label: 'New first' },
  { id: 'title', label: 'Title' },
];

/** Lower case without accents, so "Pokemon" finds "Pokémon". */
const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** The list as asked for: every word typed must be in the title or author. `items` come last read first. */
export function arrange(items: Item[], find: string, sort: LibrarySort, fresh: (key: string) => number): Item[] {
  const words = plain(find).split(/\s+/).filter(Boolean);
  const out = words.length ? items.filter((it) => words.every((w) => plain(`${it.title} ${it.author}`).includes(w))) : [...items];
  if (sort === 'new') out.sort((a, b) => fresh(b.key) - fresh(a.key));
  // "The" and "A" don't count, as on a bookshelf.
  const name = (it: Item) => plain(it.title).replace(/^[^\p{L}\p{N}]+/u, '').replace(/^(the|an|a) (?=\S)/, '');
  if (sort === 'title') out.sort((a, b) => name(a).localeCompare(name(b), undefined, { numeric: true }));
  return out;
}

/** What was typed, kept while the app is open so Back returns to the same list. */
let lastFind = '';
let lastShelf: ShelfId | null = null;

const open = (href: string) => (e: Event) => {
  e.preventDefault();
  go(href);
};

function askRemove(it: Item) {
  const name = it.title || 'This story';
  const marked = !!(it.note || it.shelf);
  if (!it.saved) {
    confirm({
      title: 'Remove from Library?',
      text: `"${name}" leaves your Library.${marked ? ' Its shelf and your note go with it.' : ''} Your reading spot and bookmarks are kept.`,
      yes: 'Remove',
      onYes: () => removeFromLibrary(it.id),
    });
    return;
  }
  confirm({
    title: 'Remove from Library?',
    text: `"${name}" has a saved copy (${sizeLabel(it.saved.bytes)}). Delete it too, or keep it for offline reading?${marked ? ' Its shelf and your note are deleted with the copy; if you keep it, they come back when you add the story again.' : ''} Your reading spot and bookmarks are kept either way.`,
    yes: 'Delete it too',
    onYes: () => {
      forgetStory(it.id);
      void deleteSaved(it.key);
    },
    alt: { label: 'Keep saved copy', onClick: () => removeFromLibrary(it.id, true) },
  });
}

function StoryRow({ it, fresh, alerts, onShelf }: { it: Item; fresh: number; alerts: boolean; onShelf: () => void }) {
  const [busy, setBusy] = useState(false);
  const { spot } = useReading(it.id);
  const s = it.saved;
  const list = chaptersHash(it.id);
  const href = spot ? placeHash(spot) : list;
  const saving = !!s && (s.status !== 'done' || !!s.job);
  const count = s ? (s.whole ? `${Object.keys(s.posts).length} of ${s.chapters.length} ch` : `${Object.keys(s.posts).length} ch`) : '';
  return (
    <li class="row saved-row library-row">
      <a class="row-main" href={href} onClick={open(href)}>
        <span class="row-title">
          {fresh > 0 && <span class="badge new">{fresh} new</span>}
          {it.title || 'Story'}
        </span>
        {it.author && <span class="row-meta"><span>by {it.author}</span></span>}
        <span class={`library-spot${spot ? '' : ' muted'}`}>
          {spot ? `${spot.pct >= 100 ? 'Read' : 'Continue'} · ${spot.chapter || 'chapter'}` : 'Not started'}
        </span>
        {s && !saving && (
          <span class="saved-badge">
            ⬇ Saved · {count} · {sizeLabel(s.bytes)}
            {s.pictures ? ' · pictures ✓' : ''}
          </span>
        )}
      </a>
      {it.note && <p class="story-note">✎ {it.note}</p>}
      {s?.problem && <p class="save-problem">{s.problem}</p>}
      {saving ? (
        <div class="saved-tools">
          <SaveProgress story={s!} />
          <SavingButtons story={s!} />
        </div>
      ) : (
        <div class="saved-tools save-actions">
          <a class="btn small" href={list} onClick={open(list)}>Chapters</a>
          <button type="button" class="btn small" aria-label={`Shelf and note for ${it.title || 'this story'}`} onClick={onShelf}>
            {SHELVES.find((x) => x.id === it.shelf)?.label ?? 'Shelf'} ▾
          </button>
          {s?.whole && (
            <button type="button" class="btn small" disabled={busy} onClick={async () => { setBusy(true); await askGetNew(s); setBusy(false); }}>
              {busy ? 'Checking…' : 'Get new chapters'}
            </button>
          )}
          {it.listed && (
            <button
              type="button"
              class={`icon-btn bell${alerts ? ' on' : ''}`}
              aria-pressed={alerts}
              aria-label={`Alerts for new chapters of ${it.title || 'this story'}`}
              onClick={() => setStoryAlerts(it.id, !alerts)}
            >
              {alerts ? '🔔' : '🔕'}
            </button>
          )}
          <button type="button" class="icon-btn" aria-label={`Remove ${it.title || 'this story'} from Library`} onClick={() => askRemove(it)}>
            🗑
          </button>
        </div>
      )}
    </li>
  );
}

export function LibraryScreen() {
  const entries = useLibrary();
  const saved = useSaved();
  const items = libraryItems(entries, saved);
  const results = useCheckResults();
  const n = items.length;
  const [find, setFind] = useState(lastFind);
  const sort = useSetting('librarySort');
  const [picked, setPicked] = useState(lastShelf);
  const shelf = n > 1 ? picked : null;
  const pick = (id: ShelfId | null) => setPicked((lastShelf = id));
  const [shelving, setShelving] = useState<Item | null>(null);
  const checksOn = useCheckSettings().on;
  const shown = arrange(shelf ? items.filter((it) => it.shelf === shelf) : items, n > 1 ? find : '', sort, (key) => freshChapters(results, key));
  const look = (v: string) => setFind((lastFind = v));
  const total = saved.reduce((n, s) => n + s.bytes, 0);
  const over = n ? `${n} ${n === 1 ? 'story' : 'stories'}${saved.length ? ` · ${sizeLabel(total)} saved` : ''}` : undefined;
  return (
    <section class="page library-page">
      <TopBar title="Library" over={over} />
      <LibrarySwitch on="stories" />
      {n > 1 && (
        <div class="library-tools">
          <div class="chips group-chips shelf-chips" role="radiogroup" aria-label="Shelf">
            {[{ id: null, label: 'All' }, ...SHELVES].map((x) => (
              <button key={x.label} type="button" role="radio" aria-checked={shelf === x.id} class={shelf === x.id ? 'chip on' : 'chip'} onClick={() => pick(x.id)}>
                {x.label} {x.id ? items.filter((it) => it.shelf === x.id).length : n}
              </button>
            ))}
          </div>
          <div class="library-find">
            <input
              type="text"
              class="findbar-input"
              enterkeyhint="search"
              autocomplete="off"
              placeholder="Find by title or author"
              aria-label="Find in your Library"
              value={find}
              onInput={(e) => look(e.currentTarget.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
            {find && <button type="button" class="icon-btn" aria-label="Clear" onClick={() => look('')}>✕</button>}
          </div>
          <div class="library-sort">
            <span class="set-label" id="library-sort">Sort</span>
            <div class="seg" role="radiogroup" aria-labelledby="library-sort">
              {SORTS.map((x) => (
                <button key={x.id} type="button" role="radio" aria-checked={sort === x.id} class={sort === x.id ? 'seg-btn on' : 'seg-btn'} onClick={() => setSettings({ librarySort: x.id })}>
                  {x.label}
                </button>
              ))}
            </div>
          </div>
          {sort === 'new' && !checksOn && <p class="set-hint">New chapters are found by background checks. Turn them on in Settings.</p>}
        </div>
      )}
      {n > 0 && !shown.length ? (
        <div class="empty"><p class="empty-text">{find.trim() ? `No story ${shelf ? 'on this shelf' : 'in your Library'} matches “${find.trim()}”.` : 'Nothing on this shelf yet. Tap “Shelf ▾” on a story to put it here.'}</p></div>
      ) : n ? (
        <ul class="list saved-list">
          {shown.map((it) => (
            <StoryRow key={it.key} it={it} fresh={freshChapters(results, it.key)} alerts={it.alerts !== false} onShelf={() => setShelving(it)} />
          ))}
        </ul>
      ) : (
        <div class="empty">
          <p class="empty-heading">Start your Library</p>
          <p class="empty-text">
            Open a story's chapter list and tap “+ Add to Library”. Stories you save for offline reading show here too.
          </p>
        </div>
      )}
      {shelving && (
        <ShelfSheet
          title={shelving.title || 'This story'}
          shelf={shelving.shelf}
          note={shelving.note}
          onSave={(to, note) => {
            // Stories saved before the Library list existed get an entry first.
            if (!shelving.listed) addToLibrary({ id: shelving.id, title: shelving.title, author: shelving.author });
            setShelf(shelving.id, to, note);
            setShelving(null);
          }}
          onClose={() => setShelving(null)}
        />
      )}
      {saved.length > 0 && (
        <div class="saved-footer">
          <button
            type="button"
            class="btn danger"
            onClick={() =>
              confirm({
                title: 'Delete all saved stories?',
                text: `Every saved story (${sizeLabel(total)}) is deleted from the phone. Stories stay in your Library, and reading spots and bookmarks are kept.`,
                yes: 'Delete all',
                onYes: () => void deleteAllSaved(),
              })
            }
          >
            Delete all saved
          </button>
        </div>
      )}
    </section>
  );
}
