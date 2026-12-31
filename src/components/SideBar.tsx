// Side bar: Search QQ, Settings, favourite forums and Log in / Log out. Opened with the menu button.
import { APP_VERSION } from '../version';
import { useEffect, useState } from 'preact/hooks';
import { closeOnBack } from '../backButton';
import { newFrom, useFollowed } from '../follow/store';
import { useCheckResults } from '../checks/store';
import { useFavourites } from '../favourites';
import { forumHash, searchHash, AUTHORS_HASH, LOG_HASH, SETTINGS_HASH } from '../routes';
import { go } from '../navigate';
import { useSession } from '../qq/session';
import { askLogOut, logIn } from '../auth';

const listeners = new Set<(open: boolean) => void>();
export function openSideBar(): void {
  for (const l of listeners) l(true);
}

export function SideBar() {
  const [open, setOpen] = useState(false);
  const favourites = useFavourites();
  const followed = useFollowed();
  const results = useCheckResults();
  const fresh = followed.filter((a) => newFrom(results, a.key)).length;
  const session = useSession();

  useEffect(() => {
    listeners.add(setOpen);
    return () => void listeners.delete(setOpen);
  }, []);
  useEffect(() => (open ? closeOnBack(() => setOpen(false)) : undefined), [open]);

  const close = () => setOpen(false);
  const pick = (fn: () => void) => () => {
    close();
    fn();
  };

  return (
    <div class={open ? 'sidebar-layer open' : 'sidebar-layer'} aria-hidden={!open}>
      <div class="sidebar-backdrop" onClick={close} />
      <aside class="sidebar" aria-label="Side menu" inert={!open}>
        <div class="sidebar-head">
          <span class="sidebar-app">QQ Reader</span>
          <button type="button" class="icon-btn" aria-label="Close side menu" onClick={close}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
            </svg>
          </button>
        </div>

        <ul class="sidebar-list">
          <li>
            <button type="button" class="sidebar-item" onClick={pick(() => go(searchHash()))}>
              <span class="sidebar-icon" aria-hidden="true">🔍</span>
              <span class="sidebar-item-text">Search QQ</span>
            </button>
          </li>
          <li>
            <button type="button" class="sidebar-item" onClick={pick(() => go(AUTHORS_HASH))}>
              <span class="sidebar-icon" aria-hidden="true">✍️</span>
              <span class="sidebar-item-text">Authors you follow</span>
              {fresh > 0 && <span class="badge new">{fresh} new</span>}
            </button>
          </li>
          <li>
            <button type="button" class="sidebar-item" onClick={pick(() => go(LOG_HASH))}>
              <span class="sidebar-icon" aria-hidden="true">📈</span>
              <span class="sidebar-item-text">Reading log</span>
            </button>
          </li>
          <li>
            <button type="button" class="sidebar-item" onClick={pick(() => go(SETTINGS_HASH))}>
              <span class="sidebar-icon" aria-hidden="true">⚙️</span>
              <span class="sidebar-item-text">Settings</span>
            </button>
          </li>
        </ul>

        <h2 class="sidebar-heading">Favourite forums</h2>
        {favourites.length ? (
          <ul class="sidebar-list">
            {favourites.map((f) => (
              <li key={f.id}>
                <button type="button" class="sidebar-item" onClick={pick(() => go(forumHash(f.id)))}>
                  <span class="star on" aria-hidden="true">★</span>
                  <span class="sidebar-item-text">{f.title}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p class="sidebar-hint">Tap ☆ next to a forum to add it here.</p>
        )}

        <div class="sidebar-foot">
          {session.loggedIn ? (
            <button type="button" class="sidebar-item" onClick={pick(() => askLogOut())}>
              <span class="sidebar-item-text">Log out{session.name ? ` (${session.name})` : ''}</span>
            </button>
          ) : (
            <button type="button" class="sidebar-item accent" onClick={pick(() => void logIn())}>
              <span class="sidebar-item-text">Log in</span>
            </button>
          )}
          <p class="app-version">Version {APP_VERSION}</p>
        </div>
      </aside>
    </div>
  );
}
