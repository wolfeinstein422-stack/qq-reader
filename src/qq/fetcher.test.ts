import { describe, expect, it } from 'vitest';
import { _testing, clearPageCache, getPage, QQError } from './fetcher';
import { getSession } from './session';
import { fixture } from '../testing/fixtures';

const ok = (url: string) => ({ status: 200, url, body: fixture('index-guest.html') });

describe('getting QQ pages politely', () => {
  it('waits about a second between requests, one at a time', async () => {
    let t = 0;
    const starts: number[] = [];
    _testing({
      transport: async (u) => { starts.push(t); return ok(u); },
      minGapMs: 1000,
      now: () => t,
      sleep: async (ms) => { t += ms; },
    });
    await Promise.all([getPage('/forums/a.1/'), getPage('/forums/b.2/'), getPage('/forums/c.3/')]);
    expect(starts).toEqual([0, 1000, 2000]);
  });

  it('reuses a page seen in the last few minutes, unless asked for a fresh copy', async () => {
    let calls = 0;
    let t = 0;
    _testing({ transport: async (u) => { calls++; return ok(u); }, minGapMs: 0, now: () => t });
    await getPage('/');
    await getPage('/');
    expect(calls).toBe(1);
    await getPage('/', { fresh: true });
    expect(calls).toBe(2);
    t += 6 * 60 * 1000; // older than 5 minutes
    await getPage('/');
    expect(calls).toBe(3);
    clearPageCache();
    await getPage('/');
    expect(calls).toBe(4);
  });

  it('asks only once when two screens want the same page at the same time', async () => {
    let calls = 0;
    _testing({ transport: async (u) => { calls++; return ok(u); }, minGapMs: 0 });
    await Promise.all([getPage('/'), getPage('/')]);
    expect(calls).toBe(1);
  });

  it('refuses addresses that are not on QQ', async () => {
    let calls = 0;
    _testing({ transport: async (u) => { calls++; return ok(u); }, minGapMs: 0 });
    await expect(getPage('https://evil.example/')).rejects.toMatchObject({ kind: 'bad' });
    expect(calls).toBe(0);
  });

  it('explains problems in plain words: offline, not found, members only', async () => {
    _testing({ transport: async () => { throw new Error('network down'); }, minGapMs: 0 });
    await expect(getPage('/')).rejects.toMatchObject({ kind: 'offline' });
    _testing({ transport: async (u) => ({ status: 0, url: u, body: '' }), minGapMs: 0 });
    await expect(getPage('/')).rejects.toBeInstanceOf(QQError);
    _testing({ transport: async (u) => ({ status: 404, url: u, body: '<html id="XF" data-template="error"><div class="blockMessage">Not here.</div></html>' }), minGapMs: 0 });
    await expect(getPage('/threads/x.1/')).rejects.toMatchObject({ kind: 'notfound', message: 'Not here.' });
    _testing({ transport: async (u) => ({ status: 403, url: u, body: '<html id="XF" data-template="login" data-logged-in="false"></html>' }), minGapMs: 0 });
    await expect(getPage('/forums/nsfw.9/')).rejects.toMatchObject({ kind: 'noaccess' });
    _testing({ transport: async (u) => ({ status: 503, url: u, body: 'busy' }), minGapMs: 0 });
    await expect(getPage('/')).rejects.toMatchObject({ kind: 'server' });
  });

  it('does not keep error pages as saved copies', async () => {
    let calls = 0;
    _testing({ transport: async (u) => { calls++; return { status: 404, url: u, body: '<html id="XF" data-template="error"></html>' }; }, minGapMs: 0 });
    await expect(getPage('/x')).rejects.toBeDefined();
    await expect(getPage('/x')).rejects.toBeDefined();
    expect(calls).toBe(2);
  });

  it('notices from any page whether the owner is logged in', async () => {
    _testing({ transport: async (u) => ({ status: 200, url: u, body: fixture('index-member.html') }), minGapMs: 0 });
    await getPage('/');
    expect(getSession()).toMatchObject({ known: true, loggedIn: true, name: 'TestReader', userId: '999999' });
    _testing({ transport: async (u) => ok(u), minGapMs: 0 });
    await getPage('/', { fresh: true });
    expect(getSession()).toMatchObject({ known: true, loggedIn: false });
    expect(getSession().name).toBeUndefined();
  });
});
