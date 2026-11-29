// Pull down at the top of a page to load it again. The little arrow is moved
// directly (no re-drawing of the page), so long pages stay smooth. While the
// page reloads the arrow turns into a spinner; then "Updated" shows briefly.
import { useEffect, useRef } from 'preact/hooks';
import { main } from './navigate';
import { showNote } from './auth';

const PULL = 70;

/** `onRefresh` returns true (or nothing) when the reload worked, false if not. */
export function usePullToRefresh(onRefresh: () => Promise<boolean | void> | boolean | void): void {
  const cb = useRef(onRefresh);
  cb.current = onRefresh;

  useEffect(() => {
    const el = main();
    const ind = document.getElementById('ptr');
    if (!el) return;
    let startY: number | null = null;
    let dist = 0;
    let busy = false;
    let alive = true;
    const show = (d: number) => {
      if (!ind || busy) return;
      ind.style.opacity = d > 0 ? String(Math.min(1, d / PULL)) : '0';
      ind.style.transform = `translate(-50%, ${Math.min(PULL, d) - 40}px) rotate(${Math.min(1, d / PULL) * 180}deg)`;
      ind.classList.toggle('ready', d >= PULL);
    };
    const down = (e: TouchEvent) => {
      startY = el.scrollTop <= 0 && e.touches.length === 1 ? e.touches[0]!.clientY : null;
      dist = 0;
    };
    const move = (e: TouchEvent) => {
      if (startY === null) return;
      if (el.scrollTop > 0) {
        startY = null;
        dist = 0;
        show(0);
        return;
      }
      dist = Math.max(0, e.touches[0]!.clientY - startY) * 0.6;
      show(dist);
    };
    const spin = (on: boolean) => {
      if (!ind) return;
      ind.classList.toggle('loading', on);
      ind.style.opacity = on ? '1' : '0';
      ind.style.transform = on ? `translate(-50%, ${PULL - 40}px)` : 'translate(-50%, -40px)';
    };
    const refresh = async () => {
      busy = true;
      spin(true);
      let ok = false;
      try {
        ok = (await cb.current()) !== false;
      } catch {
        ok = false;
      }
      busy = false;
      if (!alive) return;
      spin(false);
      if (ok) showNote('Updated', 1200);
    };
    const up = () => {
      const go = startY !== null && dist >= PULL && !busy;
      startY = null;
      dist = 0;
      show(0);
      if (go) void refresh();
    };
    el.addEventListener('touchstart', down, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', up);
    el.addEventListener('touchcancel', up);
    return () => {
      el.removeEventListener('touchstart', down);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', up);
      el.removeEventListener('touchcancel', up);
      alive = false;
      busy = false;
      spin(false);
    };
  }, []);
}
