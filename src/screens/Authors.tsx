// Authors the owner follows (side bar), with a badge when the background
// check found something new by them.
import { follow, MAX_FOLLOWED, newFrom, unfollow, useFollowed } from '../follow/store';
import { useCheckResults, useCheckSettings } from '../checks/store';
import { storyKey } from '../reading/store';
import { memberHash } from '../routes';
import { go } from '../navigate';
import { showNote } from '../auth';
import { TopBar } from '../components/TopBar';

export function FollowButton({ id, name }: { id: string; name: string }) {
  const on = useFollowed().some((a) => a.key === storyKey(id));
  const checks = useCheckSettings().on;
  const tap = () => {
    if (on) return unfollow(id);
    if (!follow(id, name)) return showNote(`You can follow up to ${MAX_FOLLOWED} authors`, 3000);
    showNote(checks ? `You'll get an alert when ${name} starts something new` : 'Followed. For alerts, turn on background checks in Settings.', 3500);
  };
  return (
    <button type="button" class={on ? 'btn small' : 'btn small primary'} aria-pressed={on} onClick={tap}>
      {on ? '✓ Following' : '+ Follow'}
    </button>
  );
}

export function AuthorsScreen() {
  const list = useFollowed();
  const results = useCheckResults();
  const checks = useCheckSettings().on;
  return (
    <section class="page">
      <TopBar title="Authors you follow" />
      {!checks && list.length > 0 && <p class="set-hint">New stories are found by background checks. Turn them on in Settings.</p>}
      {list.length ? (
        <ul class="list">
          {list.map((a) => {
            const n = newFrom(results, a.key);
            const href = memberHash(a.id, 'threads');
            const latest = results.authors?.[a.key]?.latest;
            return (
              <li class="row" key={a.key}>
                <a class="row-main" href={href} onClick={(e) => { e.preventDefault(); go(href); }}>
                  <span class="row-title">
                    {n > 0 && <span class="badge new">{n} new</span>}
                    {a.name || 'Member'}
                  </span>
                  <span class="row-meta"><span>{n > 0 && latest ? latest : 'Nothing new'}</span></span>
                </a>
                <button type="button" class="icon-btn" aria-label={`Stop following ${a.name}`} onClick={() => unfollow(a.id)}>✕</button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div class="empty">
          <p class="empty-heading">Nobody yet</p>
          <p class="empty-text">Tap an author's name, open their full profile, then tap “+ Follow”. QQ and the author aren't told.</p>
        </div>
      )}
    </section>
  );
}
