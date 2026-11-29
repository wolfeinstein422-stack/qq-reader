// Saved QQ pages used by tests instead of the real site (no network in tests).
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { RawResponse, Transport } from '../qq/fetcher';

export const FIXTURES = resolve(process.cwd(), 'tests/fixtures/qq');
export const fixture = (name: string) => readFileSync(resolve(FIXTURES, name), 'utf8');
export const fixtureDoc = (name: string) => new DOMParser().parseFromString(fixture(name), 'text/html');

/** Which saved page answers which QQ address. `loggedIn` swaps in the made-up member front page. */
export function fixtureTransport(state: { loggedIn: boolean; calls: string[] }): Transport {
  return async (url: string): Promise<RawResponse> => {
    state.calls.push(url);
    const path = new URL(url).pathname;
    const ok = (name: string, finalUrl = url): RawResponse => ({ status: 200, url: finalUrl, body: fixture(name) });
    if (path === '/') return ok(state.loggedIn ? 'index-member.html' : 'index-guest.html');
    if (path.startsWith('/forums/creative-writing.19/')) return ok('forum-creative-writing.html');
    if (path.startsWith('/threads/reaching-for-home-exalted-si-halo.41752/')) return ok('thread-story.html');
    if (path.startsWith('/threads/fanfic-search-thread.953/'))
      return ok('thread-chat-p30.html', 'https://forum.questionablequesting.com/threads/fanfic-search-thread.953/page-30');
    if (path.startsWith('/members/')) return ok('member.html');
    if (path.startsWith('/logout/')) {
      state.loggedIn = false;
      return ok('index-guest.html', 'https://forum.questionablequesting.com/');
    }
    if (path.startsWith('/forums/test-members-forum.901/') && !state.loggedIn) return { status: 403, url, body: fixture('index-guest.html').replace('data-template="forum_list"', 'data-template="login"') };
    return { status: 404, url, body: '<html id="XF" data-template="error"><body><div class="blockMessage">The requested page could not be found.</div></body></html>' };
  };
}
