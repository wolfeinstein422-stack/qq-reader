// The part of offline saving that runs on the phone itself (Android code in
// android/app/src/main/java/app/qqreader/reader/offline/). It downloads a list
// of pages or pictures one at a time, about one a second, into the app's own
// private folder, and keeps going when the app is closed, showing a
// notification with a progress bar. Everything else (what to save, reading
// saved pages) is in this folder's other files.
//
// In tests and the in-browser preview there's no phone, so `memorySaver`
// does the same job in memory, using the app's normal way of fetching pages.
import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { fetchRaw } from '../qq/fetcher';

export interface Item {
  url: string;
  /** Where to keep it, inside the app's saved-stories folder, e.g. "41752/p/1a2b.html". */
  file: string;
  /** Fetch again even if the file is already there. */
  overwrite?: boolean;
}

export interface Job {
  id: string;
  /** Shown in the notification, e.g. the story's title. */
  title: string;
  kind: 'pages' | 'pictures';
  items: Item[];
}

export type JobState = 'running' | 'paused' | 'cancelled' | 'done' | 'stopped';

export interface Progress {
  jobId: string;
  done: number;
  total: number;
  /** Bytes written so far by this job. */
  bytes: number;
}

export interface Finished extends Progress {
  /** done: everything tried; paused / cancelled: by the owner; stopped: no connection for a while. */
  state: Exclude<JobState, 'running'>;
  /** Files written (some items may have been there already). */
  written: string[];
  /** Items that couldn't be saved (QQ said no, or not a picture). */
  failed: string[];
}

export interface Saver {
  /** Starts a job (or joins it if it's already running, un-pausing it if it was about to stop). */
  start(job: Job): Promise<void>;
  pause(jobId: string): Promise<void>;
  cancel(jobId: string): Promise<void>;
  /** Jobs the phone is still working on (after the app was reopened). */
  running(): Promise<Progress[]>;
  /** How jobs ended while the app wasn't listening (job id → paused, cancelled, stopped, done). */
  ended(): Promise<Record<string, string>>;
  onProgress(cb: (p: Progress) => void): void;
  onFinished(cb: (f: Finished) => void): void;
  writeText(file: string, text: string): Promise<number>;
  /** The file's text, or null if it isn't there. */
  readText(file: string): Promise<string | null>;
  /** Deletes a file or a whole folder. */
  remove(path: string): Promise<void>;
  /** Bytes used by a file or folder. */
  size(path: string): Promise<number>;
  /** Address the app can show a saved picture from. */
  fileUrl(file: string): string;
  /** Asks Android (13 and newer) once whether the app may show notifications. */
  askNotifications(): Promise<void>;
  /** Waits until the last request to QQ was at least a second ago, then counts a new one (shared with the saver). */
  gate(): Promise<void>;
}

// ---------- On the phone ----------

interface Plugin {
  start(o: Job & { practice?: boolean }): Promise<void>;
  pause(o: { jobId: string }): Promise<void>;
  cancel(o: { jobId: string }): Promise<void>;
  running(): Promise<{ jobs: Progress[]; ended?: Record<string, string> }>;
  writeText(o: { file: string; text: string }): Promise<{ bytes: number }>;
  readText(o: { file: string }): Promise<{ text: string | null }>;
  remove(o: { path: string }): Promise<void>;
  size(o: { path: string }): Promise<{ bytes: number }>;
  info(): Promise<{ base: string }>;
  gate(): Promise<void>;
  requestPermissions(): Promise<unknown>;
  addListener(name: 'progress', cb: (p: Progress) => void): Promise<PluginListenerHandle>;
  addListener(name: 'finished', cb: (f: Finished) => void): Promise<PluginListenerHandle>;
}

function phoneSaver(): Saver {
  const p = registerPlugin<Plugin>('OfflineSaver');
  let base = '';
  const ready = p.info().then((i) => void (base = i.base)).catch(() => undefined);
  return {
    // Practice build (crash check only): the phone makes up the pages instead of asking QQ.
    start: (job) => p.start(import.meta.env.VITE_PRACTICE === '1' ? { ...job, practice: true } : job),
    pause: (jobId) => p.pause({ jobId }),
    cancel: (jobId) => p.cancel({ jobId }),
    running: async () => (await p.running()).jobs,
    ended: async () => (await p.running()).ended ?? {},
    onProgress: (cb) => void p.addListener('progress', cb),
    onFinished: (cb) => void p.addListener('finished', cb),
    writeText: async (file, text) => (await p.writeText({ file, text })).bytes,
    readText: async (file) => (await p.readText({ file })).text ?? null,
    remove: (path) => p.remove({ path }),
    size: async (path) => (await p.size({ path })).bytes,
    fileUrl: (file) => (base ? Capacitor.convertFileSrc(`file://${base}/${file}`) : ''),
    askNotifications: async () => void (await p.requestPermissions().catch(() => undefined)),
    gate: async () => {
      await ready;
      await p.gate();
    },
  };
}

// ---------- In tests and the browser preview ----------

export type Fetch = (url: string) => Promise<{ status: number; body: string; type?: string }>;

export interface MemorySaver extends Saver {
  files: Map<string, string>;
  /** For tests: how pages are fetched, and whether jobs wait to be stepped by hand. */
  setFetch(f: Fetch): void;
  /** Requests made, in order. */
  calls: string[];
}

export function memorySaver(fetchPage: Fetch, gapMs = 0): MemorySaver {
  const files = new Map<string, string>();
  const calls: string[] = [];
  const progress = new Set<(p: Progress) => void>();
  const finished = new Set<(f: Finished) => void>();
  const jobs = new Map<string, { state: JobState; p: Progress }>();
  let fetcher = fetchPage;

  const run = async (job: Job) => {
    const me = { state: 'running' as JobState, p: { jobId: job.id, done: 0, total: job.items.length, bytes: 0 } };
    jobs.set(job.id, me);
    const written: string[] = [];
    const failed: string[] = [];
    for (const it of job.items) {
      if (me.state !== 'running') break;
      if (it.overwrite || !files.has(it.file)) {
        if (gapMs) await new Promise((r) => setTimeout(r, gapMs));
        calls.push(it.url);
        try {
          const r = await fetcher(it.url);
          const okType = job.kind === 'pages' || (r.type ?? 'image/').startsWith('image/');
          if (r.status >= 200 && r.status < 300 && okType) {
            files.set(it.file, r.body);
            me.p.bytes += r.body.length;
            written.push(it.file);
          } else failed.push(it.url);
        } catch {
          // No connection: stop, to be picked up again later.
          me.state = 'stopped';
          break;
        }
      }
      me.p.done++;
      for (const cb of progress) cb({ ...me.p });
      await Promise.resolve();
    }
    const state: Finished['state'] = me.state === 'running' ? 'done' : (me.state as Finished['state']);
    jobs.delete(job.id);
    for (const cb of finished) cb({ ...me.p, state, written, failed });
  };

  return {
    files,
    calls,
    setFetch: (f) => void (fetcher = f),
    start: async (job) => {
      const j = jobs.get(job.id);
      if (j) {
        if (j.state === 'paused') j.state = 'running';
        return;
      }
      void run(job);
    },
    pause: async (id) => void (jobs.get(id) && (jobs.get(id)!.state = 'paused')),
    cancel: async (id) => void (jobs.get(id) && (jobs.get(id)!.state = 'cancelled')),
    running: async () => [...jobs.values()].filter((j) => j.state === 'running').map((j) => ({ ...j.p })),
    ended: async () => ({}),
    onProgress: (cb) => void progress.add(cb),
    onFinished: (cb) => void finished.add(cb),
    writeText: async (file, text) => {
      files.set(file, text);
      return text.length;
    },
    readText: async (file) => files.get(file) ?? null,
    remove: async (path) => {
      for (const k of [...files.keys()]) if (k === path || k.startsWith(path + '/')) files.delete(k);
    },
    size: async (path) => [...files].filter(([k]) => k === path || k.startsWith(path + '/')).reduce((n, [, v]) => n + v.length, 0),
    fileUrl: (file) => (files.has(file) ? `data:,saved/${encodeURIComponent(file)}` : ''),
    askNotifications: async () => undefined,
    gate: async () => undefined,
  };
}

let saver: Saver | null = null;


/** The phone's saver, or the in-memory one in the browser preview. */
export function getSaver(): Saver {
  if (!saver) saver = Capacitor.isNativePlatform() ? phoneSaver() : memorySaver(browserFetch);
  return saver;
}

/** For tests: use this saver instead. */
export function setSaver(s: Saver | null): void {
  saver = s;
}

/** Browser preview: pages through the app's normal (polite) fetching; pictures can't be saved there. */
export const browserFetch: Fetch = async (url) => {
  const r = await fetchRaw(url);
  return { status: r.status, body: r.body, type: /\.(jpe?g|png|gif|webp|avif)(\?|$)/i.test(url) ? 'image/' : 'text/html' };
};
