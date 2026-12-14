import { render } from 'preact';
import { App } from './app';
import { setupBackButton } from './backButton';
import { applySettings } from './settings';
import { Capacitor } from '@capacitor/core';
import { useSavedPages } from './qq/fetcher';
import { getSaver } from './offline/native';
import { useListFile } from './offline/store';
import { resumeOnStart, resumeWhenOnline, savedPagesHooks } from './offline/save';
import './theme.css';

// Practice build for the crash check only (see practice.ts); left out of the real app.
if (import.meta.env.VITE_PRACTICE === '1') (await import('./practice')).startPractice();

applySettings();
// Stories saved for offline reading (step 2.5). On the phone their list is a file.
if (Capacitor.isNativePlatform()) {
  const sv = getSaver();
  await useListFile({ read: () => sv.readText('index.json'), write: (t) => sv.writeText('index.json', t) });
}
useSavedPages(savedPagesHooks());
void resumeOnStart();
resumeWhenOnline();
render(<App />, document.getElementById('app')!);
void setupBackButton();
