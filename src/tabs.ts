// The four main sections shown in the bottom menu, in display order.
export const TABS = [
  { id: 'forums', label: 'Forums' },
  { id: 'library', label: 'Library' },
  { id: 'history', label: 'History' },
  { id: 'account', label: 'Account' },
] as const;

export type TabId = (typeof TABS)[number]['id'];

export const DEFAULT_TAB: TabId = 'forums';

const TAB_IDS = new Set<string>(TABS.map((t) => t.id));

/** Reads the tab from the address hash (e.g. "#/library"). Anything unknown falls back to Forums. */
export function tabFromHash(hash: string): TabId {
  const id = hash.replace(/^#\/?/, '').split(/[/?]/)[0]?.toLowerCase() ?? '';
  return TAB_IDS.has(id) ? (id as TabId) : DEFAULT_TAB;
}

export function hashForTab(tab: TabId): string {
  return `#/${tab}`;
}
