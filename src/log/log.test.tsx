import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/preact';
import { App } from '../app';
import { addToLibrary, setShelf } from '../library/store';
import { markDone } from '../reading/store';
import { dayKey, IDLE_MS, logTime, readLog, timeRead, useReadingLog, weeks } from './store';

beforeEach(() => (location.hash = ''));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const Reading = ({ on }: { on: boolean }) => (useReadingLog(on), null);

it('counts time only while reading and touched, and each finished chapter once', async () => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 10) });
  const r = render(<Reading on />);
  await vi.advanceTimersByTimeAsync(60_000);
  expect(readLog()['2026-12-30']!.s).toBe(60);
  await vi.advanceTimersByTimeAsync(20 * 60_000); // put down: stops by itself
  const idle = readLog()['2026-12-30']!.s;
  expect(idle).toBeLessThanOrEqual(IDLE_MS / 1000);
  window.dispatchEvent(new Event('touchstart'));
  await vi.advanceTimersByTimeAsync(30_000);
  expect(readLog()['2026-12-30']!.s).toBe(idle + 30);
  markDone('one.1', '11');
  markDone('one.1', '11');
  markDone('one.1', '12');
  expect(readLog()['2026-12-30']).toMatchObject({ c: 2, k: ['1'] });
  r.rerender(<Reading on={false} />);
  await vi.advanceTimersByTimeAsync(60_000);
  const after = readLog()['2026-12-30']!.s;
  await vi.advanceTimersByTimeAsync(60_000);
  expect(readLog()['2026-12-30']!.s).toBe(after);
});

it('weeks run Monday to Sunday, across New Year; damaged data is ignored', () => {
  const day = (s: number, ...k: string[]) => ({ s, c: k.length, k });
  const log = { '2026-12-28': day(600, '1'), '2027-01-03': day(60, '1', '2'), '2026-12-27': day(120, '3') };
  const [now, last] = weeks(log, 2, new Date(2027, 0, 3));
  expect(now).toMatchObject({ secs: 660, chapters: 3, stories: 2, days: [600, 0, 0, 0, 0, 0, 60] });
  expect(dayKey(now!.from)).toBe('2026-12-28');
  expect(last).toMatchObject({ secs: 120, chapters: 1 });
  expect([timeRead(0), timeRead(3540), timeRead(3600), timeRead(19_200)]).toEqual(['0 min', '59 min', '1 h', '5 h 20 min']);
  localStorage.setItem('qq.log', '{"2026-12-28":{"s":"x","c":-4},"bad":{"s":5},"2026-12-29":null}');
  expect(readLog()).toEqual({ '2026-12-28': { s: 0, c: 0, k: [] } });
});

it('the page shows this week and finished stories', () => {
  logTime(5400);
  addToLibrary({ id: 'one.1', title: 'Small Hours', author: 'W' });
  setShelf('one.1', 'finished', '');
  location.hash = '#/log';
  render(<App />);
  expect(screen.getByText('1 h 30 min')).toBeTruthy();
  expect(screen.getByRole('link', { name: /Small Hours/ })).toBeTruthy();
});
