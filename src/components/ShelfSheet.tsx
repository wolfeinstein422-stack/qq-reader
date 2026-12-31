// Sheet for one Library story: which shelf it's on, and a private note.
import { useEffect, useState } from 'preact/hooks';
import { closeOnBack } from '../backButton';
import { MAX_STORY_NOTE, SHELVES, type ShelfId } from '../library/store';

interface Props {
  title: string;
  shelf?: ShelfId;
  note?: string;
  onSave: (shelf: ShelfId | null, note: string) => void;
  onClose: () => void;
}

export function ShelfSheet({ title, shelf, note, onSave, onClose }: Props) {
  const [to, setTo] = useState<ShelfId | null>(shelf ?? null);
  const [text, setText] = useState(note ?? '');
  useEffect(() => closeOnBack(onClose), []);
  return (
    <div class="sheet-layer">
      <div class="sheet-backdrop" onClick={onClose} />
      <div class="sheet para-sheet" role="dialog" aria-modal="true" aria-labelledby="shelf-title">
        <h2 id="shelf-title" class="sheet-title">{title}</h2>
        <span class="set-label" id="shelf-label">Shelf</span>
        <div class="chips group-chips shelf-chips" role="radiogroup" aria-labelledby="shelf-label">
          {[...SHELVES, { id: null, label: 'None' }].map((x) => (
            <button key={x.label} type="button" role="radio" aria-checked={to === x.id} class={to === x.id ? 'chip on' : 'chip'} onClick={() => setTo(x.id)}>
              {x.label}
            </button>
          ))}
        </div>
        <label class="para-note">
          <span>Private note (only on this phone)</span>
          <textarea rows={3} maxLength={MAX_STORY_NOTE} value={text} onInput={(e) => setText(e.currentTarget.value)} />
        </label>
        <div class="para-actions">
          <button type="button" class="btn primary" onClick={() => onSave(to, text)}>Done</button>
          <button type="button" class="btn" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
