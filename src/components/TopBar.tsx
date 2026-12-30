import type { ComponentChildren } from 'preact';
import { openSideBar } from './SideBar';

interface Props {
  title: ComponentChildren;
  /** Small line above the title, e.g. the forum a thread is in. */
  over?: ComponentChildren;
  actions?: ComponentChildren;
}

/** Page header: side-menu button, page title, optional buttons on the right. */
export function TopBar({ title, over, actions }: Props) {
  return (
    <header class="topbar">
      <button type="button" class="icon-btn menu-btn" aria-label="Open side menu" onClick={openSideBar}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
        </svg>
      </button>
      <div class="topbar-titles">
        {over && <div class="topbar-over">{over}</div>}
        <h1 class="page-title">{title}</h1>
      </div>
      {actions && <div class="topbar-actions">{actions}</div>}
    </header>
  );
}
