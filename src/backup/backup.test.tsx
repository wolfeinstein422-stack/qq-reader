import { afterEach, beforeEach, describe as group, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from '../app';
import { setRestartForTest } from '../components/BackupCard';
import { addToLibrary, libraryEntries, setShelf } from '../library/store';
import { addBookmark, getBookmarks, getReading, saveSpot } from '../reading/store';
import { recordVisit, historyList } from '../history/store';
import { setPhoneForTest, toBase64 } from '../phone';
import { resetSettingsForTest, setSettings } from '../settings';
import { BACKUP_KEYS, backupName, BackupError, describe, makeBackup, readBackup, restoreBackup } from './backup';

const place = { thread: 'one.1', post: '11', group: 1, story: 'Story One', chapter: 'Ch 2', offset: 50, para: 40, snippet: 'Some words' };
function fill() {
  addToLibrary({ id: 'one.1', title: 'Story Öne 📖', author: 'A' });
  setShelf('one.1', 'reading', 'My note');
  saveSpot({ ...place, pct: 30 });
  addBookmark(place, 'funny');
  recordVisit({ id: 'one.1', title: 'Story One', story: true });
  setSettings({ size: 22 });
}
const fromBase64 = (b: string) => new TextDecoder().decode(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)));

beforeEach(() => {
  resetSettingsForTest();
  location.hash = '';
});
afterEach(() => {
  cleanup();
  setPhoneForTest(null);
  vi.restoreAllMocks();
});

group('Backup file', () => {
  it('everything comes back on an empty app, and what was there before is replaced', () => {
    fill();
    const text = makeBackup(1_800_000_000_000);
    localStorage.clear();
    addToLibrary({ id: 'other.9', title: 'Other' });
    const b = readBackup(text);
    expect(b.at).toBe(1_800_000_000_000);
    expect(describe(b)).toBe('1 Library story, 1 reading spot, 1 bookmark, 1 in history');
    restoreBackup(b);
    expect(libraryEntries()).toMatchObject([{ id: 'one.1', title: 'Story Öne 📖', shelf: 'reading', note: 'My note' }]);
    expect(getReading('one.1').spot).toMatchObject({ offset: 50, pct: 30 });
    expect(getBookmarks('one.1')).toMatchObject([{ note: 'funny' }]);
    expect(historyList()).toHaveLength(1);
    expect(JSON.parse(localStorage.getItem('qq.settings')!).size).toBe(22);
  });

  it('never holds anything not on the list, nor lets it in from a file', () => {
    fill();
    localStorage.setItem('qq.offline', '[{"secret":1}]');
    localStorage.setItem('session', '"made-up-login"');
    expect(makeBackup()).not.toMatch(/secret|made-up-login/);
    const b = JSON.parse(makeBackup());
    b.data['qq.offline'] = '[]';
    b.data.session = '"x"';
    restoreBackup(readBackup(JSON.stringify(b)));
    expect(localStorage.getItem('qq.offline')).toBe('[{"secret":1}]');
    expect(localStorage.getItem('session')).toBe('"made-up-login"');
    expect(BACKUP_KEYS).not.toContain('qq.offline');
  });

  it('wrong, damaged, empty and newer files are refused with nothing changed', () => {
    fill();
    const good = JSON.parse(makeBackup());
    const before = makeBackup(1);
    const bad = ['', 'hello', '[]', 'null', '{"app":"other","data":{}}', makeBackup().slice(0, 200), JSON.stringify({ ...good, format: 99 }), JSON.stringify({ ...good, data: {} }), JSON.stringify({ ...good, data: { 'qq.library': '[broken' } }), JSON.stringify({ ...good, data: { 'qq.library': 5 } })];
    for (const x of bad) expect(() => readBackup(x), x.slice(0, 40)).toThrow(BackupError);
    expect(makeBackup(1)).toBe(before);
  });

  it('a full phone puts the old data back', () => {
    fill();
    const b = readBackup(makeBackup());
    b.data['qq.history'] = '["BIG"]';
    const before = makeBackup(1);
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k: string, v: string) {
      if (v.includes('BIG')) throw new DOMException('full', 'QuotaExceededError');
      real.call(this, k, v);
    });
    expect(() => restoreBackup(b)).toThrow(/enough room/);
    expect(makeBackup(1)).toBe(before);
  });

  it('Settings: back up, then restore after a question; backing out changes nothing', async () => {
    fill();
    let file = '';
    let name = '';
    let pick = true;
    const restart = vi.fn();
    setRestartForTest(restart);
    setPhoneForTest({ native: true, saveFile: async (o) => ((file = fromBase64(o.base64)), (name = o.name), pick), openFile: async () => (pick ? file : null) });
    location.hash = '#/settings';
    render(<App />);
    pick = false;
    fireEvent.click(screen.getByRole('button', { name: 'Back up now' }));
    await waitFor(() => expect(file).not.toBe(''));
    expect(screen.getByText('No backup yet.')).toBeTruthy();
    pick = true;
    fireEvent.click(await screen.findByRole('button', { name: 'Back up now' }));
    await screen.findByText(/Last backup:/);
    expect(name).toBe(backupName());
    localStorage.removeItem('qq.library');
    fireEvent.click(screen.getByRole('button', { name: 'Restore…' }));
    await screen.findByRole('alertdialog');
    expect(libraryEntries()).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Restore' }));
    expect(libraryEntries()).toHaveLength(1);
    expect(restart).toHaveBeenCalledOnce();
    file = 'a holiday photo';
    fireEvent.click(screen.getByRole('button', { name: 'Restore…' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Nothing was changed');
  });

  it('big text survives the trip to the phone', () => {
    const big = 'é📖x'.repeat(50_000);
    expect(fromBase64(toBase64(big))).toBe(big);
  });
});
