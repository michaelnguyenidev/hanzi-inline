// Run `fn` over `items` in small batches so a long page never blocks the main thread for long.
// Pure scheduling: the clock and the pause between batches are injected, so unit tests need no DOM or timers.

export interface BatchOptions {
  /** Stop a batch once this many ms have been spent in it (checked after each item). */
  budgetMs: number;
  now: () => number;
  /** Yield to the page between batches. */
  pause: () => Promise<void>;
  /** Checked before every item; when it returns true the run stops where it is. */
  cancelled: () => boolean;
}

export interface BatchResult {
  /** Items handed to `fn`. */
  processed: number;
  batches: number;
  /** Wall time from start to end, pauses included. */
  ms: number;
  /** Longest single batch, in ms. */
  longestBatchMs: number;
  cancelled: boolean;
}

export const defaultPause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

export async function runInBatches<T>(items: Iterable<T>, fn: (item: T) => void, options: BatchOptions): Promise<BatchResult> {
  const { budgetMs, now, pause, cancelled } = options;
  const start = now();
  const result: BatchResult = { processed: 0, batches: 0, ms: 0, longestBatchMs: 0, cancelled: false };
  let batchStart = -1;

  for (const item of items) {
    if (cancelled()) {
      result.cancelled = true;
      break;
    }
    if (batchStart < 0) {
      batchStart = now();
      result.batches++;
    }
    fn(item);
    result.processed++;
    const spent = now() - batchStart;
    if (spent >= budgetMs) {
      result.longestBatchMs = Math.max(result.longestBatchMs, spent);
      batchStart = -1;
      await pause();
    }
  }
  if (batchStart >= 0) result.longestBatchMs = Math.max(result.longestBatchMs, now() - batchStart);
  result.ms = now() - start;
  return result;
}
