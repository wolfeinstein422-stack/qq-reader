import type { TabId } from '../tabs';

// Simple line icons drawn for this app (24×24 grid, follow the text colour).
const PATHS: Record<TabId, string> = {
  // Two speech bubbles: forum discussions
  forums:
    'M4 5h11a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z M19 9h1a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-1v2l-3-2h-4',
  // Row of books
  library: 'M4 4h4v16H4z M10 4h4v16h-4z M16.5 5.2l3.8-1 3.2 14.8-3.8 1z',
  // Clock
  history: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 7v5l3 2',
  // Person
  account: 'M12 4a4 4 0 1 0 0 8a4 4 0 1 0 0-8z M4 21c0-4 3.6-7 8-7s8 3 8 7',
};

export function TabIcon({ tab }: { tab: TabId }) {
  return (
    <svg
      class="nav-icon"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.8"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[tab]} />
    </svg>
  );
}
