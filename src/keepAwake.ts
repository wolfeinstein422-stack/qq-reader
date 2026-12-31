// Keeps the phone's screen on while a chapter or thread is open. After ten
// minutes without a touch the phone's own timeout takes over again, so a phone
// put down (or its owner asleep) doesn't drain the battery.
import { useEffect } from 'preact/hooks';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { useSetting } from './settings';

export const AWAKE_MS = 10 * 60_000;

type KeepOn = (on: boolean) => void;
let keepOn: KeepOn | null = null;

function phone(): KeepOn {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  const p = registerPlugin<{ keepOn(o: { on: boolean }): Promise<void> }>('Screen');
  return (on) => void p.keepOn({ on }).catch(() => undefined);
}

/** For tests: watch what the phone would be told. */
export function setKeepOnForTest(fn: KeepOn | null): void {
  keepOn = fn;
}

export function useKeepAwake(reading: boolean): void {
  const wanted = useSetting('keepAwake') && reading;
  useEffect(() => {
    if (!wanted) return;
    const tell = (keepOn ??= phone());
    let on = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const set = (next: boolean) => {
      if (next !== on) tell((on = next));
    };
    const touched = () => {
      clearTimeout(timer);
      set(true);
      timer = setTimeout(() => set(false), AWAKE_MS);
    };
    const shown = () => document.visibilityState === 'visible' && touched();
    touched();
    const events = ['touchstart', 'wheel', 'keydown'] as const;
    for (const e of events) window.addEventListener(e, touched, { passive: true, capture: true });
    document.addEventListener('visibilitychange', shown);
    return () => {
      clearTimeout(timer);
      for (const e of events) window.removeEventListener(e, touched, { capture: true });
      document.removeEventListener('visibilitychange', shown);
      set(false);
    };
  }, [wanted]);
}
