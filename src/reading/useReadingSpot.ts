// Reader: opens a chapter at the saved spot, and saves the spot while reading.
import { useEffect, useRef } from 'preact/hooks';

import { hasSavedScroll, main, restoreScroll } from '../navigate';
import { getBookmarks, getReading, markDone, saveSpot, type Place } from './store';
import { TEXT_CHANGED, TEXT_WILL_CHANGE, textVersion } from '../settings';
import { offsetAtY, relocate, skipSpace, snippetAt, textMap, yOfOffset } from './textPos';

/** The chapter being read, without the spot inside it. */
export type ChapterPlace = Omit<Place, 'offset' | 'para' | 'snippet'>;

/**
 * The line at the top when each chapter page was left, and the text settings
 * then. Coming back (Back) normally restores the exact scroll position, but if
 * the text size, font, spacing, spoilers or pictures changed meanwhile, that
 * position holds other words: then the line is put back instead.
 */
const leftAt = new Map<string, { offset: number; version: number }>();

/** Gap left above the saved line when opening at it. */
export const TOP_GAP = 12;
const SAVE_AFTER_MS = 600;
/** On a page this long without touching it (a short chapter read through), it still counts as read. */
export const STAYED_MS = 10_000;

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
 * the address asks for (from Continue or a bookmark). `address`: the page's
 * address now (Reader mode moves it along with the chapter on screen).
 */
export function useReadingSpot(text: { current: HTMLElement | null }, place: ChapterPlace | null, start?: number, address?: () => string): void {
  const armed = useRef(false);
  /** The owner has touched or scrolled this page: only then does the saved spot move (a peek doesn't). */
  const touched = useRef(false);
  /** Scrolls the app makes itself (restoring, turning the phone) until this time: not the owner's. */
  const ownScrollUntil = useRef(0);
  /** When the chapter was ready to read. */
  const armedAt = useRef(0);
  // The chapter's text map, kept until the text changes (rebuilt from scratch it costs a walk over the whole chapter).
  const cache = useRef<{ el: HTMLElement; map: ReturnType<typeof textMap> } | null>(null);
  const mapOf = (el: HTMLElement) => {
    if (cache.current?.el !== el) cache.current = { el, map: textMap(el) };
    return cache.current.map;
  };
  /** The spot last saved, to go back to after the phone is turned. */
  const last = useRef<{ offset: number; el: HTMLElement } | null>(null);
  /** `last` was put back by the app after a rewrap and the owner hasn't touched the page since: keep it exactly,
   *  so several quick changes (+ + +, then a font) don't creep a few words each time. */
  const keep = useRef(false);
  const where = useRef(place);
  where.current = place;

  const save = () => {
    const p = where.current;
    const el = text.current;
    const m = main();
    const stayed = armedAt.current > 0 && Date.now() - armedAt.current >= STAYED_MS;
    if (!armed.current || !(touched.current || stayed) || !p || !el?.isConnected || !m) return;
    const map = mapOf(el);
    const top = m.getBoundingClientRect().top;
    const atEnd = m.scrollTop + m.clientHeight >= m.scrollHeight - 4 || el.getBoundingClientRect().bottom <= m.getBoundingClientRect().bottom;
    const offset = el.getBoundingClientRect().top >= top ? 0 : skipSpace(map, offsetAtY(map, top + TOP_GAP + 1));
    const s = snippetAt(map, offset);
    if (!keep.current) last.current = { offset, el };
    saveSpot({ ...p, offset, ...s, pct: atEnd ? 100 : map.text.length ? (offset / map.text.length) * 100 : 0 });
    if (atEnd) markDone(p.thread, p.post);
  };

  // Open at the right spot, once the chapter is shown.
  const ready = !!place;
  useEffect(() => {
    if (!ready) {
      // Text gone (e.g. reloading after logging in or out): nothing to measure until it's back.
      armed.current = false;
      cache.current = null;
      return;
    }
    if (armed.current) return;
    const arm = (settling = 200) => {
      armed.current = true;
      if (!armedAt.current) armedAt.current = Date.now();
      ownScrollUntil.current = Date.now() + settling;
      // Note the line at the top once the page has settled (for turning the phone).
      setTimeout(() => {
        const el = text.current;
        const m = main();
        if (!el?.isConnected || !m) return;
        const top = m.getBoundingClientRect().top;
        last.current = { offset: el.getBoundingClientRect().top >= top ? 0 : offsetAtY(mapOf(el), top + TOP_GAP + 1), el };
      }, settling);
    };
    const left = leftAt.get(location.hash);
    if (hasSavedScroll(location.hash) && left && left.version !== textVersion()) {
      // Back to this page, but the text wraps differently now: the same line, not the same pixels.
      scrollToOffset(() => text.current, () => left.offset, () => arm());
      return;
    }
    if (hasSavedScroll(location.hash)) {
      restoreScroll(); // Back to this page: exactly where it was (keeps adjusting for up to ~0.5 s).
      arm(700);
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
    scrollToOffset(() => text.current, (el) => relocate(textMap(el), t.offset, t.para, t.snippet), () => arm());
  }, [ready]);

  // Save a moment after scrolling stops, when leaving, and when the app goes to the background.
  useEffect(() => {
    const m = main();
    if (!m) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let measured = 0;
    let width = m.clientWidth;
    const onScroll = () => {
      clearTimeout(timer);
      timer = setTimeout(save, SAVE_AFTER_MS);
      // Note the line at the top now and then (cheap), in case the phone is turned before the save.
      const el = text.current;
      // Not while the app itself is scrolling, nor mid-turn (the text is rewrapping: the resize handler deals with it).
      if (!armed.current || keep.current || !el || Date.now() < ownScrollUntil.current || m.clientWidth !== width || Date.now() - measured < 250) return;
      measured = Date.now();
      const top = m.getBoundingClientRect().top;
      last.current = { offset: el.getBoundingClientRect().top >= top ? 0 : offsetAtY(mapOf(el), top + TOP_GAP + 1), el };
    };
    const onTouch = () => {
      touched.current = true;
      keep.current = false;
    };
    const now = () => {
      clearTimeout(timer);
      save();
    };
    const onHidden = () => document.visibilityState === 'hidden' && now();
    // The text rewrapped (phone turned, or text size / font / spacing changed): put the same line back at the top.
    const reanchor = () => {
      const l = last.current;
      // Also while the app is still putting the line back after a previous change (quick taps on + or −),
      // but not before the chapter has first been opened at its spot, nor while it is away (reloading).
      // (At the very top of the page there's nothing to put back.)
      if (!l || (l.offset === 0 && (!address || m.scrollTop < 200)) || !armedAt.current || !where.current || !l.el.isConnected) return;
      clearTimeout(timer);
      armed.current = false;
      keep.current = true;
      scrollToOffset(() => l.el, () => l.offset, () => {
        armed.current = true;
        ownScrollUntil.current = Date.now() + 200;
      });
    };
    const onResize = () => {
      if (m.clientWidth === width) return; // e.g. the keyboard opening: nothing rewraps
      width = m.clientWidth;
      reanchor();
    };
    // Before a text setting changes, note the exact line at the top (unless the app is mid-scroll itself).
    const beforeText = () => {
      const el = text.current;
      if (keep.current) return;
      if (!armed.current || !el?.isConnected || Date.now() < ownScrollUntil.current) return;
      const top = m.getBoundingClientRect().top;
      last.current = { offset: el.getBoundingClientRect().top >= top ? 0 : offsetAtY(mapOf(el), top + TOP_GAP + 1), el };
    };
    window.addEventListener(TEXT_WILL_CHANGE, beforeText);
    window.addEventListener(TEXT_CHANGED, reanchor);
    window.addEventListener('resize', onResize);
    m.addEventListener('scroll', onScroll, { passive: true });
    m.addEventListener('touchstart', onTouch, { passive: true });
    m.addEventListener('wheel', onTouch, { passive: true });
    window.addEventListener('keydown', onTouch);
    // Text changed (a spoiler opened, a refresh): measure it afresh next time.
    const stripe = (n: Node) => n instanceof Element && n.classList.contains('bookmark-stripe');
    const mo =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver((recs) => {
            const onlyStripes = recs.every((r) => r.type === 'childList' && [...r.addedNodes, ...r.removedNodes].every(stripe));
            if (!onlyStripes) cache.current = null;
          });
    mo?.observe(m, { childList: true, subtree: true, characterData: true });
    window.addEventListener('hashchange', now);
    document.addEventListener('visibilitychange', onHidden);
    const here = location.hash;
    return () => {
      const l = last.current;
      if (l && armed.current) leftAt.set(address?.() ?? here, { offset: l.offset, version: textVersion() });
      clearTimeout(timer);
      m.removeEventListener('scroll', onScroll);
      m.removeEventListener('touchstart', onTouch);
      m.removeEventListener('wheel', onTouch);
      window.removeEventListener('keydown', onTouch);
      mo?.disconnect();
      window.removeEventListener('hashchange', now);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('resize', onResize);
      window.removeEventListener(TEXT_WILL_CHANGE, beforeText);
      window.removeEventListener(TEXT_CHANGED, reanchor);
    };
  }, []);
}
