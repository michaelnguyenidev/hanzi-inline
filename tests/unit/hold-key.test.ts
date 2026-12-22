import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HOLD_MS, HoldAlt } from '../../core/hold-key';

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

  it('a short tap shows nothing', () => {
    alt.keydown(key('Alt'));
    vi.advanceTimersByTime(HOLD_MS - 1);
    alt.keyup(key('Alt', { altKey: false }));
    vi.advanceTimersByTime(1000);
    expect(onHold).not.toHaveBeenCalled();
    expect(onRelease).not.toHaveBeenCalled();
  });

  it('takes the presses it accepts and their release, so Chrome does not open its menu, but nothing else', () => {
    const taken = (event: Key, send: (e: Key) => void) => {
      send(event);
      return vi.mocked(event.preventDefault).mock.calls.length > 0;
    };
    const down = (e: Key) => alt.keydown(e);
    const release = (e: Key) => alt.keyup(e);
    expect(taken(key('Alt'), down)).toBe(true);
    expect(taken(key('q'), down)).toBe(false);
    expect(taken(key('Alt', { altKey: false }), release)).toBe(true); // a short tap too
    expect(taken(key('Alt', { ctrlKey: true }), down)).toBe(false);
    expect(taken(key('Alt', { altKey: false }), release)).toBe(false); // the end of a press we did not take

    hold();
    expect(taken(key('Alt', { repeat: true }), down)).toBe(true);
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

  it('AC8: does not start while the user types, and leaves the key alone', () => {
    typing = true;
    const down = key('Alt');
    alt.keydown(down);
    vi.advanceTimersByTime(HOLD_MS);
    expect(down.preventDefault).not.toHaveBeenCalled();
    expect(onHold).not.toHaveBeenCalled();
  });
});
