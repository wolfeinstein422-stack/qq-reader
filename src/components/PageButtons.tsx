// ‹ Page 1 of N ›, plus "Go to page…" for long threads.
import { useState } from 'preact/hooks';

interface Props {
  page: number;
  pages: number;
  hrefFor: (page: number) => string;
  onGo: (hash: string) => void;
  /** Bottom of a thread: Previous / Go to page… / Next as words. */
  wide?: boolean;
}

export function PageButtons({ page, pages, hrefFor, onGo, wide }: Props) {
  const [asking, setAsking] = useState(false);
  const [value, setValue] = useState('');
  if (pages <= 1) return null;
  const to = (p: number) => (e: Event) => {
    e.preventDefault();
    onGo(hrefFor(Math.min(pages, Math.max(1, p))));
  };
  const submit = (e: Event) => {
    e.preventDefault();
    const n = Math.round(Number(value));
    if (Number.isFinite(n) && n >= 1) {
      setAsking(false);
      onGo(hrefFor(Math.min(pages, n)));
    }
  };

  return (
    <nav class={wide ? 'pager wide' : 'pager'} aria-label="Pages">
      <a class={page > 1 ? 'pager-btn' : 'pager-btn disabled'} href={hrefFor(page - 1)} aria-disabled={page <= 1} aria-label="Previous page" onClick={page > 1 ? to(page - 1) : (e) => e.preventDefault()}>
        {wide ? '‹ Previous' : '‹'}
      </a>
      {asking ? (
        <form class="pager-ask" onSubmit={submit}>
          <input
            class="pager-input"
            type="number"
            inputMode="numeric"
            min={1}
            max={pages}
            aria-label={`Page number, 1 to ${pages}`}
            placeholder={`1–${pages}`}
            value={value}
            onInput={(e) => setValue((e.target as HTMLInputElement).value)}
            autoFocus
          />
          <button type="submit" class="btn primary small">Go</button>
          <button type="button" class="btn small" onClick={() => setAsking(false)}>Cancel</button>
        </form>
      ) : (
        <button type="button" class="pager-label" onClick={() => { setValue(''); setAsking(true); }} aria-label={`Page ${page} of ${pages}. Go to page…`}>
          {wide ? 'Go to page…' : `Page ${page} of ${pages}`}
          {wide && <span class="pager-sub">Page {page} of {pages}</span>}
        </button>
      )}
      <a class={page < pages ? 'pager-btn' : 'pager-btn disabled'} href={hrefFor(page + 1)} aria-disabled={page >= pages} aria-label="Next page" onClick={page < pages ? to(page + 1) : (e) => e.preventDefault()}>
        {wide ? 'Next ›' : '›'}
      </a>
    </nav>
  );
}
