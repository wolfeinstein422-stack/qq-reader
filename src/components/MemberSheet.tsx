// Pop-up card for a member (tap a name): picture, a few facts, and a button to
// the full profile. Shown over the page by the app itself, so the page and the
// reading spot underneath don't move.
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { closeOnBack } from '../backButton';
import { getPage, type QQError } from '../qq/fetcher';
import { parseProfile, type Profile } from '../qq/member';
import { go } from '../navigate';
import { memberHash } from '../routes';
import { timeLabel } from '../ui/format';
import { useQQ } from '../useQQ';
import { Initials } from './Initials';
import { Loading, Problem } from './Status';

export interface Who {
  /** "name.123" from QQ's link. */
  id: string;
  name: string;
}

const listeners = new Set<(w: Who | null) => void>();
export function showMember(who: Who): void {
  for (const l of listeners) l(who);
}

/** A name that opens the card; plain text if QQ gave no link (guests, deleted members). */
export function MemberName({ id, name, class: cls = '', children }: { id?: string; name: string; class?: string; children?: ComponentChildren }) {
  if (!id) return <span class={cls}>{children ?? name}</span>;
  return (
    <button type="button" class={`who-btn ${cls}`} aria-haspopup="dialog" aria-label={children ? undefined : `${name}, show profile card`} onClick={() => showMember({ id, name })}>
      {children ?? name}
    </button>
  );
}

/** Picture, name and facts (used by the card and the full profile). */
export function ProfileHead({ p, name }: { p?: Profile; name: string }) {
  const shown = p?.name || name;
  return (
    <div class="profile">
      {p?.avatar ? (
        <img class="profile-pic" src={p.avatar} alt="" width={96} height={96} referrerpolicy="no-referrer" />
      ) : (
        <span class="profile-pic"><Initials name={shown || '?'} /></span>
      )}
      <div class="profile-name">{shown}</div>
      {p?.title && <div class="profile-title">{p.title}</div>}
      {p && (
        <dl class="profile-stats four">
          {p.joined && <div><dt>Joined</dt><dd>{p.joined.label}</dd></div>}
          {p.seen && <div><dt>Last seen</dt><dd>{timeLabel(p.seen)}</dd></div>}
          {p.messages && <div><dt>Messages</dt><dd>{p.messages}</dd></div>}
          {p.likes && <div><dt>Likes</dt><dd>{p.likes}</dd></div>}
        </dl>
      )}
    </div>
  );
}

/** QQ's "this member limits who may view their profile" gets its own words: logging in may not help. */
export function MemberProblem({ error, onRetry }: { error: QQError; onRetry: () => void }) {
  if (error.kind === 'noaccess' && /limits who/i.test(error.message)) {
    return (
      <div class="empty" role="alert">
        <p class="empty-heading">Private profile</p>
        <p class="empty-text">This member limits who can see their profile.</p>
      </div>
    );
  }
  return <Problem error={error} onRetry={onRetry} />;
}

export const loadProfile = async (id: string, fresh?: boolean) => parseProfile((await getPage(`/members/${id}/`, { fresh })).doc);

function Card({ who, close }: { who: Who; close: () => void }) {
  const { data, error, loading, reload } = useQQ((fresh) => loadProfile(who.id, fresh), [who.id]);
  useEffect(() => closeOnBack(close), []);
  return (
    <div class="sheet-layer">
      <div class="sheet-backdrop" onClick={close} />
      <div class="sheet member-sheet" role="dialog" aria-modal="true" aria-label={`Profile of ${who.name}`}>
        <ProfileHead p={data} name={who.name} />
        {loading && !data && <Loading />}
        {error && <MemberProblem error={error} onRetry={() => void reload(true)} />}
        <div class="para-actions">
          <button type="button" class="btn primary" onClick={() => { close(); go(memberHash(who.id)); }}>View full profile</button>
          <button type="button" class="btn" onClick={close}>Close</button>
        </div>
      </div>
    </div>
  );
}

export function MemberSheet() {
  const [who, setWho] = useState<Who | null>(null);
  useEffect(() => {
    const leave = () => setWho(null);
    listeners.add(setWho);
    window.addEventListener('hashchange', leave);
    return () => {
      listeners.delete(setWho);
      window.removeEventListener('hashchange', leave);
    };
  }, []);
  return who ? <Card key={who.id} who={who} close={() => setWho(null)} /> : null;
}
