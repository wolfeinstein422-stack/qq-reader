import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from './app';
import { TABS, tabFromHash } from './tabs';

const heading = () => screen.getByRole('heading', { level: 1 }).textContent;
const menuButton = (label: string) => screen.getByRole('button', { name: label });
const activeButtons = () =>
  screen.getAllByRole('button').filter((b) => b.getAttribute('aria-current') === 'page');

beforeEach(() => {
  location.hash = '';
});
afterEach(cleanup);

describe('App shell', () => {
  it('opens on Forums with the four menu buttons', () => {
    render(<App />);
    expect(heading()).toBe('Forums');
    const nav = screen.getByRole('navigation', { name: 'Main menu' });
    expect(nav.querySelectorAll('button')).toHaveLength(4);
    expect(activeButtons().map((b) => b.dataset.tab)).toEqual(['forums']);
  });

  it('each menu button opens its own page and is the only one highlighted', async () => {
    render(<App />);
    for (const t of TABS) {
      fireEvent.click(menuButton(t.label));
      await waitFor(() => expect(heading()).toBe(t.label));
      expect(tabFromHash(location.hash)).toBe(t.id);
      expect(activeButtons().map((b) => b.dataset.tab)).toEqual([t.id]);
    }
  });

  it('follows the Back button (address changes)', async () => {
    render(<App />);
    fireEvent.click(menuButton('Library'));
    await waitFor(() => expect(heading()).toBe('Library'));
    location.hash = '#/forums';
    await waitFor(() => expect(heading()).toBe('Forums'));
  });

  it('opens straight to a page from its address, and unknown addresses go to Forums', async () => {
    location.hash = '#/account';
    const { unmount } = render(<App />);
    expect(heading()).toBe('Account');
    unmount();
    location.hash = '#/does-not-exist';
    render(<App />);
    expect(heading()).toBe('Forums');
  });

  it('tapping the current button again keeps the page and does not crash', () => {
    render(<App />);
    fireEvent.click(menuButton('Forums'));
    fireEvent.click(menuButton('Forums'));
    expect(heading()).toBe('Forums');
  });

  it('survives many fast taps', async () => {
    render(<App />);
    for (let i = 0; i < 200; i++) fireEvent.click(menuButton(TABS[i % 4]!.label));
    await waitFor(() => expect(heading()).toBe('Account'));
    expect(activeButtons()).toHaveLength(1);
  });
});
