// Library tab: "My stories" (the app's list) or "Watched threads" (from QQ).
import { watchedHash } from '../routes';
import { go } from '../navigate';

export function LibrarySwitch({ on }: { on: 'stories' | 'watched' }) {
  const link = (which: 'stories' | 'watched', label: string, href: string) => (
    <a
      class={`chip${on === which ? ' on' : ''}`}
      href={href}
      aria-current={on === which ? 'page' : undefined}
      onClick={(e) => {
        e.preventDefault();
        if (on !== which) go(href);
      }}
    >
      {label}
    </a>
  );
  return (
    <nav class="chips group-chips library-switch" aria-label="Library">
      {link('stories', 'My stories', '#/library')}
      {link('watched', 'Watched threads', watchedHash())}
    </nav>
  );
}
