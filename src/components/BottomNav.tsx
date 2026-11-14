import { TABS, type TabId } from '../tabs';
import { TabIcon } from './TabIcon';

interface Props {
  current: TabId;
  onSelect: (tab: TabId) => void;
}

export function BottomNav({ current, onSelect }: Props) {
  return (
    <nav class="bottom-nav" aria-label="Main menu">
      {TABS.map((t) => {
        const active = t.id === current;
        return (
          <button
            type="button"
            key={t.id}
            class={active ? 'nav-btn active' : 'nav-btn'}
            aria-current={active ? 'page' : undefined}
            data-tab={t.id}
            onClick={() => onSelect(t.id)}
          >
            <TabIcon tab={t.id} />
            <span class="nav-label">{t.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
