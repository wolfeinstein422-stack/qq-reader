// Library: stories saved for offline reading (step 2.5). Phase 3 adds the
// owner's full library here.
import { useState } from 'preact/hooks';
import { useSaved, type SavedStory } from '../offline/store';
import { deleteAllSaved, deleteSaved } from '../offline/save';
import { askGetNew, SaveProgress, SavingButtons } from '../components/SaveButtons';
import { confirm } from '../components/ConfirmSheet';
import { chaptersHash } from '../routes';
import { go } from '../navigate';
import { sizeLabel } from '../ui/format';
import { TopBar } from '../components/TopBar';

function StoryRow({ s }: { s: SavedStory }) {
  const [busy, setBusy] = useState(false);
  const href = chaptersHash(s.id);
  const saved = Object.keys(s.posts).length;
  const total = s.whole ? s.chapters.length : 0;
  const count = total ? `${saved} of ${total} ch` : `${saved} chapter${saved === 1 ? '' : 's'} saved`;
  const saving = s.status !== 'done' || !!s.job;
  return (
    <li class="row saved-row">
      <a class="row-main" href={href} onClick={(e) => { e.preventDefault(); go(href); }}>
        <span class="row-title">{s.title || 'Story'}</span>
        <span class="row-meta">
          {s.author && <span>by {s.author}</span>}
          <span>{count}</span>
        </span>
        {!saving && (
          <span class="row-meta">
            <span>{sizeLabel(s.bytes)}</span>
            {s.pictures && <span>pictures ✓</span>}
          </span>
        )}
      </a>
      {s.problem && <p class="save-problem">{s.problem}</p>}
      {saving ? (
        <div class="saved-tools">
          <SaveProgress story={s} />
          <SavingButtons story={s} />
        </div>
      ) : (
        <div class="saved-tools save-actions">
          <button type="button" class="btn small" disabled={busy} onClick={async () => { setBusy(true); await askGetNew(s); setBusy(false); }}>
            {busy ? 'Checking…' : 'Get new chapters'}
          </button>
          <button
            type="button"
            class="icon-btn"
            aria-label={`Delete saved copy of ${s.title || 'this story'}`}
            onClick={() =>
              confirm({
                title: 'Delete saved story?',
                text: `"${s.title || 'This story'}" will no longer be readable offline. Your reading spot and bookmarks are kept.`,
                yes: 'Delete',
                onYes: () => void deleteSaved(s.key),
              })
            }
          >
            🗑
          </button>
        </div>
      )}
    </li>
  );
}

export function LibraryScreen() {
  const stories = useSaved();
  const total = stories.reduce((n, s) => n + s.bytes, 0);
  return (
    <section class="page library-page">
      <TopBar title="Library" over={stories.length ? `Saved for offline · ${sizeLabel(total)}` : undefined} />
      {stories.length ? (
        <>
          <ul class="list saved-list">
            {stories.map((s) => (
              <StoryRow key={s.key} s={s} />
            ))}
          </ul>
          <div class="saved-footer">
            <button
              type="button"
              class="btn danger"
              onClick={() =>
                confirm({
                  title: 'Delete all saved stories?',
                  text: `Every saved story (${sizeLabel(total)}) is deleted from the phone. Reading spots and bookmarks are kept.`,
                  yes: 'Delete all',
                  onYes: () => void deleteAllSaved(),
                })
              }
            >
              Delete all saved
            </button>
          </div>
        </>
      ) : (
        <div class="empty">
          <p class="empty-heading">Nothing saved yet</p>
          <p class="empty-text">
            To read a story without internet, open its chapter list and tap “⬇ Save whole story”, or tap “⬇ Save chapter for offline” at the top of a chapter. Saved stories appear here.
          </p>
        </div>
      )}
    </section>
  );
}
