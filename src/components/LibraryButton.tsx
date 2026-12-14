// "+ Add to Library" / "✓ In Library" on a story's chapter list (step 3.1).
import { addToLibrary, removeFromLibrary, useInLibrary } from '../library/store';
import { useSavedStory } from '../offline/store';
import { confirm } from './ConfirmSheet';
import { sizeLabel } from '../ui/format';

export function LibraryButton({ thread, title, author }: { thread: string; title: string; author: string }) {
  const on = useInLibrary(thread);
  const saved = useSavedStory(thread);
  return (
    <button
      type="button"
      class={`btn small library-toggle${on ? ' on' : ''}`}
      aria-pressed={on}
      onClick={() => {
        if (!on) return addToLibrary({ id: thread, title, author });
        if (!saved) return removeFromLibrary(thread);
        confirm({
          title: 'Take out of Library?',
          text: `"${title || 'This story'}" has a saved copy (${sizeLabel(saved.bytes)}). It stays on the phone for offline reading; delete it from the Library tab if you want the space back.`,
          yes: 'Take out',
          onYes: () => removeFromLibrary(thread, true),
        });
      }}
    >
      {on ? '✓ In Library' : '+ Add to Library'}
    </button>
  );
}
