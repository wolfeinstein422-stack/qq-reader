// The top of a story's first page on QQ: tags, story facts, description and
// chapter box. Read from the real saved story page (tests/fixtures/qq/thread-story.html).
import { cleanContent, type Content } from './content';
import { MAIN_GROUP, parseChapterList, type ChapterList } from './chapters';
import { idFrom, text, when, type When } from './parse';
import { qqUrl } from './site';

export interface Tag {
  /** The tag as QQ writes it, e.g. "fate/grand order". */
  name: string;
  /** The forum section QQ's own tag link lists stories from. */
  forum?: string;
}

export interface Overview {
  title: string;
  /** Words before the title, e.g. "[NSFW]". */
  labels: string[];
  started?: When;
  tags: Tag[];
  description: Content;
  /** The story facts and the chapters in QQ's box. */
  list: ChapterList;
  /** True if the box holds every main chapter (QQ hides the middle ones of longer stories). */
  complete: boolean;
}

function readTags(doc: Document, forum?: string): Tag[] {
  const out: Tag[] = [];
  for (const a of doc.querySelectorAll('.p-description .tagItem')) {
    const url = qqUrl(a.getAttribute('href'));
    const name = (url && new URL(url).searchParams.get('tags[0]')?.trim()) || text(a);
    if (name && !out.some((t) => t.name === name)) out.push({ name, forum: idFrom(a.getAttribute('href'), 'forums') ?? forum });
  }
  return out;
}

export function parseOverview(doc: Document, pageUrl: string): Overview {
  const read = parseChapterList(doc, pageUrl, MAIN_GROUP);
  const box = doc.querySelector(`.block-body--threadmarkBody.category-${MAIN_GROUP}`);
  // The page's own page buttons belong to the posts, not to the chapter box.
  const list: ChapterList = { ...read, group: MAIN_GROUP, page: 1, pages: 1, chapters: box ? read.chapters : [] };
  const total = Number(/([\d,]+) threadmarks?/i.exec(list.stats?.label ?? '')?.[1]?.replace(/,/g, '') ?? NaN);
  const complete =
    list.chapters.length > 0 &&
    !box!.querySelector('.structItem--threadmark-filler') &&
    !doc.querySelector(`.threadmarks-pagenav--wrapper.category-${MAIN_GROUP} .pageNav`) &&
    total === list.chapters.length;

  const h1 = doc.querySelector('.p-title-value')?.cloneNode(true) as Element | undefined;
  const labels: string[] = [];
  for (const el of h1?.querySelectorAll('.label, .labelLink, .label-append') ?? []) {
    const t = text(el);
    if (t && !el.querySelector('.label') && !labels.includes(t)) labels.push(t);
  }
  h1?.querySelectorAll('.label, .labelLink, .label-append').forEach((el) => el.remove());

  const about = doc.querySelector('.threadmarkListingHeader-extraInfo .bbWrapper');
  return {
    title: text(h1).replace(/^Threadmarks for:\s*/i, '') || list.title,
    labels,
    started: when(doc.querySelector('.p-description')),
    tags: readTags(doc, list.forum?.id),
    description: about ? cleanContent(about) : [],
    list,
    complete,
  };
}
