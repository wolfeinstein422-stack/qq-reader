// Library (step 3.1): one list of the owner's stories, those they added and
// those saved for offline reading, most recently read first.
import { useState } from 'preact/hooks';
import { useSaved, type SavedStory } from '../offline/store';
import { deleteAllSaved, deleteSaved } from '../offline/save';
import { forgetStory, removeFromLibrary, setStoryAlerts, useLibrary, type LibraryEntry } from '../library/store';
import { freshChapters, useCheckResults } from '../checks/store';
import { getReading, placeHash, useReading } from '../reading/store';
import { askGetNew, SaveProgress, SavingButtons } from '../components/SaveButtons';
import { confirm } from '../components/ConfirmSheet';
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
    items.push({ key: e.key, id: e.id, title: e.title || s?.title || '', author: e.author || s?.author || '', saved: s, at: e.added, listed: true, alerts: e.alerts !== false });
  }
  for (const s of saved) if (!seen.has(s.key)) items.push({ key: s.key, id: s.id, title: s.title, author: s.author, saved: s, at: s.at });
  for (const it of items) it.at = Math.max(it.at, getReading(it.id).spot?.at ?? 0);
  return items.sort((a, b) => b.at - a.at);
}

const open = (href: string) => (e: Event) => {
  e.preventDefault();
  go(href);
};

function askRemove(it: Item) {
  const name = it.title || 'This story';
  if (!it.saved) {
    confirm({
      title: 'Remove from Library?',
      text: `"${name}" leaves your Library. Your reading spot and bookmarks are kept.`,
      yes: 'Remove',
      onYes: () => removeFromLibrary(it.id),
    });
    return;
  }
  confirm({
    title: 'Remove from Library?',
    text: `"${name}" has a saved copy (${sizeLabel(it.saved.bytes)}). Delete it too, or keep it for offline reading? Your reading spot and bookmarks are kept either way.`,
    yes: 'Delete it too',
    onYes: () => {
      forgetStory(it.id);
      void deleteSaved(it.key);
    },
    alt: { label: 'Keep saved copy', onClick: () => removeFromLibrary(it.id, true) },
  });
}

function StoryRow({ it, fresh, alerts }: { it: Item; fresh: number; alerts: boolean }) {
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
      {s?.problem && <p class="save-problem">{s.problem}</p>}
      {saving ? (
        <div class="saved-tools">
          <SaveProgress story={s!} />
          <SavingButtons story={s!} />
        </div>
      ) : (
        <div class="saved-tools save-actions">
          <a class="btn small" href={list} onClick={open(list)}>Chapters</a>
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
  const total = saved.reduce((n, s) => n + s.bytes, 0);
  const n = items.length;
  const over = n ? `${n} ${n === 1 ? 'story' : 'stories'}${saved.length ? ` · ${sizeLabel(total)} saved` : ''}` : undefined;
  return (
    <section class="page library-page">
      <TopBar title="Library" over={over} />
      <LibrarySwitch on="stories" />
      {n ? (
        <ul class="list saved-list">
          {items.map((it) => (
            <StoryRow key={it.key} it={it} fresh={freshChapters(results, it.key)} alerts={it.alerts !== false} />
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
