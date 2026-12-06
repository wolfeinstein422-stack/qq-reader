// Sheet for one paragraph (press and hold in the reader) or one bookmark (edit
// its note): bookmark it with an optional note, change the note, remove it,
// or copy the paragraph's text.
import { useEffect, useState } from 'preact/hooks';
import { closeOnBack } from '../backButton';
import { MAX_NOTE } from '../reading/store';

interface Props {
  /** The paragraph's text (shown shortened; copied whole). */
  text: string;
  /** Its note, if it's already bookmarked. */
  note?: string;
  bookmarked: boolean;
  onSave: (note: string) => void;
  onRemove?: () => void;
  onCopy?: () => void;
  onClose: () => void;
}

export function ParagraphSheet({ text, note, bookmarked, onSave, onRemove, onCopy, onClose }: Props) {
  const [value, setValue] = useState(note ?? '');
  useEffect(() => closeOnBack(onClose), []);
  const short = text.length > 140 ? `${text.slice(0, 140).trimEnd()}…` : text;
  return (
    <div class="sheet-layer">
      <div class="sheet-backdrop" onClick={onClose} />
      <div class="sheet para-sheet" role="dialog" aria-modal="true" aria-labelledby="para-title">
        <h2 id="para-title" class="sheet-title">{bookmarked ? 'Bookmark' : 'This paragraph'}</h2>
        <blockquote class="para-quote">{short}</blockquote>
        <label class="para-note">
          <span>Note (optional)</span>
          <textarea
            rows={2}
            maxLength={MAX_NOTE}
            value={value}
            placeholder="e.g. funny bit"
            onInput={(e) => setValue((e.target as HTMLTextAreaElement).value)}
          />
        </label>
        <div class="para-actions">
          <button type="button" class="btn primary" onClick={() => onSave(value)}>
            {bookmarked ? 'Save note' : '🔖 Bookmark this paragraph'}
          </button>
          {bookmarked && onRemove && (
            <button type="button" class="btn" onClick={onRemove}>Remove bookmark</button>
          )}
          {onCopy && (
            <button type="button" class="btn" onClick={onCopy}>Copy text</button>
          )}
          <button type="button" class="btn" onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

/** Copies text; true if it worked. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older Android browsers: the old way.
    const t = document.createElement('textarea');
    t.value = text;
    t.setAttribute('readonly', '');
    t.style.position = 'fixed';
    t.style.opacity = '0';
    document.body.appendChild(t);
    t.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    t.remove();
    return ok;
  }
}
