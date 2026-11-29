// Pull down at the top of a page to load it again. The little arrow is moved
// directly (no re-drawing of the page), so long pages stay smooth.
import { useEffect, useRef } from 'preact/hooks';
import { main } from './navigate';

const PULL = 70;

export function usePullToRefresh(onRefresh: () => Promise<void> | void): void {
  const cb = useRef(onRefresh);
  cb.current = onRefresh;

  useEffect(() => {
    const el = main();
    const ind = document.getElementById('ptr');
    if (!el) return;
    let startY: number | null = null;
    let dist = 0;
    const show = (d: number) => {
      if (!ind) return;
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
    const up = () => {
      if (startY !== null && dist >= PULL) void cb.current();
      startY = null;
      dist = 0;
      show(0);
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
      show(0);
    };
  }, []);
}
