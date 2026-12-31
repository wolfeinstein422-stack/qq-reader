// Volume buttons turn the page while a chapter or thread is open (Settings,
// off to begin with). Anywhere else they change the volume as usual.
import { useEffect } from 'preact/hooks';
import { main } from './navigate';
import { phone } from './phone';
import { useSetting } from './settings';

/** Part of the screen each press moves: a little stays, so no line is missed. */
export const PAGE_PART = 0.88;

export function turnPage(down: boolean): void {
  const m = main();
  // Something open on top of the page (a menu, a question): leave the page alone.
  if (!m || document.querySelector('.sheet-layer, .sidebar-layer.open')) return;
  // Counts as the owner reading: the spot is saved and the screen stays on.
  window.dispatchEvent(new KeyboardEvent('keydown', { key: down ? 'PageDown' : 'PageUp' }));
  m.scrollBy({ top: (down ? 1 : -1) * m.clientHeight * PAGE_PART, behavior: 'smooth' });
}

export function useVolumeButtons(reading: boolean): void {
  const on = useSetting('volumeKeys') && reading;
  useEffect(() => {
    if (!on) return;
    const p = phone();
    const off = p.onVolume(turnPage);
    void p.volumeKeys(true).catch(() => undefined);
    return () => {
      off();
      void p.volumeKeys(false).catch(() => undefined);
    };
  }, [on]);
}
