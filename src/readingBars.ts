// While reading a chapter or thread, the bottom menu is hidden (unless the
// "Always show bottom menu" setting is on) and the page header scrolls away
// with the text. One tap on the text brings both back (the header stays at the
// top of the screen); another tap, scrolling on, or leaving the page hides them.
import { useEffect, useState } from 'preact/hooks';
import type { Route } from './routes';

/** Pages where reading happens. */
export const isReading = (r: Route): boolean => r.kind === 'read' || r.kind === 'thread' || r.kind === 'post';

/** Scrolling this far after the bars came back hides them again. */
export const HIDE_AFTER_PX = 120;

let shown = false;
const listeners = new Set<(on: boolean) => void>();

export function barsShown(): boolean {
  return shown;
}

export function setBars(on: boolean): void {
  if (on === shown) return;
  shown = on;
  for (const l of listeners) l(on);
}

export function useBars(): boolean {
  const [on, setOn] = useState(shown);
  useEffect(() => {
    listeners.add(setOn);
    setOn(shown);
    return () => void listeners.delete(setOn);
  }, []);
  return on;
}

/** Things a tap is meant for (links, buttons, spoilers, pictures, menus): those taps don't show or hide the bars. */
const NOT_FOR_BARS =
  'a, button, summary, input, textarea, select, label, [role="button"], [role="switch"], [role="radio"], .ispoiler:not(.shown), img, video, .topbar, .chapter-nav, .pager, .sheet-layer, .sidebar-layer, .bottom-nav, .findbar';

/** True if this tap on the page should show or hide the bars. */
export function isTextTap(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest(NOT_FOR_BARS)) return false;
  if (!target.closest('.screen')) return false; // anywhere on the page area, margins included
  const sel = typeof getSelection === 'function' ? getSelection() : null;
  return !(sel && !sel.isCollapsed); // finishing a text selection isn't a tap
}

/** Listens on the scrolling page area while a reading page is open. */
export function useTapForBars(main: () => HTMLElement | null, reading: boolean, hash: string): void {
  useEffect(() => {
    setBars(false);
    const m = main();
    if (!reading || !m) return;
    let from = 0;
    /** The owner has touched the page (or used the mouse wheel) since the bars came back. Scrolls the app
     *  makes itself (keeping the line when the phone turns, a picture loading) don't hide them. */
    let finger = false;
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || !isTextTap(e.target)) return;
      finger = false; // the tap itself isn't scrolling on
      setBars(!shown);
    };
    const onTouch = () => {
      finger = true;
      from = m.scrollTop;
    };
    const onScroll = () => {
      if (shown && finger && Math.abs(m.scrollTop - from) > HIDE_AFTER_PX) setBars(false);
    };
    m.addEventListener('click', onClick);
    m.addEventListener('touchstart', onTouch, { passive: true });
    m.addEventListener('wheel', onTouch, { passive: true });
    m.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      m.removeEventListener('click', onClick);
      m.removeEventListener('touchstart', onTouch);
      m.removeEventListener('wheel', onTouch);
      m.removeEventListener('scroll', onScroll);
      setBars(false);
    };
  }, [reading, hash]);
}
