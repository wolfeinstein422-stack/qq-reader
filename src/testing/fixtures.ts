// Saved QQ pages used by tests instead of the real site (no network in tests).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { RawResponse, Transport } from '../qq/fetcher';

export const FIXTURES = resolve(process.cwd(), 'tests/fixtures/qq');
export const fixture = (name: string) => readFileSync(resolve(FIXTURES, name), 'utf8');
export const fixtureDoc = (name: string) => new DOMParser().parseFromString(fixture(name), 'text/html');
/** Hand-written pages in QQ's layout, for pages this workspace can't fetch (see that folder's README). */
export const MADEUP = resolve(process.cwd(), 'tests/fixtures/qq-madeup');
export const madeup = (name: string) => readFileSync(resolve(MADEUP, name), 'utf8');
export const madeupDoc = (name: string) => new DOMParser().parseFromString(madeup(name), 'text/html');

/** Makes a saved logged-out page look as it would for the made-up member "TestReader". */
export function asMember(html: string): string {
  if (html.includes('data-logged-in="true"')) return html;
  const nav = fixture('index-member.html').match(/<div class="p-navgroup p-account p-navgroup--member">[\s\S]*?<\/a>\s*<\/div>/)![0];
  return html
    .replace('data-logged-in="false"', 'data-logged-in="true"')
    .replace(/<div class="p-navgroup p-account p-navgroup--guest">[\s\S]*?(?=<div class="p-navgroup p-discovery)/, nav);
}

const STORY = 'reaching-for-home-exalted-si-halo.41752';
const readerPages = new Map<number, string>();
/**
 * QQ's reader page N for the saved story, made from the real saved story page:
 * only its chapters, 10 per page, with page buttons. (Made up: QQ's reader
 * pages can't be fetched from this workspace.)
 */
export function storyReaderPage(n: number): string | null {
  if (readerPages.has(n)) return readerPages.get(n)!;
  const doc = fixtureDoc('thread-story.html');
  const all = [...doc.querySelectorAll('article.message--post')];
  const marked = all.filter((a) => a.classList.contains('hasThreadmark'));
  const pages = Math.ceil(marked.length / 10);
  if (n < 1 || n > pages) return null;
  const keep = new Set(marked.slice((n - 1) * 10, n * 10));
  for (const a of all) if (!keep.has(a)) a.remove();
  const nav = doc.createElement('nav');
  nav.className = 'pageNavWrapper';
  nav.innerHTML = `<div class="pageNav"><ul class="pageNav-main">${Array.from({ length: pages }, (_, i) =>
    `<li class="pageNav-page${i + 1 === n ? ' pageNav-page--current' : ''}"><a href="/threads/${STORY}/reader/${i ? `page-${i + 1}` : ''}">${i + 1}</a></li>`).join('')}</ul></div>`;
  doc.querySelector('article.message--post')!.before(nav);
  doc.querySelector('link[rel="canonical"]')?.setAttribute('href', `https://forum.questionablequesting.com/threads/${STORY}/reader/${n > 1 ? `page-${n}` : ''}`);
  const html = '<!DOCTYPE html>' + doc.documentElement.outerHTML;
  readerPages.set(n, html);
  return html;
}

/** Which saved page answers which QQ address. `loggedIn` swaps in the made-up member front page. */
export function fixtureTransport(state: { loggedIn: boolean; calls: string[] }): Transport {
  return async (url: string): Promise<RawResponse> => {
    state.calls.push(url);
    const path = new URL(url).pathname;
    const ok = (name: string, finalUrl = url): RawResponse => ({ status: 200, url: finalUrl, body: state.loggedIn ? asMember(fixture(name)) : fixture(name) });
    if (path === '/') return ok(state.loggedIn ? 'index-member.html' : 'index-guest.html');
    if (path === '/forums/creative-writing.19/filters') return { status: 200, url, body: madeup('forum-filters.html') };
    if (path.startsWith('/forums/creative-writing.19/')) return ok('forum-creative-writing.html');
    if (path === `/threads/${STORY}/threadmarks`) {
      const g = new URL(url).searchParams.get('threadmark_category');
      const body = madeup(g === '2' ? 'threadmarks-sidestory.html' : 'threadmarks.html');
      return { status: 200, url, body: state.loggedIn ? asMember(body) : body };
    }
    const reader = new RegExp(`^/threads/${STORY.replace('.', '\\.')}/reader/(?:page-(\\d+))?$`).exec(path);
    if (reader) {
      const body = storyReaderPage(Number(reader[1] ?? 1));
      return body ? { status: 200, url, body } : { status: 404, url, body: '<html id="XF" data-template="error"><body><div class="blockMessage">The requested page could not be found.</div></body></html>' };
    }
    if (/^\/posts\/\d+\/$/.test(path) && fixture('thread-story.html').includes(`data-content="post-${path.split('/')[2]}"`))
      return ok('thread-story.html', `https://forum.questionablequesting.com/threads/${STORY}/`);
    if (path.startsWith(`/threads/${STORY}/`)) return ok('thread-story.html');
    if (path.startsWith('/threads/fanfic-search-thread.953/'))
      return ok('thread-chat-p30.html', 'https://forum.questionablequesting.com/threads/fanfic-search-thread.953/page-30');
    if (path.startsWith('/members/')) return ok('member.html');
    if (path.startsWith('/watched/threads'))
      return state.loggedIn
        ? { status: 200, url, body: asMember(madeup('watched-threads.html')) }
        : { status: 403, url, body: fixture('index-guest.html').replace('data-template="forum_list"', 'data-template="login"') };
    if (path === '/search/') return { status: 200, url, body: madeup('search-form.html') };
    if (path === '/search/member') return { status: 200, url: 'https://forum.questionablequesting.com/search/777/?c[users]=x&o=date', body: madeup('search-results.html') };
    if (path === '/search/search' || path.startsWith('/search/777/'))
      return { status: 200, url: path === '/search/search' ? 'https://forum.questionablequesting.com/search/777/?q=quest&o=relevance' : url, body: madeup('search-results.html') };
    if (path.startsWith('/logout/')) {
      state.loggedIn = false;
      return { status: 200, url: 'https://forum.questionablequesting.com/', body: fixture('index-guest.html') };
    }
    if (path.startsWith('/forums/test-members-forum.901/') && !state.loggedIn) return { status: 403, url, body: fixture('index-guest.html').replace('data-template="forum_list"', 'data-template="login"') };
    return { status: 404, url, body: '<html id="XF" data-template="error"><body><div class="blockMessage">The requested page could not be found.</div></body></html>' };
  };
}
