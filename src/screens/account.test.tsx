import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from '../app';
import { qqState } from '../testing/setup';
import { _testing } from '../qq/fetcher';
import { fixture } from '../testing/fixtures';

const heading = () => screen.getByRole('heading', { level: 1 }).textContent;

beforeEach(() => {
  location.hash = '#/account';
});
afterEach(cleanup);

describe('Account page (step 1.6)', () => {
  it('logged out: explains and offers Log in', async () => {
    render(<App />);
    expect(heading()).toBe('Account');
    await screen.findByText('Not logged in');
    expect(screen.getByRole('button', { name: 'Log in' })).toBeTruthy();
    expect(qqState.calls).toEqual(['https://forum.questionablequesting.com/']);
  });

  it('logged in: profile picture, name, join date, messages, Library and History links, Log out', async () => {
    qqState.loggedIn = true;
    render(<App />);
    await screen.findByText('Apr 27, 2014'); // made-up user's profile comes from the saved sample profile
    const pic = document.querySelector('img.profile-pic') as HTMLImageElement;
    expect(pic.src).toBe('https://forum.questionablequesting.com/data/avatars/l/1/1120.jpg?1459787004');
    expect(document.querySelectorAll('img').length).toBe(1); // one picture only
    expect(screen.getByText('437')).toBeTruthy();
    expect(qqState.calls).toContain('https://forum.questionablequesting.com/members/999999/');
    fireEvent.click(screen.getByRole('link', { name: /Library/ }));
    await waitFor(() => expect(heading()).toBe('Library'));
    history.back();
    await waitFor(() => expect(heading()).toBe('Account'));
    expect(await screen.findByRole('button', { name: 'Log out' })).toBeTruthy();
  });

  it('profile can not be loaded (offline): still shows the name and Log out', async () => {
    qqState.loggedIn = true;
    _testing({
      transport: async (u) => {
        if (u.includes('/members/')) throw new Error('offline');
        return { status: 200, url: u, body: fixture('index-member.html') };
      },
    });
    render(<App />);
    await screen.findByText('No connection');
    expect(screen.getByText('TestReader')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Log out' })).toBeTruthy();
  });

  it('Log out from the Account page asks first, then shows the logged-out page', async () => {
    qqState.loggedIn = true;
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'Log out' }));
    const box = await screen.findByRole('alertdialog');
    fireEvent.click(box.querySelector('.btn.primary')!);
    await screen.findByText('Not logged in');
  });
});
