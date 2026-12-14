// Runs before every unit test file: QQ pages come from saved copies, with no waiting.
import { resetSeenForTest } from '../reading/seen';
import { beforeEach } from 'vitest';
import { _testing } from '../qq/fetcher';
import { setSession } from '../qq/session';
import { fixtureTransport } from './fixtures';

// The test browser (jsdom) has no scrolling functions; real phones do.
// Record scroll requests so tests can check them.
if (!Element.prototype.scrollTo) {
  Element.prototype.scrollTo = function (this: Element, a?: ScrollToOptions | number, b?: number) {
    const top = typeof a === 'number' ? b : a?.top;
    if (typeof top === 'number') this.scrollTop = top;
  } as Element['scrollTo'];
}
if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = function () {};

export const qqState = { loggedIn: false, calls: [] as string[] };

beforeEach(() => {
  qqState.loggedIn = false;
  qqState.calls.length = 0;
  _testing({ transport: fixtureTransport(qqState), minGapMs: 0 });
  setSession({ known: false, loggedIn: false });
  localStorage.clear();
  resetSeenForTest();
});
