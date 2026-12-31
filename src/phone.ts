// Small links to the phone itself (ScreenPlugin, FilesPlugin and LockPlugin in
// android/…): volume buttons, the home screen button, QQ links, files and the
// app lock. In tests and the browser preview a stand-in does nothing.
import { Capacitor, registerPlugin } from '@capacitor/core';

export interface Phone {
  native: boolean;
  /** Send volume button presses to the app (true) or to the phone's volume (false). */
  volumeKeys(on: boolean): Promise<void>;
  onVolume(fn: (down: boolean) => void): () => void;
  /** Asks Android to put the "Continue reading" button on the home screen. False if it can't. */
  addHomeButton(): Promise<boolean>;
  /** Opens Android's page where the owner allows QQ links to open here. */
  openLinkSettings(): Promise<void>;
  /** The owner picks where the file goes. False if they backed out. */
  saveFile(o: { name: string; mime: string; base64: string }): Promise<boolean>;
  /** The owner picks a file; its text, or null if they backed out. */
  openFile(): Promise<string | null>;
  lockOn(): Promise<boolean>;
  /** Turns the app lock on or off, after the phone's own unlock. True if it was changed. */
  setLock(on: boolean): Promise<boolean>;
}

const none: Phone = {
  native: false,
  volumeKeys: async () => undefined,
  onVolume: () => () => undefined,
  addHomeButton: async () => false,
  openLinkSettings: async () => undefined,
  saveFile: async () => false,
  openFile: async () => null,
  lockOn: async () => false,
  setLock: async () => false,
};

interface ScreenApi {
  volumeKeys(o: { on: boolean }): Promise<void>;
  addHomeButton(): Promise<{ ok: boolean }>;
  openLinkSettings(): Promise<void>;
  addListener(name: 'volume', fn: (e: { down: boolean }) => void): Promise<{ remove(): Promise<void> }>;
}
interface FilesApi {
  save(o: { name: string; mime: string; base64: string }): Promise<{ saved: boolean }>;
  open(): Promise<{ text?: string }>;
}
interface LockApi {
  state(): Promise<{ on: boolean }>;
  set(o: { on: boolean }): Promise<{ changed: boolean }>;
}

function real(): Phone {
  const s = registerPlugin<ScreenApi>('Screen');
  const f = registerPlugin<FilesApi>('Files');
  const l = registerPlugin<LockApi>('Lock');
  return {
    native: true,
    volumeKeys: (on) => s.volumeKeys({ on }),
    onVolume: (fn) => {
      const h = s.addListener('volume', (e) => fn(e.down));
      return () => void h.then((x) => x.remove()).catch(() => undefined);
    },
    addHomeButton: async () => (await s.addHomeButton()).ok,
    openLinkSettings: () => s.openLinkSettings(),
    saveFile: async (o) => (await f.save(o)).saved,
    openFile: async () => (await f.open()).text ?? null,
    lockOn: async () => (await l.state()).on,
    setLock: async (on) => (await l.set({ on })).changed,
  };
}

let p: Phone | null = null;
export function phone(): Phone {
  return (p ??= Capacitor.isNativePlatform() ? real() : none);
}

export function setPhoneForTest(x: Partial<Phone> | null): void {
  p = x ? { ...none, ...x } : null;
}

/** Text or bytes as base64, in pieces so big files don't overflow. */
export function toBase64(data: string | Uint8Array): string {
  const b = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
