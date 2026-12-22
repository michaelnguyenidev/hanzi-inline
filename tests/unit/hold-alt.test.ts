import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD_MS, HoldAlt } from '../../core/hold-alt';

// The key rules of "hold Alt" mode (#12, AC7-AC9), without a browser: the listeners are thin and covered by e2e.

type Key = Parameters<HoldAlt['keydown']>[0];

const key = (name: string, more: Partial<Key> & { altGraph?: boolean } = {}): Key => ({
  key: name,
  repeat: false,
  ctrlKey: false,
  altKey: true,
  getModifierState: (m: string) => m === 'AltGraph' && more.altGraph === true,
  composedPath: () => [],
  preventDefault: vi.fn(),
  ...more,
});

describe('HoldAlt', () => {
  let typing = false;
  const onHold = vi.fn();
  const onRelease = vi.fn();
  let alt: HoldAlt;

  beforeEach(() => {
    vi.useFakeTimers();
    onHold.mockClear();
    onRelease.mockClear();
    typing = false;
    alt = new HoldAlt({ onHold, onRelease, isTyping: () => typing });
  });
  afterEach(() => vi.useRealTimers());

  const hold = () => {
    alt.keydown(key('Alt'));
    vi.advanceTimersByTime(HOLD_MS);
  };

  it('fires after 150 ms, once, and releases with the key', () => {
    alt.keydown(key('Alt'));
    vi.advanceTimersByTime(HOLD_MS - 1);
    expect(onHold).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onHold).toHaveBeenCalledOnce();
    alt.keydown(key('Alt', { repeat: true }));
    vi.advanceTimersByTime(1000);
    expect(onHold).toHaveBeenCalledOnce();
    expect(onRelease).not.toHaveBeenCalled();
    alt.keyup(key('Alt', { altKey: false }));
    expect(onRelease).toHaveBeenCalledOnce();
  });

  it('a short tap does nothing, and its release keeps its normal effect', () => {
    alt.keydown(key('Alt'));
    vi.advanceTimersByTime(HOLD_MS - 1);
    const up = key('Alt', { altKey: false });
    alt.keyup(up);
    vi.advanceTimersByTime(1000);
    expect(onHold).not.toHaveBeenCalled();
    expect(onRelease).not.toHaveBeenCalled();
    expect(up.preventDefault).not.toHaveBeenCalled();
  });

  it('claims the release that ends a hold, so Chrome does not open its menu, but not in a field', () => {
    hold();
    const up = key('Alt', { altKey: false });
    alt.keyup(up);
    expect(up.preventDefault).toHaveBeenCalledOnce();

    hold();
    typing = true; // the user clicked into a field meanwhile
    const inField = key('Alt', { altKey: false });
    alt.keyup(inField);
    expect(inField.preventDefault).not.toHaveBeenCalled();
    expect(onRelease).toHaveBeenCalledTimes(2);
  });

  it('AC7: other keys, before or after the 150 ms, do not end the hold', () => {
    alt.keydown(key('Alt'));
    alt.keydown(key('q'));
    vi.advanceTimersByTime(HOLD_MS);
    expect(onHold).toHaveBeenCalledOnce();
    alt.keydown(key('Shift'));
    alt.keyup(key('Shift'));
    alt.keyup(key('q'));
    expect(onRelease).not.toHaveBeenCalled();
  });

  it('AC7: ending from outside (blur, hidden tab) releases once; the repeats that follow do not start again', () => {
    hold();
    alt.end();
    alt.end();
    expect(onRelease).toHaveBeenCalledOnce();
    alt.keydown(key('Alt', { repeat: true }));
    vi.advanceTimersByTime(1000);
    expect(onHold).toHaveBeenCalledOnce();
    hold();
    expect(onHold).toHaveBeenCalledTimes(2);
  });

  it('AC7: when the release never arrived, the next event without Alt ends the hold', () => {
    hold();
    alt.checkStillDown({ altKey: true });
    expect(onRelease).not.toHaveBeenCalled();
    alt.keydown(key('a', { altKey: false }));
    expect(onRelease).toHaveBeenCalledOnce();
  });

  it('AC7: AltGr does not count, as its own key, as a modifier or as Ctrl+Alt', () => {
    alt.keydown(key('AltGraph'));
    alt.keydown(key('Alt', { altGraph: true }));
    alt.keydown(key('Alt', { ctrlKey: true }));
    vi.advanceTimersByTime(1000);
    expect(onHold).not.toHaveBeenCalled();
  });

  it('AC8: does not start while the user types', () => {
    typing = true;
    hold();
    expect(onHold).not.toHaveBeenCalled();
  });
});
