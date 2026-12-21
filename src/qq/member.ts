// Another member's profile: the header of their QQ page, and the About tab.
import { cleanContent, type Content } from './content';
import { parseMember, text, when, type Member, type When } from './parse';

export interface Profile extends Member {
  /** The line under the name, e.g. "The Spark of Madness". */
  title: string;
  seen?: When;
  likes: string;
}

export function parseProfile(doc: Document): Profile {
  let likes = '';
  for (const dl of doc.querySelectorAll('.memberHeader-stats dl')) {
    if (/^(likes|reaction)/i.test(text(dl.querySelector('dt')))) likes = likes || text(dl.querySelector('dd'));
  }
  let seen: When | undefined;
  for (const dl of doc.querySelectorAll('.memberHeader-blurb dl')) {
    if (text(dl.querySelector('dt')) === 'Last seen') seen = when(dl.querySelector('dd'));
  }
  return { ...parseMember(doc), title: text(doc.querySelector('.memberHeader-blurb .userTitle')), seen, likes };
}

export interface AboutPart {
  heading: string;
  /** Facts such as Location or Website. */
  facts: { label: string; value: Content }[];
  text?: Content;
}

/** The About tab: what they wrote, and their facts. Lists of followers and trophies are left out. */
export function parseAbout(doc: Document): AboutPart[] {
  const out: AboutPart[] = [];
  const root = doc.querySelector('.p-body-pageContent') ?? doc.body;
  for (const row of root.querySelectorAll('.block-row')) {
    if (row.closest('.memberHeader') || row.querySelector('.block-row')) continue;
    const heading = text(row.querySelector('.block-textHeader'));
    if (/^(following|followers|trophies)/i.test(heading)) continue;
    const facts = [...row.querySelectorAll('dl')]
      .map((dl) => ({ label: text(dl.querySelector('dt')), dd: dl.querySelector('dd') }))
      .filter((f) => f.label && text(f.dd))
      .map((f) => ({ label: f.label, value: cleanContent(f.dd!) }));
    const body = [...row.querySelectorAll('.bbWrapper')].find((b) => !b.closest('dl'));
    const words = body ? cleanContent(body) : [];
    if (facts.length || words.length) out.push({ heading, facts, ...(words.length ? { text: words } : {}) });
  }
  return out;
}

/** QQ address of everything a member started or wrote (QQ answers with a search result list). */
export function memberSearchPath(id: string, what: 'threads' | 'posts'): string {
  return `/search/member?user_id=${id.split('.').pop()}&content=${what === 'threads' ? 'thread' : 'post'}`;
}
