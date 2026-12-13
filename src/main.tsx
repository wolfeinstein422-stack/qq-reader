import { render } from 'preact';
import { App } from './app';
import { setupBackButton } from './backButton';
import { applySettings } from './settings';
import './theme.css';

// Practice build for the crash check only (see practice.ts); left out of the real app.
if (import.meta.env.VITE_PRACTICE === '1') (await import('./practice')).startPractice();

applySettings();
render(<App />, document.getElementById('app')!);
void setupBackButton();
