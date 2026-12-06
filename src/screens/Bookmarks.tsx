// One story's bookmarks: tap to open at that paragraph; edit the note or delete.
// Saved on the phone, so this page needs no internet.
import { useState } from 'preact/hooks';
import { placeHash, removeBookmark, setBookmarkNote, useBookmarks, useReading, type Bookmark } from '../reading/store';
import { chaptersHash, type Route } from '../routes';
import { go, restoreScroll, useFirstShow } from '../navigate';
import { savedLabel } from '../ui/format';
import { TopBar } from '../components/TopBar';
import { confirm } from '../components/ConfirmSheet';
import { ParagraphSheet } from '../components/ParagraphSheet';

/** The bookmarked paragraph's first words, without stray spaces. */
const quote = (t: string) => {
  const q = t.trim();
  return q.length > 110 ? `${q.slice(0, 110).trimEnd()}…` : q;
};

type BookmarksRoute = Extract<Route, { kind: 'bookmarks' }>;

const open = (href: string) => (e: Event) => {
  e.preventDefault();
  go(href);
};

export function BookmarksScreen({ route }: { route: BookmarksRoute }) {
  const marks = useBookmarks(route.id);
  const reading = useReading(route.id);
  const [editing, setEditing] = useState<Bookmark | null>(null);
  const story = marks[0]?.story || reading.spot?.story || '';
  const list = chaptersHash(route.id);
  useFirstShow(true, () => restoreScroll()); // Back from a bookmark: same place in a long list

  const askRemove = (b: Bookmark) =>
    confirm({
      title: 'Delete bookmark?',
      text: `${b.chapter || 'Chapter'}: “${quote(b.snippet).slice(0, 60)}…”`,
      yes: 'Delete',
      onYes: () => removeBookmark(b.id),
    });

  return (
    <section class="page bookmarks-page">
      <TopBar title="Bookmarks" over={story ? <a href={list} onClick={open(list)}>{story}</a> : undefined} />
      {marks.length ? (
        <ol class="list bookmark-list">
          {marks.map((b) => {
            const href = placeHash(b);
            return (
              <li class="row bookmark-row" key={b.id}>
                <a class="row-main" href={href} onClick={open(href)}>
                  <span class="row-title">{b.chapter || 'Chapter'}</span>
                  <span class="bookmark-quote">“{quote(b.snippet)}”</span>
                  {b.note && <span class="bookmark-note">{b.note}</span>}
                  <span class="row-meta"><span>{savedLabel(b.at)}</span></span>
                </a>
                <button type="button" class="icon-btn" aria-label="Edit note" onClick={() => setEditing(b)}>
                  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" stroke="currentColor" stroke-width="2" fill="none" stroke-linejoin="round" />
                  </svg>
                </button>
                <button type="button" class="icon-btn" aria-label="Delete bookmark" onClick={() => askRemove(b)}>
                  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
                  </svg>
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <div class="empty">
          <p class="empty-heading">No bookmarks yet</p>
          <p class="empty-text">While reading, press and hold a paragraph to bookmark it.</p>
        </div>
      )}
      {editing && (
        <ParagraphSheet
          text={editing.snippet.trim()}
          note={editing.note}
          bookmarked
          onSave={(n) => {
            setBookmarkNote(editing.id, n);
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </section>
  );
}
