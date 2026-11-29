// Runs before every unit test file: QQ pages come from saved copies, with no waiting.
import { beforeEach } from 'vitest';
import { _testing } from '../qq/fetcher';
import { setSession } from '../qq/session';
import { fixtureTransport } from './fixtures';

export const qqState = { loggedIn: false, calls: [] as string[] };

beforeEach(() => {
  qqState.loggedIn = false;
  qqState.calls.length = 0;
  _testing({ transport: fixtureTransport(qqState), minGapMs: 0 });
  setSession({ known: false, loggedIn: false });
  localStorage.clear();
});
