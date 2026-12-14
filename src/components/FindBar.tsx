// Search bar for a word inside the open chapter or thread page (step 2.4).
// Sits at the top of the screen while open; ▲ ▼ (or Enter) move between
// matches; ✕ or the phone's Back button closes it and clears the highlights.
import { useEffect, useRef, useState } from 'preact/hooks';
import { closeOnBack } from '../backButton';
import { main } from '../navigate';
import { rangeOf } from '../reading/textPos';
import { findAll, MAX_MATCHES, MIN_LETTERS, openAround, paint, placeOf, unpaint, type Found } from '../reading/findInPage';

const WAIT_MS = 250;

export function FindButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" class="icon-btn" aria-label="Find in page" onClick={onClick}>
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="2.2" fill="none" />
        <path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
      </svg>
    </button>
  );
}

/** Scrolls so the match sits about a third of the way down the screen. */
function scrollTo(r: Range) {
  const m = main();
  if (!m || typeof r.getBoundingClientRect !== 'function') return;
  const box = r.getBoundingClientRect();
  const area = m.getBoundingClientRect();
  if (!box.height && !box.width) return;
  m.scrollTop += box.top - area.top - m.clientHeight / 3;
}

interface Props {
  /** The text to search: the chapter, or the posts on a thread page. */
  root: () => Element | null;
  /** Changes when the page's text is reloaded, so the search runs again. */
  version: unknown;
  onClose: () => void;
}

export function FindBar({ root, version, onClose }: Props) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found | null>(null);
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    const stop = closeOnBack(onClose);
    return () => {
      stop();
      unpaint();
    };
  }, []);

  // Search a moment after typing stops (long chapters: not on every letter).
  useEffect(() => {
    const t = setTimeout(() => {
      const el = root();
      const f = el ? findAll(el, query) : null;
      setFound(f);
      setAt(0);
    }, WAIT_MS);
    return () => clearTimeout(t);
  }, [query, version]);

  // Light up the matches and bring the current one into view.
  useEffect(() => {
    const el = root();
    if (!found || !el || !found.matches.length) {
      unpaint();
      return;
    }
    const m = found.matches[at]!;
    if (m.place === 'folded') {
      openAround(found.map, m, el);
      // Other matches in the spoiler that just opened are on show now too.
      for (const x of found.matches) if (x.place === 'folded') x.place = placeOf(found.map, x.start, el);
    }
    const ranges = found.matches.filter((x) => x.place === 'shown').map((x) => rangeOf(found.map, x.start, x.end)).filter((r): r is Range => !!r);
    const current = rangeOf(found.map, m.start, m.end);
    // After an opened spoiler has been laid out.
    const frame = requestAnimationFrame(() => {
      paint(ranges, current);
      if (current) scrollTo(current);
    });
    return () => cancelAnimationFrame(frame);
  }, [found, at]);

  const n = found?.matches.length ?? 0;
  const move = (step: 1 | -1) => n && setAt((i) => (i + step + n) % n);

  let status = '';
  if (found && [...query.trim()].length >= MIN_LETTERS) {
    status = n ? `${at + 1} of ${n}${found.more ? '+' : ''}` : 'No matches';
  }
  const hiddenNote = found?.hidden ? `${found.hidden} more in hidden spoilers` : '';

  return (
    <div class="findbar" role="search">
      <div class="findbar-row">
        <input
          ref={input}
          class="findbar-input"
          type="search"
          enterKeyHint="search"
          placeholder="Find in page"
          aria-label="Find in page"
          autocomplete="off"
          value={query}
          onInput={(e) => setQuery((e.target as HTMLInputElement).value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              move(e.shiftKey ? -1 : 1);
            }
          }}
        />
        <span class="findbar-count" aria-live="polite">{status}</span>
        <button type="button" class="icon-btn small" aria-label="Previous match" disabled={!n} onClick={() => move(-1)}>
          ▲
        </button>
        <button type="button" class="icon-btn small" aria-label="Next match" disabled={!n} onClick={() => move(1)}>
          ▼
        </button>
        <button type="button" class="icon-btn small" aria-label="Close search" onClick={onClose}>
          ✕
        </button>
      </div>
      {(hiddenNote || found?.more) && (
        <p class="findbar-note">
          {hiddenNote}
          {hiddenNote && found?.more ? ' · ' : ''}
          {found?.more ? `Only the first ${MAX_MATCHES} are shown — type more letters` : ''}
        </p>
      )}
    </div>
  );
}
