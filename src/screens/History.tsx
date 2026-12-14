// History (step 3.4): stories and threads opened recently, newest first.
// Kept on the phone, so this page needs no internet.
import { clearHistory, removeVisit, useHistory, type Visit } from '../history/store';
import { placeHash, useReading } from '../reading/store';
import { chaptersHash, threadHash } from '../routes';
import { go } from '../navigate';
import { savedLabel } from '../ui/format';
import { TopBar } from '../components/TopBar';
import { confirm } from '../components/ConfirmSheet';

const open = (href: string) => (e: Event) => {
  e.preventDefault();
  go(href);
};

function VisitRow({ v }: { v: Visit }) {
  const { spot } = useReading(v.id);
  const href = v.story ? (spot ? placeHash(spot) : chaptersHash(v.id)) : threadHash(v.id, v.page);
  const where = v.story
    ? spot
      ? `${spot.pct >= 100 ? 'Read' : 'Continue'} · ${spot.chapter || 'chapter'}`
      : 'Chapter list'
    : `Page ${v.page}`;
  return (
    <li class="row history-row">
      <a class="row-main" href={href} onClick={open(href)}>
        <span class="row-title">{v.title || (v.story ? 'Story' : 'Thread')}</span>
        <span class="row-meta">
          <span class="history-kind">{v.story ? 'Story' : 'Thread'}</span>
          <span>{where}</span>
          <span>{savedLabel(v.at)}</span>
        </span>
      </a>
      <button type="button" class="icon-btn" aria-label={`Remove ${v.title || 'this'} from History`} onClick={() => removeVisit(v.id)}>
        ✕
      </button>
    </li>
  );
}

export function HistoryScreen() {
  const list = useHistory();
  return (
    <section class="page history-page">
      <TopBar title="History" over={list.length ? `${list.length} recent` : undefined} />
      {list.length ? (
        <>
          <ul class="list history-list">
            {list.map((v) => (
              <VisitRow key={v.key} v={v} />
            ))}
          </ul>
          <div class="saved-footer">
            <button
              type="button"
              class="btn danger"
              onClick={() =>
                confirm({
                  title: 'Clear history?',
                  text: 'The list empties. Reading spots, bookmarks, your Library and saved stories are kept.',
                  yes: 'Clear',
                  onYes: clearHistory,
                })
              }
            >
              Clear history
            </button>
          </div>
        </>
      ) : (
        <div class="empty">
          <p class="empty-heading">Your reading history</p>
          <p class="empty-text">Stories and threads you open show here, newest first.</p>
        </div>
      )}
    </section>
  );
}
