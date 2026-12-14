// Runs `fn` each time the owner comes back to the app (phone only).
import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

export function onAppResume(fn: () => void): () => void {
  if (!Capacitor.isNativePlatform()) return () => undefined;
  const h = App.addListener('resume', fn);
  return () => void h.then((x) => x.remove()).catch(() => undefined);
}
