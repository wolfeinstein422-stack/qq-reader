// Reader: opens a chapter at the saved spot, and saves the spot while reading.
import { useEffect, useRef } from 'preact/hooks';

import { hasSavedScroll, main, restoreScroll } from '../navigate';
import { getBookmarks, getReading, markDone, saveSpot, type Place } from './store';
import { offsetAtY, relocate, skipSpace, snippetAt, textMap, yOfOffset } from './textPos';

/** The chapter being read, without the spot inside it. */
export type ChapterPlace = Omit<Place, 'offset' | 'para' | 'snippet'>;

/** Gap left above the saved line when opening at it. */
export const TOP_GAP = 12;
const SAVE_AFTER_MS = 600;

/** Scrolls so a position's line sits near the top. Keeps aiming for a moment while pictures load; stops on touch. */
export function scrollToOffset(text: () => HTMLElement | null, find: (el: HTMLElement) => number, done: () => void): void {
  const m = main();
  if (!m) return done();
  let frames = 0;
  let still = 0;
  let stop = false;
  const touched = () => (stop = true);
  m.addEventListener('touchstart', touched, { once: true, passive: true });
  const aim = () => {
    const el = text();
    if (stop || !el || !el.isConnected) return finish();
    const y = yOfOffset(textMap(el), find(el));
    if (y === null) return finish();
    const off = y - m.getBoundingClientRect().top - TOP_GAP;
    if (Math.abs(off) < 1) still++;
    else {
      still = 0;
      const before = m.scrollTop;
      m.scrollTop += off;
      if (m.scrollTop === before) still++; // can't scroll further (end of the chapter)
    }
    if (still < 3 && ++frames < 40) requestAnimationFrame(aim);
    else finish();
  };
  const finish = () => {
    m.removeEventListener('touchstart', touched);
    done();
  };
  aim();
}

/**
 * `text`: the chapter's text. `ready`: the chapter is shown. `start`: a spot
 * the address asks for (from Continue or a bookmark).
 */
export function useReadingSpot(text: { current: HTMLElement | null }, place: ChapterPlace | null, start?: number): void {
  const armed = useRef(false);
  /** The spot last saved, to go back to after the phone is turned. */
  const last = useRef<{ offset: number } | null>(null);
  const where = useRef(place);
  where.current = place;

  const save = () => {
    const p = where.current;
    const el = text.current;
    const m = main();
    if (!armed.current || !p || !el?.isConnected || !m) return;
    const map = textMap(el);
    const top = m.getBoundingClientRect().top;
    const atEnd = m.scrollTop + m.clientHeight >= m.scrollHeight - 4 || el.getBoundingClientRect().bottom <= m.getBoundingClientRect().bottom;
    const offset = el.getBoundingClientRect().top >= top ? 0 : skipSpace(map, offsetAtY(map, top + 1));
    const s = snippetAt(map, offset);
    last.current = { offset };
    saveSpot({ ...p, offset, ...s, pct: atEnd ? 100 : map.text.length ? (offset / map.text.length) * 100 : 0 });
    if (atEnd) markDone(p.thread, p.post);
  };

  // Open at the right spot, once the chapter is shown.
  const ready = !!place;
  useEffect(() => {
    if (!ready || armed.current) return;
    const arm = () => {
      armed.current = true;
      save();
    };
    if (hasSavedScroll(location.hash)) {
      restoreScroll(); // Back to this page: exactly where it was.
      arm();
      return;
    }
    const p = where.current!;
    let target: { offset: number; para: number; snippet: string } | undefined;
    const spot = getReading(p.thread).spot;
    if (start !== undefined) {
      const same = (x: { post: string; offset: number }) => x.post === p.post && x.offset === start;
      target = (spot && same(spot) ? spot : undefined) ?? getBookmarks(p.thread).find(same) ?? { offset: start, para: start, snippet: '' };
    } else if (spot && spot.post === p.post && spot.offset > 0 && spot.pct < 100) {
      target = spot;
    }
    if (!target || (target.offset === 0 && !target.snippet)) return arm();
    const t = target;
    scrollToOffset(() => text.current, (el) => relocate(textMap(el), t.offset, t.para, t.snippet), arm);
  }, [ready]);

  // Save a moment after scrolling stops, when leaving, and when the app goes to the background.
  useEffect(() => {
    const m = main();
    if (!m) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let measured = 0;
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(save, SAVE_AFTER_MS);
      // Note the line at the top now and then (cheap), in case the phone is turned before the save.
      const el = text.current;
      if (!armed.current || !el || Date.now() - measured < 250) return;
      measured = Date.now();
      const top = m.getBoundingClientRect().top;
      last.current = { offset: el.getBoundingClientRect().top >= top ? 0 : offsetAtY(textMap(el), top + 1) };
    };
    const now = () => {
      clearTimeout(timer);
      save();
    };
    const onHidden = () => document.visibilityState === 'hidden' && now();
    // Phone turned: the text rewraps, so put the same line back at the top.
    let width = m.clientWidth;
    const onResize = () => {
      if (m.clientWidth === width) return; // e.g. the keyboard opening: nothing rewraps
      width = m.clientWidth;
      const l = last.current;
      if (!armed.current || !l || l.offset === 0) return;
      clearTimeout(timer);
      armed.current = false;
      scrollToOffset(() => text.current, () => l.offset, () => (armed.current = true));
    };
    window.addEventListener('resize', onResize);
    m.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('hashchange', now);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      clearTimeout(timer);
      m.removeEventListener('scroll', onScroll);
      window.removeEventListener('hashchange', now);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('resize', onResize);
    };
  }, []);
}
