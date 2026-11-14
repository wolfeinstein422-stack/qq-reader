import { useEffect, useState } from 'preact/hooks';
import { BottomNav } from './components/BottomNav';
import { ForumsScreen } from './screens/Forums';
import { LibraryScreen } from './screens/Library';
import { HistoryScreen } from './screens/History';
import { AccountScreen } from './screens/Account';
import { hashForTab, tabFromHash, type TabId } from './tabs';

const SCREENS: Record<TabId, () => preact.JSX.Element> = {
  forums: ForumsScreen,
  library: LibraryScreen,
  history: HistoryScreen,
  account: AccountScreen,
};

export function App() {
  const [tab, setTab] = useState<TabId>(() => tabFromHash(location.hash));

  // Keep the tab in step with the address, so the phone's Back button works.
  useEffect(() => {
    const onHash = () => setTab(tabFromHash(location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const select = (next: TabId) => {
    if (next === tab) {
      document.getElementById('main')?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    location.hash = hashForTab(next);
  };

  const Screen = SCREENS[tab];
  return (
    <div class="app">
      <main id="main" class="screen" key={tab}>
        <Screen />
      </main>
      <BottomNav current={tab} onSelect={select} />
    </div>
  );
}
