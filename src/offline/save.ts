// Saving stories for offline reading (step 2.5): what to fetch, and tidying
// up after the phone has fetched it.
//
// Save whole story:
//  1. In the app: the chapter list pages for every chapter group (a few requests).
//  2. On the phone, in the background: QQ's reader pages for the main chapters
//     (10 chapters each, so 200 chapters ≈ 20 requests) and the post page for
//     each side chapter. One request a second; a notification shows progress.
//  3. In the app: each saved page is checked (QQ may send "log in" instead);
//     chapters still missing get one more try, each from its own post page.
//  4. Pictures, if the switch was on: every picture in the saved chapters.
import { getPage, pageProblem, QQError } from '../qq/fetcher';
import { chapterListPath, MAIN_GROUP, parseChapterList, parseChapterPage, readerPageFor, readerPath, type ChapterList } from '../qq/chapters';
import { qqUrl } from '../qq/site';
import type { CNode } from '../qq/content';
import { storyKey } from '../reading/store';
import { showNote } from '../auth';
import { getSaver, type Finished, type Item, type Progress, type Saver } from './native';
import { addToLibrary, forgetStory, libraryEntries, libraryEntry, updateLibraryInfo } from '../library/store';
import { allSaved, dropAll, dropStory, pageFile, picFile, putStory, savedPage, savedPost, savedStory, touchStory, type PendingJob, type SavedChapter, type SavedStory } from './store';

const abs = (path: string) => qqUrl(path)!;

let hooked: Saver | null = null;
/** Listens to the phone's saver once. */
function saver(): Saver {
  const s = getSaver();
  if (hooked !== s) {
    hooked = s;
    s.onProgress(onProgress);
    s.onFinished((f) => void finished(f));
  }
  return s;
}

const storyOfJob = (jobId: string) => allSaved().find((s) => s.job?.id === jobId);

function onProgress(p: Progress) {
  const s = storyOfJob(p.jobId);
  if (!s || !s.job) return;
  s.job.done = p.done;
  touchStory(s);
}

/** Reads the whole chapter list of a story: every group, every list page. Saves those pages. */
async function readLists(s: SavedStory, fresh: boolean): Promise<{ chapters: SavedChapter[]; first: ChapterList }> {
  const sv = saver();
  const chapters: SavedChapter[] = [];
  const get = async (path: string) => {
    const p = await getPage(path, { fresh });
    // Without internet the copy on the phone comes back: that says nothing about new chapters.
    if (fresh && p.saved) throw new QQError("You're offline. Try again with internet.", 'offline');
    return p;
  };
  const firstPage = await get(chapterListPath(s.id, MAIN_GROUP));
  const first = parseChapterList(firstPage.doc, firstPage.url, MAIN_GROUP);
  const groups = first.groups.length ? first.groups.map((g) => g.id) : [MAIN_GROUP];
  const keep = async (path: string, html: string) => {
    const url = abs(path);
    const file = pageFile(s.key, url);
    await sv.writeText(file, html);
    s.pages[url] = file;
    if (!s.lists.includes(url)) s.lists.push(url);
  };
  for (const g of groups) {
    let path = chapterListPath(s.id, g);
    let page = g === MAIN_GROUP ? firstPage : await get(path);
    let list = g === MAIN_GROUP ? first : parseChapterList(page.doc, page.url, g);
    for (let n = 1; ; n++) {
      await keep(path, page.html);
      for (const c of list.chapters) chapters.push({ post: c.post, title: c.title, group: g });
      if (n >= list.pages) break;
      path = list.pagePath(n + 1);
      page = await get(path);
      list = parseChapterList(page.doc, page.url, g);
    }
  }
  return { chapters, first };
}

function newStory(id: string, pictures: boolean, status: SavedStory['status']): SavedStory {
  return { key: storyKey(id), id, title: '', author: '', pictures, whole: false, chapters: [], posts: {}, pages: {}, lists: [], pics: {}, bytes: 0, status, at: Date.now() };
}

/** A new id each time a job is (re)started, so late news about an earlier run of it is ignored. */
const jobId = (key: string, kind: string, round: number) => `${key}-${kind}-${round}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Pages to fetch for these chapters: reader pages for main chapters, post pages for the rest. */
function pagesFor(s: SavedStory, wanted: SavedChapter[], refetchReader: Set<number> = new Set()): Item[] {
  const items: Item[] = [];
  const seen = new Set<string>();
  const add = (path: string, overwrite = false) => {
    const url = abs(path);
    if (seen.has(url)) return;
    seen.add(url);
    items.push({ url, file: pageFile(s.key, url), ...(overwrite ? { overwrite } : {}) });
  };
  const main = s.chapters.filter((c) => c.group === MAIN_GROUP);
  for (const c of wanted) {
    if (c.group === MAIN_GROUP) {
      const r = readerPageFor(main.findIndex((m) => m.post === c.post) + 1);
      add(readerPath(s.id, r), refetchReader.has(r));
    } else add(`/posts/${c.post}/`);
  }
  return items;
}

async function startJob(s: SavedStory, kind: PendingJob['kind'], items: Item[], round = 1) {
  s.job = { id: jobId(s.key, kind, round), kind, items, done: 0, round };
  s.status = 'saving';
  putStory(s);
  const sv = saver();
  await askNotificationsOnce(sv);
  await sv.start({ id: s.job.id, title: s.title || 'Story', kind, items });
}

/** Android asks "allow notifications?" only the first time something is saved. */
async function askNotificationsOnce(sv: Saver) {
  try {
    if (localStorage.getItem('qq.askedNotifications')) return;
    localStorage.setItem('qq.askedNotifications', '1');
  } catch {
    return;
  }
  await sv.askNotifications();
}

function startProblem(e: unknown): string {
  return e instanceof Error ? e.message : "Couldn't start saving.";
}

/** "Save whole story": every chapter in every group. */
export async function saveStory(id: string, pictures: boolean): Promise<void> {
  const s = savedStory(id) ?? newStory(id, pictures, 'saving');
  addToLibrary({ id }); // saving a story puts it in the Library (step 3.1)
  if (s.status === 'saving' && s.job) return;
  s.pictures = pictures;
  s.whole = true;
  s.problem = undefined;
  s.status = 'saving';
  putStory(s);
  try {
    const { chapters, first } = await readLists(s, false);
    s.title = first.title || s.title;
    s.author = first.author || s.author;
    updateLibraryInfo(id, s.title, s.author);
    s.chapters = chapters;
    const missing = chapters.filter((c) => !s.posts[c.post]);
    if (!missing.length) return void (await afterPages(s));
    await startJob(s, 'pages', pagesFor(s, missing));
  } catch (e) {
    // Nothing is being fetched: shown as saved so far, with what went wrong (Save whole story / Get new chapters retry).
    if (!s.job) s.status = 'done';
    s.problem = startProblem(e);
    putStory(s);
  }
}

/**
 * "Save this chapter", from the reader: the page already on screen is kept as
 * it is (no new request), plus the chapter list (one request) so the story
 * shows in the Library and its chapter list opens offline.
 */
export async function saveChapter(thread: string, post: string, page: { url: string; html: string }, pictures: boolean): Promise<void> {
  const s = savedStory(thread) ?? newStory(thread, pictures, 'done');
  if (!libraryEntry(thread)) addToLibrary({ id: thread });
  s.pictures = s.pictures || pictures;
  const sv = saver();
  try {
    const url = abs(page.url);
    const file = pageFile(s.key, url);
    await sv.writeText(file, page.html);
    s.pages[url] = file;
    keepChapters(s, url, page.html);
    s.posts[post] = s.posts[post] ?? url;
    if (!s.lists.length || !s.title) {
      const { chapters, first } = await readLists(s, false);
      s.title = first.title || s.title;
      s.author = first.author || s.author;
      updateLibraryInfo(thread, s.title, s.author);
      s.chapters = chapters;
    }
    s.bytes = await sv.size(s.key);
    if (!s.job) {
      s.status = 'done';
      if (s.pictures) await savePictures(s);
    }
    putStory(s);
    showNote('Chapter saved for offline reading', 2500);
  } catch (e) {
    if (!s.job) s.status = 'done';
    putStory(s);
    showNote(s.posts[post] ? 'Chapter saved (its chapter list could not be saved)' : startProblem(e), 3000);
  }
}

/** Marks every chapter found on a saved page as saved. */
function keepChapters(s: SavedStory, url: string, html: string): number {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  if (pageProblem(doc)) return -1;
  const known = new Set(s.chapters.map((c) => c.post));
  let n = 0;
  for (const p of parseChapterPage(doc, url).posts) {
    if (!p.threadmark && !known.has(p.id)) continue;
    if (!s.posts[p.id]) {
      s.posts[p.id] = url;
      n++;
    }
  }
  return n;
}

/** After a pages job: check each page, retry missing chapters once, then pictures. */
async function afterPages(s: SavedStory): Promise<void> {
  const sv = saver();
  const job = s.job;
  let bad = 0;
  for (const it of job?.items ?? []) {
    const html = await sv.readText(it.file);
    if (html === null) continue;
    if (keepChapters(s, it.url, html) < 0) {
      // QQ sent "log in" or an error instead of the page: don't keep it.
      bad++;
      await sv.remove(it.file);
      delete s.pages[it.url];
      continue;
    }
    s.pages[it.url] = it.file;
  }
  const wanted = s.whole ? s.chapters : s.chapters.filter((c) => s.posts[c.post]);
  const missing = wanted.filter((c) => !s.posts[c.post]);
  if (missing.length && job && job.round < 2) {
    // Reader pages may hold a different number of chapters than expected: try each missing one directly.
    await startJob(s, 'pages', missing.map((c) => ({ url: abs(`/posts/${c.post}/`), file: pageFile(s.key, abs(`/posts/${c.post}/`)) })), 2);
    return;
  }
  s.job = undefined;
  s.problem = missing.length
    ? `${missing.length} chapter${missing.length > 1 ? 's' : ''} couldn't be saved${bad ? ' (QQ asked to log in)' : ''}`
    : undefined;
  s.bytes = await sv.size(s.key);
  // Pictures next (the story only shows as saved once they're done too).
  if (s.pictures && (await savePictures(s))) return;
  s.status = 'done';
  putStory(s);
}

function pictureSources(list: CNode[], out: Set<string>) {
  for (const n of list) {
    if (typeof n === 'string') continue;
    if (n.t === 'img') out.add(n.src);
    if ('c' in n && Array.isArray(n.c)) pictureSources(n.c, out);
  }
}

/** Starts saving the pictures in the saved chapters that aren't saved yet. False if there are none. */
async function savePictures(s: SavedStory): Promise<boolean> {
  const sv = saver();
  const srcs = new Set<string>();
  const chapterPosts = new Set(Object.keys(s.posts));
  for (const url of new Set(Object.values(s.posts))) {
    const file = s.pages[url];
    const html = file ? await sv.readText(file) : null;
    if (!html) continue;
    for (const p of parseChapterPage(new DOMParser().parseFromString(html, 'text/html'), url).posts) {
      if (chapterPosts.has(p.id)) pictureSources(p.body, srcs);
    }
  }
  const items = [...srcs].filter((src) => !s.pics[src]).map((src) => ({ url: src, file: picFile(s.key, src) }));
  if (!items.length) return false;
  await startJob(s, 'pictures', items);
  return true;
}

async function afterPictures(s: SavedStory, f: Finished): Promise<void> {
  const sv = saver();
  const failed = new Set(f.failed);
  for (const it of s.job?.items ?? []) {
    if (failed.has(it.url)) continue;
    if ((await sv.size(it.file)) > 0) s.pics[it.url] = it.file;
  }
  s.job = undefined;
  s.bytes = await sv.size(s.key);
  s.status = 'done';
  if (failed.size) s.problem = [s.problem, `${failed.size} picture${failed.size > 1 ? 's' : ''} couldn't be saved`].filter(Boolean).join(' · ');
  putStory(s);
}

/** Anything going wrong after a job (a file unreadable, Android refusing to start the next one): stop with Resume. */
async function finished(f: Finished): Promise<void> {
  try {
    await onFinished(f);
  } catch {
    const s = storyOfJob(f.jobId);
    if (s) {
      s.status = 'stopped';
      s.problem = 'Saving stopped — tap Resume to carry on';
      putStory(s);
    }
  }
}

async function onFinished(f: Finished): Promise<void> {
  const s = storyOfJob(f.jobId);
  if (!s && f.state === 'cancelled') {
    // Deleted while saving: the page it was on may have been written after the folder went.
    const key = /^(\d+)-/.exec(f.jobId)?.[1];
    if (key && !allSaved().some((x) => x.key === key)) await saver().remove(key).catch(() => undefined);
    return;
  }
  if (!s || !s.job) return;
  s.job.done = f.done;
  if (f.state === 'cancelled') return; // handled by cancelSaving
  if (f.state === 'paused' || f.state === 'stopped') {
    s.status = f.state;
    s.problem = f.state === 'stopped' ? 'Waiting for internet' : undefined;
    s.bytes = await saver().size(s.key);
    putStory(s);
    return;
  }
  if (s.job.kind === 'pages') await afterPages(s);
  else await afterPictures(s, f);
}

export async function pauseSaving(key: string): Promise<void> {
  const s = allSaved().find((x) => x.key === key);
  if (!s?.job) return;
  await saver().pause(s.job.id);
  s.status = 'paused';
  putStory(s);
}

/** Carries on where saving stopped (files already saved aren't fetched again). */
export async function resumeSaving(key: string): Promise<void> {
  const s = allSaved().find((x) => x.key === key);
  if (!s?.job) return;
  s.status = 'saving';
  s.problem = undefined;
  putStory(s);
  // A fresh run (new id): pages already saved aren't fetched again; the earlier run's late news is ignored.
  s.job.id = jobId(s.key, s.job.kind, s.job.round);
  s.job.done = 0;
  putStory(s);
  try {
    await saver().start({ id: s.job.id, title: s.title || 'Story', kind: s.job.kind, items: s.job.items });
  } catch {
    s.status = 'stopped';
    s.problem = "Couldn't start saving — tap Resume to try again";
    putStory(s);
  }
}

/** Cancel: stops saving and deletes this story's saved copy. */
export async function cancelSaving(key: string): Promise<void> {
  const s = allSaved().find((x) => x.key === key);
  if (s?.job) await saver().cancel(s.job.id).catch(() => undefined);
  await deleteSaved(key);
}

export async function deleteSaved(key: string): Promise<void> {
  const s = allSaved().find((x) => x.key === key);
  if (s?.job && s.status === 'saving') await saver().cancel(s.job.id).catch(() => undefined);
  dropStory(key);
  if (libraryEntry(key)?.out) forgetStory(key); // taken out of the Library earlier, now nothing is left of it
  await saver().remove(key).catch(() => undefined);
}

/** Up to version 0.9 a saved story's name was only in its saved copy: gives it to the Library too, before that copy is left behind. */
export function nameSavedInLibrary(): void {
  for (const s of allSaved()) if (libraryEntry(s.id)?.title === '') updateLibraryInfo(s.id, s.title, s.author);
}

export async function deleteAllSaved(): Promise<void> {
  nameSavedInLibrary();
  const sv = saver();
  // Stories saved before the Library list existed stay in the Library.
  for (const s of allSaved()) if (!libraryEntry(s.id)) addToLibrary({ id: s.id, title: s.title, author: s.author });
  for (const s of allSaved()) {
    if (s.job && s.status === 'saving') await sv.cancel(s.job.id).catch(() => undefined);
    await sv.remove(s.key).catch(() => undefined);
  }
  dropAll();
  for (const e of libraryEntries()) if (e.out) forgetStory(e.key);
}

/**
 * "Get new chapters": reads the chapter list again and saves chapters after
 * the last saved one in each group (for a whole story: every unsaved one).
 * Returns how many new chapters are being saved.
 */
export async function getNewChapters(key: string): Promise<number> {
  const s = allSaved().find((x) => x.key === key);
  if (!s || s.status === 'saving') return 0;
  try {
    const { chapters } = await readLists(s, true);
    s.chapters = chapters;
    let wanted: SavedChapter[];
    if (s.whole) wanted = chapters.filter((c) => !s.posts[c.post]);
    else {
      wanted = [];
      const groups = new Set(chapters.map((c) => c.group));
      for (const g of groups) {
        const inGroup = chapters.filter((c) => c.group === g);
        const last = inGroup.map((c) => !!s.posts[c.post]).lastIndexOf(true);
        if (last >= 0) wanted.push(...inGroup.slice(last + 1));
      }
    }
    if (!wanted.length) {
      s.problem = undefined;
      putStory(s);
      return 0;
    }
    // A saved reader page may have had room for more chapters: fetch those pages again.
    const main = chapters.filter((c) => c.group === MAIN_GROUP);
    const refetch = new Set(wanted.filter((c) => c.group === MAIN_GROUP).map((c) => readerPageFor(main.findIndex((m) => m.post === c.post) + 1)));
    await startJob(s, 'pages', pagesFor(s, wanted, refetch));
    return wanted.length;
  } catch (e) {
    s.problem = startProblem(e);
    putStory(s);
    throw e;
  }
}

/** When the app opens: carry on with saving that was going on when it closed. */
export async function resumeOnStart(): Promise<void> {
  const sv = saver();
  const running = new Set((await sv.running().catch(() => [])).map((j) => j.jobId));
  const ended = await sv.ended().catch(() => ({}) as Record<string, string>);
  for (const s of allSaved()) {
    if (s.status !== 'done' && !s.job) {
      // The app closed while reading the chapter list: nothing is being fetched.
      s.status = 'done';
      s.problem = "Saving didn't finish — tap Save whole story or Get new chapters to try again";
      putStory(s);
      continue;
    }
    if (s.status !== 'saving' || !s.job) continue;
    if (running.has(s.job.id)) continue;
    // Paused from the notification while the app was closed: stays paused.
    if (ended[s.job.id] === 'paused') {
      s.status = 'paused';
      putStory(s);
      continue;
    }
    // Otherwise start again: pages already saved aren't fetched again, then the usual checks run.
    s.job.id = jobId(s.key, s.job.kind, s.job.round);
    s.job.done = 0;
    putStory(s);
    await sv.start({ id: s.job.id, title: s.title || 'Story', kind: s.job.kind, items: s.job.items }).catch(() => undefined);
  }
}

/** Back online: carry on with saving that stopped for lack of internet. */
export function resumeWhenOnline(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('online', () => {
    for (const s of allSaved()) if (s.status === 'stopped' && s.job) void resumeSaving(s.key);
  });
}

// ---------- Reading saved pages ----------

/** Connects saved pages to the app's page loading (see qq/fetcher.ts). */
export function savedPagesHooks() {
  const read = async (url: string, list: boolean | 'any') => {
    let hit = savedPage(url);
    // A chapter's own address (/posts/123/) is answered by whichever saved page holds it.
    const post = /\/posts\/(\d+)\/?$/.exec(new URL(url).pathname)?.[1];
    let shownUrl = url;
    if (!hit && post) {
      const at = savedPost(post);
      if (at) {
        hit = savedPage(at);
        shownUrl = at;
      }
    }
    if (!hit || (list !== 'any' && hit.list !== list)) return null;
    const html = await saver().readText(hit.file);
    return html === null ? null : { url: shownUrl, html };
  };
  return {
    first: (url: string) => read(url, false),
    fallback: (url: string) => read(url, 'any'),
    refreshed: (url: string, html: string) => {
      const hit = savedPage(url);
      if (hit) void saver().writeText(hit.file, html).catch(() => undefined);
    },
    gate: () => saver().gate(),
  };
}
