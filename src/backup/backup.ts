// Backup file: what the owner did in the app (Library, shelves and notes,
// reading spots, bookmarks, history, settings…), as one file they keep
// themselves. Never in it: the QQ login, and saved chapters.
import { nameSavedInLibrary } from '../offline/save';
import { APP_VERSION } from '../version';

/** What's saved. The QQ login lives elsewhere (the phone's cookie store) and can't get in. */
export const BACKUP_KEYS = [
  'qq.library', 'qq.reading', 'qq.bookmarks', 'qq.seen', 'qq.history', 'qq.favouriteForums', 'qq-forum-filters',
  'qq.settings', 'qq.checks', 'qq.savePictures', 'qq.hidden', 'qq.follow', 'qq.log',
] as const;
const MARK = 'qq-reader-backup';
const FORMAT = 1;
const LAST = 'qq.lastBackup';

export interface Backup {
  /** When it was made. */
  at: number;
  version: string;
  data: Partial<Record<(typeof BACKUP_KEYS)[number], string>>;
}

export function makeBackup(now = Date.now()): string {
  nameSavedInLibrary();
  const data: Backup['data'] = {};
  for (const k of BACKUP_KEYS) {
    const v = localStorage.getItem(k);
    if (v !== null) data[k] = v;
  }
  return JSON.stringify({ app: MARK, format: FORMAT, at: now, version: APP_VERSION, data });
}

export const backupName = (now = new Date()) => `QQ Reader backup ${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.json`;

export class BackupError extends Error {}

/** Checks a file before anything is touched. Throws BackupError with plain words if it can't be used. */
export function readBackup(text: string): Backup {
  let v: unknown;
  try {
    v = JSON.parse(text.replace(/^\ufeff/, ''));
  } catch {
    throw new BackupError("This isn't a QQ Reader backup, or it's damaged. Nothing was changed.");
  }
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  if (o.app !== MARK || !o.data || typeof o.data !== 'object') throw new BackupError("This isn't a QQ Reader backup. Nothing was changed.");
  if (typeof o.format !== 'number' || o.format > FORMAT) throw new BackupError('This backup is from a newer version of the app. Update the app first. Nothing was changed.');
  const data: Backup['data'] = {};
  for (const k of BACKUP_KEYS) {
    const x = (o.data as Record<string, unknown>)[k];
    if (x === undefined) continue;
    try {
      if (typeof x !== 'string') throw new Error();
      JSON.parse(x);
    } catch {
      throw new BackupError('This backup is damaged. Nothing was changed.');
    }
    data[k] = x;
  }
  if (!Object.keys(data).length) throw new BackupError('This backup is empty. Nothing was changed.');
  return { at: typeof o.at === 'number' && Number.isFinite(o.at) ? o.at : 0, version: typeof o.version === 'string' ? o.version.slice(0, 20) : '', data };
}

/** What's inside, in words: "12 stories, 30 bookmarks, 45 in history". */
export function describe(b: Backup): string {
  const count = (k: keyof Backup['data']) => {
    const v = JSON.parse(b.data[k] ?? 'null') as unknown;
    return Array.isArray(v) ? v.filter((x) => !(x as { out?: boolean } | null)?.out).length : v && typeof v === 'object' ? Object.keys(v).length : 0;
  };
  const n = (c: number, one: string, more: string) => `${c} ${c === 1 ? one : more}`;
  return [n(count('qq.library'), 'Library story', 'Library stories'), n(count('qq.reading'), 'reading spot', 'reading spots'), n(count('qq.bookmarks'), 'bookmark', 'bookmarks'), `${count('qq.history')} in history`].join(', ');
}

/** Replaces what the app has. All or nothing: if the phone's storage refuses, the old data is put back. */
export function restoreBackup(b: Backup): void {
  const before = BACKUP_KEYS.map((k) => [k, localStorage.getItem(k)] as const);
  const put = (k: string, v: string | null | undefined) => (v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v));
  try {
    for (const k of BACKUP_KEYS) localStorage.removeItem(k); // room for the new data
    for (const k of BACKUP_KEYS) put(k, b.data[k]);
  } catch {
    for (const k of BACKUP_KEYS) localStorage.removeItem(k);
    for (const [k, v] of before) put(k, v);
    throw new BackupError("There wasn't enough room to restore it. Nothing was changed.");
  }
}

export function lastBackup(): number {
  return Number(localStorage.getItem(LAST)) || 0;
}

export function noteBackup(now = Date.now()): void {
  try {
    localStorage.setItem(LAST, String(now));
  } catch {
    /* only the "Last backup" line is lost */
  }
}
