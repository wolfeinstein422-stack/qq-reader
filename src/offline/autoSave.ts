// "Save new chapters by itself" (per story, off to begin with): when the app
// opens or is returned to, stories the background check found new chapters
// for are saved again, one after another. The "N new" count isn't used: opening
// the chapter list resets it, maybe before saving could start (no Wi-Fi).
import type { CheckResults } from '../checks/native';
import { checkSettings } from '../checks/store';
import { libraryEntries } from '../library/store';
import { QQError } from '../qq/fetcher';
import { getNewChapters } from './save';
import { savedStory } from './store';

const KEY = 'qq.autoSaved';

/** Time of the newest chapter already dealt with, per story: each find is saved once. */
function done(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  } catch {
    return {};
  }
}

const onMobileData = () => (navigator as { connection?: { type?: string } }).connection?.type === 'cellular';

let busy = false;
export async function autoSaveNew(r: CheckResults): Promise<void> {
  if (busy || (checkSettings().wifiOnly && onMobileData())) return;
  busy = true;
  try {
    for (const e of libraryEntries()) {
      const news = r.stories?.[e.key];
      if (!e.autoSave || e.out || !news?.newest || (done()[e.key] ?? 0) >= news.newest) continue;
      const s = savedStory(e.id);
      if (!s?.whole || s.status !== 'done') continue;
      try {
        await getNewChapters(s.key);
      } catch (err) {
        const kind = err instanceof QQError ? err.kind : '';
        if (kind === 'offline' || kind === 'server') return; // nothing will work now: tried again next time
        if (kind !== 'notfound') continue; // this story only (e.g. logged out): tried again next time
      }
      localStorage.setItem(KEY, JSON.stringify({ ...done(), [e.key]: news.newest }));
    }
  } catch {
    /* storage full: tried again next time */
  } finally {
    busy = false;
  }
}
