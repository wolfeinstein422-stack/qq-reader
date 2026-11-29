// Moving between pages, and putting the scroll back where it was when the
// owner comes back to a page with the Back button.
const scrollByPage = new Map<string, number>();

export function main(): HTMLElement | null {
  return document.getElementById('main');
}

/** Remember how far the page we are leaving was scrolled. */
export function saveScroll(hash: string): void {
  const m = main();
  if (!m) return;
  scrollByPage.set(hash || '#/forums', m.scrollTop);
  if (scrollByPage.size > 50) scrollByPage.delete(scrollByPage.keys().next().value!);
}

/** Put the scroll back for this page, once its content is shown. */
export function restoreScroll(hash = location.hash): void {
  const y = scrollByPage.get(hash || '#/forums');
  const m = main();
  if (m && y) m.scrollTop = y;
}

/** Open a page from a tap inside the app (starts at the top). */
export function go(hash: string): void {
  scrollByPage.delete(hash);
  if (location.hash === hash) main()?.scrollTo({ top: 0 });
  else location.hash = hash;
}
