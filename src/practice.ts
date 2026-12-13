// Practice build, used only by the crash check on the pretend phone (never
// published): built with VITE_PRACTICE=1, it answers every QQ request from a
// saved public QQ story page bundled into the app, with its first chapter
// made very long, and opens straight on that chapter. No internet needed.
import { _testing, type Transport } from './qq/fetcher';
import storyPage from '../tests/fixtures/qq/thread-story.html?raw';

export const PRACTICE_STORY = 'reaching-for-home-exalted-si-halo.41752';
export const PRACTICE_POST = '13937046';
/** How many times the chapter's text is repeated (~3,800 words each). */
export const PRACTICE_REPEATS = 20;

/** The saved story page with the practice chapter's text repeated. */
export function longChapterPage(html: string = storyPage, repeats = PRACTICE_REPEATS): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const body = doc.querySelector(`[data-content="post-${PRACTICE_POST}"] .bbWrapper`);
  if (body) {
    const one = body.innerHTML;
    body.innerHTML = Array.from({ length: repeats }, () => one).join('<br />\n<br />\n');
  }
  return '<!DOCTYPE html>' + doc.documentElement.outerHTML;
}

export function practiceTransport(html: string = longChapterPage()): Transport {
  return async (url) => {
    const path = new URL(url).pathname;
    if (path.startsWith(`/threads/${PRACTICE_STORY}/`) || path === `/posts/${PRACTICE_POST}/`)
      return { status: 200, url: `https://forum.questionablequesting.com/threads/${PRACTICE_STORY}/`, body: html };
    return { status: 404, url, body: '<html id="XF" data-template="error"><body><div class="blockMessage">Not in the practice build.</div></body></html>' };
  };
}

export const PRACTICE_START = `#/threads/${PRACTICE_STORY}/read/${PRACTICE_POST}`;

/** Switches the app to practice pages and opens the long chapter. */
export function startPractice(): void {
  _testing({ transport: practiceTransport(), minGapMs: 0 });
  if (!location.hash || location.hash === '#' || location.hash === '#/') location.hash = PRACTICE_START;
}
