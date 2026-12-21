import { describe, expect, it } from 'vitest';
import { runInBatches } from '../../core/batch';

// A fake clock: each processed item costs `cost` ms. Pauses are counted, not waited.
function setup(cost = 1) {
  let t = 0;
  let pauses = 0;
  return {
    now: () => t,
    work: () => {
      t += cost;
    },
    pause: async () => {
      pauses++;
    },
    pauses: () => pauses,
  };
}

describe('runInBatches (R8)', () => {
  it('splits 2,000 items into batches that each stay within the budget, yielding between them', async () => {
    const c = setup(1);
    const seen: number[] = [];
    const items = Array.from({ length: 2000 }, (_, i) => i);
    const r = await runInBatches(items, (i) => (c.work(), seen.push(i)), { budgetMs: 8, now: c.now, pause: c.pause, cancelled: () => false });

    expect(seen).toEqual(items); // every item, once, in order
    expect(r).toMatchObject({ processed: 2000, batches: 250, longestBatchMs: 8, ms: 2000, cancelled: false });
    expect(c.pauses()).toBe(250); // the last batch ends exactly on the budget, so it also yields
  });

  it('a single slow item makes a batch of its own', async () => {
    const c = setup(30);
    const r = await runInBatches([1, 2, 3], c.work, { budgetMs: 8, now: c.now, pause: c.pause, cancelled: () => false });
    expect(r).toMatchObject({ processed: 3, batches: 3, longestBatchMs: 30 });
  });

  it('a short list runs in one batch with no pause', async () => {
    const c = setup(1);
    const r = await runInBatches([1, 2, 3], c.work, { budgetMs: 8, now: c.now, pause: c.pause, cancelled: () => false });
    expect(r).toMatchObject({ processed: 3, batches: 1, longestBatchMs: 3 });
    expect(c.pauses()).toBe(0);
  });

  it('stops before the next item once cancelled (disable() during a long pass)', async () => {
    const c = setup(1);
    let stop = false;
    const r = await runInBatches(
      Array.from({ length: 100 }, (_, i) => i),
      (i) => {
        c.work();
        if (i === 19) stop = true;
      },
      { budgetMs: 8, now: c.now, pause: c.pause, cancelled: () => stop },
    );
    expect(r).toMatchObject({ processed: 20, cancelled: true });
  });

  it('an empty list does nothing', async () => {
    const c = setup(1);
    const r = await runInBatches([], c.work, { budgetMs: 8, now: c.now, pause: c.pause, cancelled: () => false });
    expect(r).toMatchObject({ processed: 0, batches: 0, longestBatchMs: 0 });
  });
});
