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

/** Which saved page answers which QQ address. `loggedIn` swaps in the made-up member front page. */
export function fixtureTransport(state: { loggedIn: boolean; calls: string[] }): Transport {
  return async (url: string): Promise<RawResponse> => {
    state.calls.push(url);
    const path = new URL(url).pathname;
    const ok = (name: string, finalUrl = url): RawResponse => ({ status: 200, url: finalUrl, body: state.loggedIn ? asMember(fixture(name)) : fixture(name) });
    if (path === '/') return ok(state.loggedIn ? 'index-member.html' : 'index-guest.html');
    if (path === '/forums/creative-writing.19/filters') return { status: 200, url, body: madeup('forum-filters.html') };
    if (path.startsWith('/forums/creative-writing.19/')) return ok('forum-creative-writing.html');
    if (path.startsWith('/threads/reaching-for-home-exalted-si-halo.41752/')) return ok('thread-story.html');
    if (path.startsWith('/threads/fanfic-search-thread.953/'))
      return ok('thread-chat-p30.html', 'https://forum.questionablequesting.com/threads/fanfic-search-thread.953/page-30');
    if (path.startsWith('/members/')) return ok('member.html');
    if (path === '/search/') return { status: 200, url, body: madeup('search-form.html') };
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
