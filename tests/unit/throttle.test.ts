import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { throttle } from '../../core/throttle';

describe('throttle', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('runs the first call at once and collapses a burst into one trailing call with the latest arguments', () => {
    const fn = vi.fn();
    const t = throttle(fn, 50);
    for (let i = 0; i < 1000; i++) t(i);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenLastCalledWith(0);
    vi.advanceTimersByTime(50);
    expect(fn).toHaveBeenCalledTimes(2);
    expect(fn).toHaveBeenLastCalledWith(999);
    vi.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('never runs more than once per window under a steady stream', () => {
    const fn = vi.fn();
    const t = throttle(fn, 50);
    for (let ms = 0; ms < 1000; ms += 5) {
      t(ms);
      vi.advanceTimersByTime(5);
    }
    vi.advanceTimersByTime(100);
    expect(fn.mock.calls.length).toBeLessThanOrEqual(21);
    expect(fn.mock.calls.length).toBeGreaterThan(10);
  });

  it('cancel drops the pending trailing call', () => {
    const fn = vi.fn();
    const t = throttle(fn, 50);
    t(1);
    t(2);
    t.cancel();
    vi.advanceTimersByTime(200);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('runs again at once after a quiet period', () => {
    const fn = vi.fn();
    const t = throttle(fn, 50);
    t(1);
    vi.advanceTimersByTime(100);
    t(2);
    expect(fn).toHaveBeenCalledTimes(2);
  });
});
