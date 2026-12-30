import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { App } from '../app';
import { handleBack } from '../backButton';
import { parseAbout } from '../qq/member';
import { _testing } from '../qq/fetcher';
import { fixtureTransport } from '../testing/fixtures';
import { qqState } from '../testing/setup';

const QQ = 'https://forum.questionablequesting.com';
const THREAD = '#/threads/reaching-for-home-exalted-si-halo.41752/page-1';
beforeEach(() => {
  location.hash = '';
});
afterEach(cleanup);

describe('Member profiles', () => {
  it('tap a name on a post: card with facts; Back closes it; the button opens the full profile', async () => {
    location.hash = THREAD;
    render(<App />);
    const name = (await screen.findAllByRole('button', { name: /^Yzarc/ }))[0]!;
    fireEvent.click(name);
    let card = await screen.findByRole('dialog');
    await within(card).findByText('The Spark of Madness');
    for (const t of ['Apr 27, 2014', '437', '1,295']) expect(within(card).getByText(t)).toBeTruthy();
    expect(qqState.calls.at(-1)).toBe(`${QQ}/members/yzarc.1120/`);
    handleBack(true, { back: () => { throw new Error('left the page'); }, minimize: () => undefined });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(location.hash).toBe(THREAD);

    fireEvent.click(name);
    card = await screen.findByRole('dialog');
    fireEvent.click(within(card).getByRole('button', { name: 'View full profile' }));
    await waitFor(() => expect(location.hash).toBe('#/members/yzarc.1120'));
    await screen.findByText('1,295');
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('link', { name: /Stories and threads/ }));
    await screen.findByText(/The Long Road/);
    expect(qqState.calls.at(-1)).toBe(`${QQ}/search/member?user_id=1120&content=thread`);
  });

  it('a private profile says so, and nothing crashes', async () => {
    const normal = fixtureTransport(qqState);
    _testing({ transport: async (u) => u.includes('/members/')
      ? { status: 403, url: u, body: '<html id="XF" data-template="error"><body><div class="blockMessage">This member limits who may view their full profile.</div></body></html>' }
      : normal(u) });
    location.hash = '#/members/shy.5';
    render(<App />);
    await screen.findByText('Private profile');
  });

  it('About: words and facts, cleaned; follower lists left out; empty page is fine', () => {
    const doc = new DOMParser().parseFromString(`<ul class="block-body">
      <li class="block-row"><div class="bbWrapper">I write <b>things</b>.<script>alert(1)</script></div><dl><dt>Location</dt><dd>The moon</dd></dl></li>
      <li class="block-row"><h4 class="block-textHeader">Following</h4><dl><dt>x</dt><dd>y</dd></dl></li></ul>`, 'text/html');
    const parts = parseAbout(doc);
    expect(parts.length).toBe(1);
    expect(parts[0]!.facts).toEqual([{ label: 'Location', value: ['The moon'] }]);
    expect(JSON.stringify(parts)).not.toContain('alert');
    expect(parseAbout(new DOMParser().parseFromString('<p>x</p>', 'text/html'))).toEqual([]);
  });
});
