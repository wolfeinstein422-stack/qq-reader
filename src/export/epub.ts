// A saved story as an e-book file (EPUB), words only: pictures become a line
// saying so. Built on the phone from the saved chapters.
import type { CNode, Content } from '../qq/content';
import type { SavedStory } from '../offline/store';
import { readSaved } from './saved';
import { zip, type ZipFile } from './zip';

/** Safe for XML: marks escaped, and control characters e-book readers refuse left out. */
export const esc = (s: string) =>
  s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Every box is a div and every style a span, so any nesting QQ sends is still allowed in an e-book. */
export function xhtml(c: Content): string {
  const go = (list: CNode[]): string => list.map(one).join('');
  const box = (cls: string, s: string) => `<div class="${cls}">${s}</div>`;
  const span = (cls: string, s: string) => `<span class="${cls}">${s}</span>`;
  const one = (n: CNode): string => {
    if (typeof n === 'string') return esc(n);
    switch (n.t) {
      case 'br':
        return '<br/>';
      case 'hr':
        return box('hr', '* * *');
      case 'img':
        return esc(n.smilie ? n.alt : '[picture]');
      case 'media':
        return '[video]';
      case 'quote':
        return box('quote', (n.by ? box('by', `${esc(n.by)} said:`) : '') + go(n.c));
      case 'spoiler':
        return box('quote', box('by', esc(`Spoiler${n.title ? `: ${n.title}` : ''}`)) + go(n.c));
      case 'a':
      case 'ispoiler':
        return go(n.c);
      case 'li':
        return box('li', `• ${go(n.c)}`);
      case 'b':
      case 'i':
      case 'u':
      case 's':
      case 'sub':
      case 'sup':
        return inlineOnly(n.c) ? span(n.t, go(n.c)) : box(n.t, go(n.c));
      default:
        return box(n.t, go(n.c));
    }
  };
  return go(c);
}

const INLINE = new Set(['b', 'i', 'u', 's', 'sub', 'sup', 'a', 'ispoiler', 'br', 'img', 'media']);
/** True if nothing inside starts a new box (a box isn't allowed inside a span). */
function inlineOnly(list: CNode[]): boolean {
  return list.every((n) => typeof n === 'string' || (INLINE.has(n.t) && (!('c' in n) || inlineOnly(n.c))));
}

const CSS = `body{line-height:1.5}.b{font-weight:bold}.i{font-style:italic}.u{text-decoration:underline}.s{text-decoration:line-through}.sub{vertical-align:sub;font-size:.8em}.sup{vertical-align:super;font-size:.8em}.p{margin:.8em 0}.h{font-weight:bold;font-size:1.2em;margin:1em 0 .5em}.center{text-align:center}.right{text-align:right}.hr{text-align:center;margin:1em 0}.quote{margin:.8em 1em;padding-left:.8em;border-left:2px solid #888}.by{font-weight:bold}.li{margin-left:1em}.pre{font-family:monospace;white-space:pre-wrap}`;

const page = (title: string, body: string) =>
  `<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head><body>${body}</body></html>`;

/** The e-book's files, or null if none of the story's chapters could be read. */
export async function epubFiles(s: SavedStory, now = new Date()): Promise<ZipFile[] | null> {
  const title = s.title || 'Story';
  const chapters: { file: string; title: string }[] = [];
  const pages: ZipFile[] = [];
  await readSaved(s, (c) => {
    const file = `c${chapters.length + 1}.xhtml`;
    chapters.push({ file, title: c.title });
    pages.push({ name: `OEBPS/${file}`, text: page(c.title, `<h2>${esc(c.title)}</h2>${xhtml(c.body)}`) });
  });
  if (!chapters.length) return null;
  const each = (f: (c: { file: string; title: string }, i: number) => string) => chapters.map(f).join('');
  return [
    { name: 'mimetype', text: 'application/epub+zip', plain: true },
    { name: 'META-INF/container.xml', text: '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>' },
    {
      name: 'OEBPS/book.opf',
      text: `<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">qq-story-${esc(s.key)}</dc:identifier><dc:title>${esc(title)}</dc:title><dc:language>en</dc:language>${s.author ? `<dc:creator>${esc(s.author)}</dc:creator>` : ''}<meta property="dcterms:modified">${now.toISOString().slice(0, 19)}Z</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="style.css" media-type="text/css"/><item id="t" href="title.xhtml" media-type="application/xhtml+xml"/>${each((c, i) => `<item id="c${i + 1}" href="${c.file}" media-type="application/xhtml+xml"/>`)}</manifest><spine toc="ncx"><itemref idref="t"/>${each((_, i) => `<itemref idref="c${i + 1}"/>`)}</spine></package>`,
    },
    { name: 'OEBPS/nav.xhtml', text: page('Chapters', `<nav epub:type="toc"><h1>Chapters</h1><ol>${each((c) => `<li><a href="${c.file}">${esc(c.title)}</a></li>`)}</ol></nav>`) },
    // The older form of the chapter list, for older e-readers.
    { name: 'OEBPS/toc.ncx', text: `<?xml version="1.0" encoding="utf-8"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="qq-story-${esc(s.key)}"/></head><docTitle><text>${esc(title)}</text></docTitle><navMap>${each((c, i) => `<navPoint id="n${i + 1}" playOrder="${i + 1}"><navLabel><text>${esc(c.title)}</text></navLabel><content src="${c.file}"/></navPoint>`)}</navMap></ncx>` },
    { name: 'OEBPS/style.css', text: CSS },
    { name: 'OEBPS/title.xhtml', text: page(title, `<h1>${esc(title)}</h1>${s.author ? `<p>by ${esc(s.author)}</p>` : ''}`) },
    ...pages,
  ];
}

/** A name every phone accepts. */
export const epubName = (title: string) => `${title.replace(/[\\/:*?"<>|\p{Cc}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Story'}.epub`;

export async function makeEpub(s: SavedStory): Promise<{ name: string; bytes: Uint8Array } | null> {
  const files = await epubFiles(s);
  return files && { name: epubName(s.title), bytes: await zip(files) };
}
