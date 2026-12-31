import { autoSaveNew } from './offline/autoSave';
import { openLaunchRoute, refreshResults, startChecks, useCheckResults } from './checks/store';
import { onAppResume } from './checks/resume';
import { useEffect, useState } from 'preact/hooks';
import { BottomNav } from './components/BottomNav';
import { SideBar } from './components/SideBar';
import { ConfirmSheet } from './components/ConfirmSheet';
import { MemberSheet } from './components/MemberSheet';
import { Toast } from './components/Toast';
import { ForumsScreen } from './screens/Forums';
import { ForumScreen } from './screens/Forum';
import { ThreadScreen } from './screens/Thread';
import { SearchScreen } from './screens/Search';
import { ChaptersScreen } from './screens/Chapters';
import { ReaderScreen } from './screens/Reader';
import { ReaderModeScreen } from './screens/ReaderMode';
import { BookmarksScreen } from './screens/Bookmarks';
import { LibraryScreen } from './screens/Library';
import { HistoryScreen } from './screens/History';
import { AccountScreen } from './screens/Account';
import { WatchedScreen } from './screens/Watched';
import { MemberScreen } from './screens/Member';
import { StorySearchScreen } from './screens/StorySearch';
import { AuthorsScreen } from './screens/Authors';
import { LogScreen } from './screens/Log';
import { useReadingLog } from './log/store';
import { useVolumeButtons } from './volumeButtons';
import { SettingsScreen } from './screens/Settings';
import { hashForTab, type TabId } from './tabs';
import { parseRoute, tabForRoute, type Route } from './routes';
import { go, saveScroll } from './navigate';
import { useSetting } from './settings';
import { useKeepAwake } from './keepAwake';
import { isReading, useBars, useTapForBars } from './readingBars';

const TAB_SCREENS: Record<TabId, () => preact.JSX.Element> = {
  forums: ForumsScreen,
  library: LibraryScreen,
  history: HistoryScreen,
  account: AccountScreen,
};

function Screen({ route }: { route: Route }) {
  switch (route.kind) {
    case 'forum':
      return <ForumScreen id={route.id} page={route.page} />;
    case 'thread':
    case 'post':
      return <ThreadScreen route={route} />;
    case 'tag':
      return <ForumScreen id={route.id} page={route.page} tag={route.tag} extra={route.f} />;
    case 'search':
      return <SearchScreen route={route} />;
    case 'chapters':
      return <ChaptersScreen route={route} />;
    case 'read':
      return route.flow ? <ReaderModeScreen route={route} /> : <ReaderScreen route={route} />;
    case 'bookmarks':
      return <BookmarksScreen route={route} />;
    case 'storysearch':
      return <StorySearchScreen route={route} />;
    case 'authors':
      return <AuthorsScreen />;
    case 'log':
      return <LogScreen />;
    case 'settings':
      return <SettingsScreen />;
    case 'member':
      return <MemberScreen route={route} />;
    case 'watched':
      return <WatchedScreen page={route.page} />;
    default: {
      const S = TAB_SCREENS[route.tab];
      return <S />;
    }
  }
}

export function App() {
  const [hash, setHash] = useState(() => location.hash);

  // New chapters found: saved by themselves for the stories chosen.
  const results = useCheckResults();
  useEffect(() => void autoSaveNew(results), [results]);

  // Background checks (step 3.5): send choices, fetch what was found, follow a tapped notification.
  useEffect(() => {
    const off = startChecks();
    const resume = onAppResume(() => {
      void refreshResults();
      void openLaunchRoute();
    });
    return () => {
      off();
      resume();
    };
  }, []);

  // Keep the page in step with the address, so the phone's Back button works.
  useEffect(() => {
    const onHash = (e: HashChangeEvent) => {
      const old = new URL(e.oldURL || location.href).hash;
      saveScroll(old);
      setHash(location.hash);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const route = parseRoute(hash);
  const tab = tabForRoute(route);
  const reading = isReading(route);
  const alwaysMenu = useSetting('alwaysMenu');
  const bars = useBars();
  useTapForBars(() => document.getElementById('main'), reading, hash);
  useKeepAwake(reading);
  useReadingLog(reading);
  useVolumeButtons(reading);
  const showNav = !reading || alwaysMenu || bars;

  const select = (next: TabId) => {
    // Tapping the open section's button again: back to its top (or its first page).
    if (route.kind === 'tab' && next === tab) {
      document.getElementById('main')?.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    go(hashForTab(next));
  };

  return (
    <div class={`app${reading ? ' reading' : ''}${reading && bars ? ' bars-shown' : ''}`}>
      <div id="ptr" class="ptr" aria-hidden="true">↓</div>
      <main id="main" class="screen" key={hash}>
        <Screen route={route} />
      </main>
      {showNav && <BottomNav current={tab} onSelect={select} />}
      <SideBar />
      <MemberSheet />
      <ConfirmSheet />
      <Toast />
    </div>
  );
}
