import { useEffect, useRef } from 'preact/hooks';

// Moving between pages, and putting the scroll back where it was when the
// owner comes back to a page with the Back button.

export function main(): HTMLElement | null {
  return document.getElementById('main');
}

interface Spot {
  y: number;
  /** The post at the top of the screen and how far into it (long pages). */
  anchor?: { id: string; offset: number };
}
const spots = new Map<string, Spot>();

/** Remember where the page we are leaving was scrolled to. */
export function saveScroll(hash: string): void {
  const m = main();
  if (!m) return;
  const spot: Spot = { y: m.scrollTop };
  const top = m.getBoundingClientRect().top;
  for (const el of m.querySelectorAll<HTMLElement>('[id^="post-"]')) {
    const r = el.getBoundingClientRect();
    if (r.bottom > top) {
      spot.anchor = { id: el.id, offset: r.top - top };
      break;
    }
  }
  spots.set(hash || '#/forums', spot);
  if (spots.size > 50) spots.delete(spots.keys().next().value!);
}

/** True if coming back to this page with Back (its scroll was saved when leaving). */
export function hasSavedScroll(hash = location.hash): boolean {
  return spots.has(hash || '#/forums');
}

/** Put the scroll back for this page, once its content is shown. */
export function restoreScroll(hash = location.hash): void {
  const spot = spots.get(hash || '#/forums');
  const m = main();
  if (!m || !spot) return;
  const el = spot.anchor && document.getElementById(spot.anchor.id);
  if (!el) {
    if (spot.y) m.scrollTop = spot.y;
    return;
  }
  // Posts not yet drawn have a guessed height, so keep aiming each frame until
  // the post stays put (at most ~0.5 s; stops as soon as the owner touches).
  let frames = 0;
  let still = 0;
  let stop = false;
  const touched = () => (stop = true);
  m.addEventListener('touchstart', touched, { once: true, passive: true });
  const aim = () => {
    if (stop || !el.isConnected) return;
    const off = el.getBoundingClientRect().top - m.getBoundingClientRect().top - spot.anchor!.offset;
    if (Math.abs(off) < 1) still++;
    else {
      still = 0;
      m.scrollTop += off;
    }
    if (still < 3 && ++frames < 30) requestAnimationFrame(aim);
    else m.removeEventListener('touchstart', touched);
  };
  aim();
}

/** Runs `fn` the first time a page's content is shown (not after a refresh). */
export function useFirstShow(ready: unknown, fn: () => void): void {
  const done = useRef(false);
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    fn();
  }, [ready]);
}

/** Open a page from a tap inside the app (starts at the top). */
export function go(hash: string): void {
  spots.delete(hash);
  if (location.hash === hash) main()?.scrollTo({ top: 0 });
  else location.hash = hash;
}
