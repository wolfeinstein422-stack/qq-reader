import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';

interface BackActions {
  back: () => void;
  minimize: () => void;
}

/** Phone Back button: go back a page, or on the first page tuck the app away. */
export function handleBack(canGoBack: boolean, actions: BackActions): void {
  if (canGoBack) actions.back();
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
