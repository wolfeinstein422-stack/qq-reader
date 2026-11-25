import { render } from 'preact';
import { App } from './app';
import { setupBackButton } from './backButton';
import './theme.css';

render(<App />, document.getElementById('app')!);
void setupBackButton();
