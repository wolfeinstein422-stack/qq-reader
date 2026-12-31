// Reading log (side bar): this week by day, the weeks before, and the stories
// on the Finished shelf.
import { timeRead, useLog, weeks } from '../log/store';
import { useLibrary } from '../library/store';
import { chaptersHash } from '../routes';
import { go } from '../navigate';
import { TopBar } from '../components/TopBar';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKS = 12;
const date = (d: Date) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

export function LogScreen() {
  const [now, ...before] = weeks(useLog(), WEEKS);
  const finished = useLibrary().filter((e) => !e.out && e.shelf === 'finished').sort((a, b) => (b.shelfAt ?? 0) - (a.shelfAt ?? 0));
  const top = Math.max(...now!.days, 60);
  const past = before.filter((w) => w.secs || w.chapters);
  return (
    <section class="page log-page">
      <TopBar title="Reading log" />
      <div class="set-card">
        <span class="set-label">This week</span>
        <p class="log-total">{timeRead(now!.secs)}</p>
        <p class="set-hint">{many(now!.chapters, 'chapter')} finished{now!.stories ? ` in ${many(now!.stories, 'story', 'stories')}` : ''}</p>
        <ul class="log-bars">
          {now!.days.map((s, i) => (
            <li key={DAYS[i]} aria-label={`${DAYS[i]}: ${timeRead(s)}`}>
              <span class="log-bar" style={{ height: `${s ? Math.max(4, Math.round((s / top) * 96)) : 1}px` }} />
              <span aria-hidden="true">{DAYS[i]}</span>
            </li>
          ))}
        </ul>
      </div>
      {past.length > 0 && (
        <>
          <h2 class="set-heading">Weeks before</h2>
          <ul class="list">
            {past.map((w) => (
              <li class="row log-row" key={+w.from}>
                <span class="row-title">{date(w.from)} to {date(w.to)}</span>
                <span class="row-meta"><span>{timeRead(w.secs)} · {many(w.chapters, 'chapter')}</span></span>
              </li>
            ))}
          </ul>
        </>
      )}
      <h2 class="set-heading">Finished stories</h2>
      {finished.length ? (
        <ul class="list">
          {finished.map((e) => (
            <li class="row" key={e.key}>
              <a class="row-main" href={chaptersHash(e.id)} onClick={(ev) => { ev.preventDefault(); go(chaptersHash(e.id)); }}>
                <span class="row-title">{e.title || 'Story'}</span>
                <span class="row-meta"><span>{e.author ? `by ${e.author}` : ''}{e.shelfAt ? ` · ${date(new Date(e.shelfAt))}` : ''}</span></span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p class="set-hint">Stories you put on the Finished shelf in your Library show here.</p>
      )}
      <p class="set-hint log-note">Counted since this version, on this phone only. Time stops counting 3 minutes after your last touch.</p>
    </section>
  );
}
