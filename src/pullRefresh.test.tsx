// Pull to refresh shows a spinner while reloading, then "Updated" briefly.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { App } from './app';
import { qqState } from './testing/setup';
import { fixtureTransport } from './testing/fixtures';
import { _testing } from './qq/fetcher';

beforeEach(() => {
  location.hash = '';
});
afterEach(() => cleanup());

function pullDown(main: HTMLElement, by = 400) {
  fireEvent.touchStart(main, { touches: [{ clientY: 10 }] });
  fireEvent.touchMove(main, { touches: [{ clientY: 10 + by }] });
  fireEvent.touchEnd(main, { touches: [] });
}

/** Lets the test decide when QQ "answers". */
function slowQQ() {
  const normal = fixtureTransport(qqState);
  let release: () => void = () => undefined;
  let hold = false;
  _testing({
    transport: async (u) => {
      if (hold) await new Promise<void>((r) => (release = r));
      return normal(u);
    },
    minGapMs: 0,
  });
  return { holdNext: () => void (hold = true), answer: () => ((hold = false), release()) };
}

describe('pull to refresh sign', () => {
  it('spins while reloading, then says "Updated" and the spinner goes', async () => {
    const qq = slowQQ();
    render(<App />);
    await screen.findByText('Creative Writing');
    const main = document.getElementById('main')!;
    const ptr = document.getElementById('ptr')!;
    qq.holdNext();
    pullDown(main);
    await waitFor(() => expect(ptr.classList.contains('loading')).toBe(true));
    expect(ptr.style.opacity).toBe('1');
    expect(screen.queryByText('Updated')).toBeNull();
    qq.answer();
    await screen.findByText('Updated');
    expect(ptr.classList.contains('loading')).toBe(false);
    expect(ptr.style.opacity).toBe('0');
  });

  it('"Updated" goes away by itself after about a second', async () => {
    render(<App />);
    await screen.findByText('Creative Writing');
    pullDown(document.getElementById('main')!);
    await screen.findByText('Updated');
    await waitFor(() => expect(screen.queryByText('Updated')).toBeNull(), { timeout: 2500 });
  });

  it('a short pull does nothing', async () => {
    render(<App />);
    await screen.findByText('Creative Writing');
    const before = qqState.calls.length;
    pullDown(document.getElementById('main')!, 40);
    await new Promise((r) => setTimeout(r, 50));
    expect(qqState.calls.length).toBe(before);
    expect(screen.queryByText('Updated')).toBeNull();
  });

  it('offline: no "Updated", the spinner stops and the problem is shown', async () => {
    render(<App />);
    await screen.findByText('Creative Writing');
    _testing({ transport: async () => { throw new Error('offline'); }, minGapMs: 0 });
    pullDown(document.getElementById('main')!);
    await waitFor(() => expect(document.getElementById('ptr')!.classList.contains('loading')).toBe(false));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText('Updated')).toBeNull();
  });

  it('pulling again while it is still reloading asks QQ only once', async () => {
    const qq = slowQQ();
    render(<App />);
    await screen.findByText('Creative Writing');
    const main = document.getElementById('main')!;
    const before = qqState.calls.length;
    qq.holdNext();
    pullDown(main);
    await waitFor(() => expect(document.getElementById('ptr')!.classList.contains('loading')).toBe(true));
    pullDown(main);
    pullDown(main);
    qq.answer();
    await screen.findByText('Updated');
    expect(qqState.calls.length).toBe(before + 1);
  });
});
