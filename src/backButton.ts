import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

interface BackActions {
  back: () => void;
  minimize: () => void;
}

// Things open on top of the page (side bar, "Are you sure?" box) that the
// Back button should close first, newest first.
const closers: (() => void)[] = [];

/** While something is open on top of the page, Back closes it. Returns a function to stop. */
export function closeOnBack(close: () => void): () => void {
  closers.push(close);
  return () => {
    const i = closers.lastIndexOf(close);
    if (i >= 0) closers.splice(i, 1);
  };
}

/** Phone Back button: close what's open on top, else go back a page, or on the first page tuck the app away. */
export function handleBack(canGoBack: boolean, actions: BackActions): void {
  const close = closers.pop();
  if (close) close();
  else if (canGoBack) actions.back();
  else actions.minimize();
}

interface Platform {
  isNative: boolean;
  addListener: (name: 'backButton', cb: (e: { canGoBack: boolean }) => void) => Promise<unknown>;
  minimize: () => Promise<void>;
}

const phone: Platform = {
  isNative: Capacitor.isNativePlatform(),
  addListener: (name, cb) => App.addListener(name, cb),
  minimize: () => App.minimizeApp(),
};

export async function setupBackButton(p: Platform = phone): Promise<void> {
  if (!p.isNative) return;
  await p.addListener('backButton', ({ canGoBack }) =>
    handleBack(canGoBack, {
      back: () => history.back(),
      minimize: () => void p.minimize().catch(() => undefined),
    }),
  );
}
