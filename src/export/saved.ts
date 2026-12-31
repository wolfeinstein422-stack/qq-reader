// Reads a saved story's chapters from the phone, in reading order, for the
// search inside a story and the e-book export. No request to QQ.
import { parseChapterPage } from '../qq/chapters';
import type { Content } from '../qq/content';
import { getSaver } from '../offline/native';
import type { SavedStory } from '../offline/store';

export interface SavedText {
  post: string;
  title: string;
  group: number;
  /** QQ reader page it was saved from, if it was one. */
  r?: number;
  body: Content;
}

export async function readSaved(s: SavedStory, each: (c: SavedText) => void, stop: () => boolean = () => false): Promise<void> {
  const order = s.chapters.length ? s.chapters : Object.keys(s.posts).map((post) => ({ post, title: '', group: 1 }));
  // Chapters come ten to a page: each page is read once, kept only while its chapters are being handed out.
  let url = '';
  let posts = new Map<string, { title: string; body: Content }>();
  for (const c of order) {
    if (stop()) return;
    const at = s.posts[c.post];
    const file = at ? s.pages[at] : undefined;
    if (!at || !file) continue;
    if (at !== url) {
      const html = await getSaver().readText(file).catch(() => null);
      url = at;
      posts = new Map(html ? parseChapterPage(new DOMParser().parseFromString(html, 'text/html'), at).posts.map((p) => [p.id, { title: p.threadmark ?? '', body: p.body }]) : []);
      await new Promise((r) => setTimeout(r)); // let the screen move
    }
    const p = posts.get(c.post);
    if (!p) continue;
    const m = /\/reader\/(?:page-(\d+))?\/?$/.exec(new URL(at).pathname);
    each({ post: c.post, title: c.title || p.title || 'Chapter', group: c.group, ...(m && c.group === 1 ? { r: Number(m[1] ?? 1) } : {}), body: p.body });
  }
}
