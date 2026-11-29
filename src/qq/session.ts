// Whether the owner is logged in to QQ, as last seen on a QQ page.
// Only the name, user number and QQ's page token are kept, in memory only.
// The real login (QQ's cookie) stays inside Android's own web storage.
import { useEffect, useState } from 'preact/hooks';

export interface Session {
  /** True once any QQ page has been read, so we know the answer. */
  known: boolean;
  loggedIn: boolean;
  userId?: string;
  name?: string;
  /** QQ's per-visit token, needed only for the Log out link. */
  csrf?: string;
}

let current: Session = { known: false, loggedIn: false };
// Goes up each time the owner logs in or out (not when we first find out).
let loginChanges = 0;
const listeners = new Set<(s: Session) => void>();

export function getSession(): Session {
  return current;
}

export function setSession(next: Session): void {
  const same =
    next.known === current.known &&
    next.loggedIn === current.loggedIn &&
    next.userId === current.userId &&
    next.name === current.name &&
    next.csrf === current.csrf;
  if (current.known && next.known && current.loggedIn !== next.loggedIn) loginChanges++;
  current = next;
  if (!same) for (const l of listeners) l(current);
}

export function onSession(fn: (s: Session) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function useSession(): Session {
  const [s, set] = useState(current);
  useEffect(() => {
    set(current);
    return onSession(set);
  }, []);
  return s;
}

/** A number that changes only when the owner logs in or out: screens reload then. */
export function useLoginChanges(): number {
  return useSession() && loginChanges;
}

/** Reads the login state from any QQ page. */
export function sessionFromDoc(doc: Document): Session {
  const html = doc.documentElement;
  const loggedIn = html.getAttribute('data-logged-in') === 'true';
  const csrf = html.getAttribute('data-csrf') ?? undefined;
  if (!loggedIn) return { known: true, loggedIn: false, csrf };
  const link = doc.querySelector('.p-navgroup-link--user');
  const userId = link?.querySelector('[data-user-id]')?.getAttribute('data-user-id') ?? undefined;
  const name =
    link?.querySelector('.p-navgroup-linkText')?.textContent?.trim() ||
    link?.getAttribute('title')?.trim() ||
    undefined;
  return { known: true, loggedIn: true, userId: userId && /^\d+$/.test(userId) ? userId : undefined, name, csrf };
}
