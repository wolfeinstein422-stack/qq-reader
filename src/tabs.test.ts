import { describe, expect, it } from 'vitest';
import { DEFAULT_TAB, TABS, hashForTab, tabFromHash } from './tabs';

describe('tabFromHash', () => {
  it('reads each known tab', () => {
    for (const t of TABS) expect(tabFromHash(hashForTab(t.id))).toBe(t.id);
  });

  it('falls back to Forums for empty or unknown addresses', () => {
    for (const h of ['', '#', '#/', '#/nope', '#/../account', '#//', '#/%00']) {
      expect(tabFromHash(h)).toBe(DEFAULT_TAB);
    }
  });

  it('ignores letter case, missing slash, sub-paths and extras', () => {
    expect(tabFromHash('#/LIBRARY')).toBe('library');
    expect(tabFromHash('#history')).toBe('history');
    expect(tabFromHash('#/account/settings')).toBe('account');
    expect(tabFromHash('#/forums?page=2')).toBe('forums');
  });

  it('copes with a very long address', () => {
    expect(tabFromHash('#/' + 'x'.repeat(100_000))).toBe(DEFAULT_TAB);
  });

  it('has four tabs in the agreed order', () => {
    expect(TABS.map((t) => t.label)).toEqual(['Forums', 'Library', 'History', 'Account']);
  });
});
