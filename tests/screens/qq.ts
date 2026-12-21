// Screen checks never touch the real QQ: saved pages answer instead.
import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { asMember } from '../../src/testing/fixtures';

const dir = resolve(process.cwd(), 'tests/fixtures/qq');
const file = (n: string) => readFileSync(resolve(dir, n), 'utf8');
const madeup = (n: string) => readFileSync(resolve(process.cwd(), 'tests/fixtures/qq-madeup', n), 'utf8');
// 1×1 grey picture for any QQ image.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkqGeoBwADhQGAWjR9awAAAABJRU5ErkJggg==', 'base64');

export async function serveQQ(page: Page, opts: { loggedIn?: boolean } = {}) {
  const origin = 'http://127.0.0.1:4173';
  await page.route(/^https:\/\/(?!forum\.questionablequesting\.com)/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await page.route('https://forum.questionablequesting.com/**', (r) => {
    const url = new URL(r.request().url());
    const p = url.pathname;
    const headers = { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true' };
    const html = (name: string) => r.fulfill({ status: 200, contentType: 'text/html', headers, body: opts.loggedIn ? asMember(file(name)) : file(name) });
    if (/\.(png|jpe?g|gif|webp)$/i.test(p) || p.startsWith('/proxy.php') || p.startsWith('/data/')) return r.fulfill({ status: 200, contentType: 'image/png', headers, body: PNG });
    if (p === '/') return html(opts.loggedIn ? 'index-member.html' : 'index-guest.html');
    if (p === '/forums/creative-writing.19/filters') return r.fulfill({ status: 200, contentType: 'text/html', headers, body: madeup('forum-filters.html') });
    if (p.startsWith('/forums/creative-writing.19/')) return html('forum-creative-writing.html');
    // Chapter lists are made-up pages; reader pages and single posts are answered with the saved story page (it holds every chapter).
    if (p === '/threads/reaching-for-home-exalted-si-halo.41752/threadmarks')
      return r.fulfill({ status: 200, contentType: 'text/html', headers, body: madeup(url.searchParams.get('threadmark_category') === '2' ? 'threadmarks-sidestory.html' : 'threadmarks.html') });
    if (/^\/posts\/\d+\/$/.test(p)) return html('thread-story.html');
    if (p.startsWith('/threads/reaching-for-home-exalted-si-halo.41752/')) return html('thread-story.html');
    if (p.startsWith('/threads/fanfic-search-thread.953/')) return html('thread-chat-p30.html');
    if (p.startsWith('/members/')) return html('member.html');
    if (p.startsWith('/watched/threads'))
      return opts.loggedIn
        ? r.fulfill({ status: 200, contentType: 'text/html', headers, body: asMember(madeup('watched-threads.html')) })
        : r.fulfill({ status: 403, contentType: 'text/html', headers, body: file('index-guest.html').replace('data-template="forum_list"', 'data-template="login"') });
    if (p === '/search/') return r.fulfill({ status: 200, contentType: 'text/html', headers, body: madeup('search-form.html') });
    if (p === '/search/member' || p === '/search/search' || p.startsWith('/search/777/')) return r.fulfill({ status: 200, contentType: 'text/html', headers, body: madeup('search-results.html') });
    return r.fulfill({ status: 404, contentType: 'text/html', headers, body: '<html id="XF" data-template="error"><div class="blockMessage">Not found.</div></html>' });
  });
}
