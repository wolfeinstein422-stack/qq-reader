import { render } from 'preact';
import { App } from './app';
import { setupBackButton } from './backButton';
import { applySettings } from './settings';
import { useSavedPages } from './qq/fetcher';
import { resumeOnStart, resumeWhenOnline, savedPagesHooks } from './offline/save';
import './theme.css';

// Practice build for the crash check only (see practice.ts); left out of the real app.
if (import.meta.env.VITE_PRACTICE === '1') (await import('./practice')).startPractice();

applySettings();
// Stories saved for offline reading (step 2.5).
useSavedPages(savedPagesHooks());
void resumeOnStart();
resumeWhenOnline();
render(<App />, document.getElementById('app')!);
void setupBackButton();
