// Buttons for saving stories to read offline (step 2.5): "Save this chapter"
// in the reader, and the "Save whole story" panel on a story's chapter list.
import { useState } from 'preact/hooks';
import { useSavedStory, type SavedStory } from '../offline/store';
import { cancelSaving, getNewChapters, pauseSaving, resumeSaving, saveChapter, saveStory } from '../offline/save';
import { confirm } from './ConfirmSheet';
import { showNote } from '../auth';
import { sizeLabel } from '../ui/format';

const PICS = 'qq.savePictures';

/** The "Include pictures" switch remembers its last setting. */
function usePicturesChoice(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem(PICS) === '1';
    } catch {
      return false;
    }
  });
  return [
    on,
    (v) => {
      setOn(v);
      try {
        localStorage.setItem(PICS, v ? '1' : '0');
      } catch {
        // Not remembered; still used this time.
      }
    },
  ];
}

export function PicturesSwitch({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label class="save-pics">
      <input type="checkbox" checked={on} onChange={(e) => onChange((e.target as HTMLInputElement).checked)} />
      <span>Include pictures</span>
    </label>
  );
}

export function SaveChapterButton({ thread, post, raw }: { thread: string; post: string; raw: { url: string; html: string; saved?: boolean } }) {
  const story = useSavedStory(thread);
  const [busy, setBusy] = useState(false);
  const [pictures] = usePicturesChoice();
  if (story?.posts[post]) {
    return <p class="saved-mark">⬇ Saved for offline reading</p>;
  }
  return (
    <button
      type="button"
      class="btn small save-chapter"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await saveChapter(thread, post, raw, pictures);
        setBusy(false);
      }}
    >
      {busy ? 'Saving…' : '⬇ Save chapter for offline'}
    </button>
  );
}

/** "45 of 200" with a bar. */
export function SaveProgress({ story }: { story: SavedStory }) {
  const job = story.job;
  const total = job?.items.length ?? 0;
  const done = Math.min(job?.done ?? 0, total);
  const what = job?.kind === 'pictures' ? 'pictures' : 'pages';
  const label =
    story.status === 'saving' ? (job ? `Saving ${what}… ${done} of ${total}` : 'Reading the chapter list…') : story.status === 'paused' ? `Paused · ${done} of ${total} ${what}` : `Stopped · ${done} of ${total} ${what}`;
  return (
    <div class="save-progress">
      <span class="save-progress-label">{label}</span>
      {job && (
        <span class="save-bar" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-label="Saving progress">
          <span style={{ width: `${total ? Math.round((done / total) * 100) : 0}%` }} />
        </span>
      )}
    </div>
  );
}

/** Pause / Resume / Cancel while a story is being saved. */
export function SavingButtons({ story }: { story: SavedStory }) {
  return (
    <div class="save-actions">
      {story.status === 'saving' ? (
        <button type="button" class="btn small" disabled={!story.job} onClick={() => void pauseSaving(story.key)}>
          Pause
        </button>
      ) : (
        <button type="button" class="btn small primary" onClick={() => void resumeSaving(story.key)}>
          Resume
        </button>
      )}
      <button
        type="button"
        class="btn small"
        onClick={() =>
          confirm({
            title: 'Stop saving this story?',
            text: `This stops saving "${story.title || 'this story'}" and deletes what was saved of it so far. (Pause keeps it.)`,
            yes: 'Stop and delete',
            onYes: () => void cancelSaving(story.key),
          })
        }
      >
        Cancel
      </button>
    </div>
  );
}

export async function askGetNew(story: SavedStory): Promise<void> {
  try {
    const n = await getNewChapters(story.key);
    showNote(n ? `Saving ${n} new chapter${n > 1 ? 's' : ''}` : 'No new chapters', 2500);
  } catch {
    showNote("Couldn't check for new chapters. Check the internet connection.", 3000);
  }
}

/** On a story's chapter list: save it all, or the saving status. */
export function SaveStoryPanel({ thread }: { thread: string }) {
  const story = useSavedStory(thread);
  const [pictures, setPictures] = usePicturesChoice();
  const [busy, setBusy] = useState(false);
  if (story && (story.status !== 'done' || story.job)) {
    return (
      <div class="save-panel">
        <SaveProgress story={story} />
        <SavingButtons story={story} />
      </div>
    );
  }
  if (story?.whole) {
    return (
      <div class="save-panel">
        <p class="saved-mark">
          ⬇ Saved for offline · {sizeLabel(story.bytes)}
          {story.pictures ? ' · pictures ✓' : ''}
        </p>
        {story.problem && <p class="save-problem">{story.problem}</p>}
        <button type="button" class="btn small" disabled={busy} onClick={async () => { setBusy(true); await askGetNew(story); setBusy(false); }}>
          {busy ? 'Checking…' : 'Get new chapters'}
        </button>
      </div>
    );
  }
  return (
    <div class="save-panel">
      <button
        type="button"
        class="btn small primary save-story"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await saveStory(thread, pictures);
          setBusy(false);
        }}
      >
        ⬇ Save whole story
      </button>
      <PicturesSwitch on={pictures} onChange={setPictures} />
      {story && <p class="save-note">{Object.keys(story.posts).length} chapters already saved</p>}
    </div>
  );
}
