import { describe, expect, it, vi } from 'vitest';
import { handleBack, setupBackButton } from './backButton';

describe('phone Back button', () => {
  it('goes back a page when there is one', () => {
    const back = vi.fn();
    const minimize = vi.fn();
    handleBack(true, { back, minimize });
    expect(back).toHaveBeenCalledOnce();
    expect(minimize).not.toHaveBeenCalled();
  });

  it('on the first page, puts the app in the background (does not close it)', () => {
    const back = vi.fn();
    const minimize = vi.fn();
    handleBack(false, { back, minimize });
    expect(minimize).toHaveBeenCalledOnce();
    expect(back).not.toHaveBeenCalled();
  });

  it('does nothing in a normal browser (preview and screen checks)', async () => {
    const addListener = vi.fn();
    await setupBackButton({ isNative: false, addListener, minimize: vi.fn() });
    expect(addListener).not.toHaveBeenCalled();
  });

  it('listens for Back on the phone and survives a failing minimize', async () => {
    let listener: ((e: { canGoBack: boolean }) => void) | undefined;
    const addListener = vi.fn(async (_n: 'backButton', cb: (e: { canGoBack: boolean }) => void) => {
      listener = cb;
    });
    const minimize = vi.fn(() => Promise.reject(new Error('not available')));
    await setupBackButton({ isNative: true, addListener, minimize });
    expect(addListener).toHaveBeenCalledWith('backButton', expect.any(Function));
    expect(() => listener!({ canGoBack: false })).not.toThrow();
    expect(minimize).toHaveBeenCalledOnce();
  });
});
