// Short summaries of what the app reads from each saved QQ page. They are
// compared with saved "reference results" in tests/fixtures/qq/*.expected.json.
import { parseForumIndex, parseForumPage, parseMember, parseThreadPage } from './parse';
import { plainText } from './content';
import { sessionFromDoc } from './session';

export function summarise(name: string, doc: Document): unknown {
  const session = sessionFromDoc(doc);
  const s = { ...session, csrf: session.csrf ? 'present' : 'missing' };
  if (name.startsWith('index-')) {
    return { session: s, sections: parseForumIndex(doc).map((x) => ({ title: x.title, forums: x.forums.map((f) => ({ id: f.id, title: f.title, threads: f.threads, messages: f.messages, latest: f.latest?.title ?? null, subforums: f.subforums.map((y) => y.id) })) })) };
  }
  if (name.startsWith('forum-')) {
    const f = parseForumPage(doc);
    return {
      title: f.title, page: f.page, pages: f.pages,
      subforums: f.subforums.map((x) => x.id),
      threads: f.threads.map((t) => ({ id: t.id, title: t.title, author: t.author, sticky: t.sticky, isStory: t.isStory, words: t.words ?? null, replies: t.replies, lastPage: t.lastPage, tags: t.tags, labels: t.labels })),
    };
  }
  if (name.startsWith('thread-')) {
    const t = parseThreadPage(doc, 'https://forum.questionablequesting.com/threads/x.1/');
    return {
      id: t.id, title: t.title, starter: t.starter, isStory: t.isStory, page: t.page, pages: t.pages, forum: t.forum ?? null,
      posts: t.posts.map((p) => ({ id: p.id, author: p.author, isStarter: p.isStarter, number: p.number, date: p.when?.label ?? null, threadmark: p.threadmark ?? null, reactions: p.reactions ?? null, words: plainText(p.body).split(/\s+/).filter(Boolean).length, start: plainText(p.body).replace(/\s+/g, ' ').trim().slice(0, 60) })),
    };
  }
  if (name.startsWith('member')) return parseMember(doc);
  throw new Error(`no summary for ${name}`);
}
