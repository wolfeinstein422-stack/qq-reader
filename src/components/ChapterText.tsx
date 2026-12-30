// A chapter's text: press and hold a paragraph to bookmark or copy it, and
// teal stripes beside bookmarked paragraphs.
import { memo } from 'preact/compat';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ChapterPost } from '../qq/chapters';
import { addBookmark, removeBookmark, setBookmarkNote, useBookmarks, type Bookmark } from '../reading/store';
import type { ChapterPlace } from '../reading/useReadingSpot';
import { offsetAtY, offsetOf, paragraphAt, rangeOf, relocate, skipSpace, snippetAt, textMap } from '../reading/textPos';
import { showNote } from '../auth';
import { Content } from './Content';
import { ParagraphSheet, copyText } from './ParagraphSheet';

/**
 * Where a press and hold landed in the chapter's text: the line at that
 * height, found by the app itself (the browser's own lookup fails on some
 * browsers for text that can't be selected).
 */
function offsetAtPoint(text: HTMLElement, y: number, target: EventTarget | null): number {
  const map = textMap(text);
  const r = text.getBoundingClientRect();
  if (r.height > 0 && y >= r.top && y <= r.bottom) return offsetAtY(map, y);
  // No layout (tests without a screen): the paragraph that was touched.
  return target instanceof Node && text.contains(target) ? Math.max(0, offsetOf(map, target, 0)) : -1;
}

interface Held {
  offset: number;
  text: string;
  mark?: Bookmark;
}

const HOLD_MS = 500;

/** Teal stripes beside bookmarked paragraphs; redrawn when the text's size changes. */
function useStripes(text: { current: HTMLElement | null }, marks: Bookmark[], shown: unknown) {
  const [stripes, setStripes] = useState<{ id: string; top: number; height: number }[]>([]);
  useEffect(() => {
    const el = text.current;
    if (!el) return;
    const draw = () => {
      if (!marks.length) return setStripes((s) => (s.length ? [] : s));
      const map = textMap(el);
      const base = el.getBoundingClientRect().top;
      const out: { id: string; top: number; height: number }[] = [];
      for (const b of marks) {
        const p = paragraphAt(map, relocate(map, b.offset, b.para, b.snippet));
        const range = rangeOf(map, p.start, Math.max(p.start + 1, p.end));
        const rs = range && typeof range.getClientRects === 'function' ? [...range.getClientRects()].filter((r) => r.height) : [];
        if (!rs.length) continue;
        const top = Math.min(...rs.map((r) => r.top));
        const bottom = Math.max(...rs.map((r) => r.bottom));
        out.push({ id: b.id, top: top - base, height: bottom - top });
      }
      // Only redraw when a stripe really moved (pictures loading resize the text often).
      setStripes((old) =>
        old.length === out.length && old.every((x, i) => x.id === out[i]!.id && Math.abs(x.top - out[i]!.top) < 0.5 && Math.abs(x.height - out[i]!.height) < 0.5) ? old : out,
      );
    };
    draw();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => draw());
    ro.observe(el);
    return () => ro.disconnect();
  }, [marks, shown]);
  return stripes;
}

interface Props {
  chapter: ChapterPost;
  place: ChapterPlace;
  textRef: { current: HTMLDivElement | null };
}

export const ChapterText = memo(function ChapterText({ chapter, place, textRef }: Props) {
  const allMarks = useBookmarks(place.thread);
  const marks = useMemo(() => allMarks.filter((b) => b.post === place.post), [allMarks, place.post]);
  const stripes = useStripes(textRef, marks, chapter);
  const [held, setHeld] = useState<Held | null>(null);

  // Press and hold a paragraph: open its sheet.
  const hold = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number; fired?: boolean } | null>(null);
  const lastHold = useRef(0);
  const openHeld = (y: number, target: EventTarget | null) => {
    const el = textRef.current;
    if (!el) return;
    const o = offsetAtPoint(el, y, target);
    if (o < 0) return;
    const map = textMap(el);
    // Held on the gap between paragraphs: take the next one.
    const p = paragraphAt(map, skipSpace(map, o));
    const paraText = map.text.slice(p.start, p.end).trim();
    if (!paraText) return;
    const mark = marks.find((b) => {
      const at = relocate(map, b.offset, b.para, b.snippet);
      return at >= p.start && at <= p.end;
    });
    setHeld({ offset: p.start, text: paraText, mark });
  };
  const cancelHold = () => {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  };
  const onTouchStart = (e: TouchEvent) => {
    cancelHold();
    if (e.touches.length !== 1) return;
    const t = e.touches[0]!;
    const target = e.target;
    const h: NonNullable<typeof hold.current> = { x: t.clientX, y: t.clientY, timer: setTimeout(() => {
      h.fired = true;
      lastHold.current = Date.now();
      openHeld(t.clientY, target);
    }, HOLD_MS) };
    hold.current = h;
  };
  const onTouchEnd = (e: TouchEvent) => {
    // Lifting the finger after a hold must not count as a tap (it would close the sheet straight away).
    if (hold.current?.fired) e.preventDefault();
    cancelHold();
  };
  const onTouchMove = (e: TouchEvent) => {
    const t = e.touches[0];
    if (hold.current && t && Math.hypot(t.clientX - hold.current.x, t.clientY - hold.current.y) > 10) cancelHold();
  };
  const onContextMenu = (e: MouseEvent) => {
    // Android also reports a press and hold this way: don't open the sheet twice.
    e.preventDefault();
    const h = hold.current;
    if (h) {
      // During a press and hold: open now (if not already), and still ignore the finger lifting.
      clearTimeout(h.timer);
      if (!h.fired) {
        h.fired = true;
        lastHold.current = Date.now();
        openHeld(h.y, e.target);
      }
      return;
    }
    if (Date.now() - lastHold.current > 1000) openHeld(e.clientY, e.target);
  };
  // Touch start/move: added as "passive" so the phone never waits for the app before scrolling.
  const touchHandlers = useRef({ onTouchStart, onTouchMove });
  touchHandlers.current = { onTouchStart, onTouchMove };
  useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    const start = (e: TouchEvent) => touchHandlers.current.onTouchStart(e);
    const move = (e: TouchEvent) => touchHandlers.current.onTouchMove(e);
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      cancelHold();
    };
  }, []);
  // The chapter itself is drawn once per chapter, not again when the sheet or stripes change.
  const body = useMemo(() => <Content content={chapter.body} />, [chapter]);

  const saveHeld = (note: string) => {
    if (!held) return;
    if (held.mark) {
      setBookmarkNote(held.mark.id, note);
      showNote('Note saved', 2000);
    } else {
      const el = textRef.current;
      const map = el ? textMap(el) : null;
      const s = map ? snippetAt(map, held.offset) : { para: held.offset, snippet: held.text.slice(0, 160) };
      const b = addBookmark({ ...place, offset: held.offset, ...s }, note);
      showNote(b ? 'Bookmarked' : "Couldn't save the bookmark (the phone's storage may be full)", 2500);
    }
    setHeld(null);
  };
  return (
    <>
      <div
        class="chapter-text"
        ref={textRef}
        onTouchEnd={onTouchEnd}
        onTouchCancel={cancelHold}
        onContextMenu={onContextMenu}
      >
        {body}
        {stripes.map((x) => (
          <div key={x.id} class="bookmark-stripe" data-no-text style={{ top: `${x.top}px`, height: `${x.height}px` }} aria-hidden="true" />
        ))}
      </div>
      {held && (
        <ParagraphSheet
          text={held.text}
          note={held.mark?.note}
          bookmarked={!!held.mark}
          onSave={saveHeld}
          onRemove={() => {
            if (held.mark) removeBookmark(held.mark.id);
            showNote('Bookmark removed', 2000);
            setHeld(null);
          }}
          onCopy={() => {
            const t = held.text;
            setHeld(null);
            void copyText(t).then((ok) => showNote(ok ? 'Copied' : "Couldn't copy", 2000));
          }}
          onClose={() => setHeld(null)}
        />
      )}
    </>
  );
});
