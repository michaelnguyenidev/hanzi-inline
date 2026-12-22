import { browser } from 'wxt/browser';
import type { lookup } from './reading';

// The reading core (pinyin-pro, opencc-js, the Han Viet data: about 590 KB) is NOT bundled into the content
// script, which runs on every page. It is built as its own file (`entrypoints/reading.ts` -> `/reading.js`) and a
// method that needs it loads it in enable(). WXT builds every script as a classic IIFE, so the file has no
// exports: importing it runs it in this content script's isolated world, where it leaves its API on a global.
// Never import a value from './reading' in code the content script reaches: that puts the core back in its bundle
// (`pnpm check:manifest` fails on the content script's size).

export type Lookup = typeof lookup;
export interface ReadingApi {
  lookup: Lookup;
}

export const READING_FILE = '/reading.js';
export const READING_GLOBAL = '__phienAmReading';

/** Load the core and run it once, so the first real lookup does not pay for its one-time setup. */
export async function warmReading(load: () => Promise<ReadingApi> = loadReading): Promise<void> {
  (await load()).lookup('銀行的行長說：「我們得好好想想。」'); // a real sentence, so the word and polyphone tables are read too
}

let loading: Promise<ReadingApi> | null = null;

/** Load the reading core once per page; later calls get the same promise. A failed load is retried next time. */
export function loadReading(): Promise<ReadingApi> {
  loading ??= import(/* @vite-ignore */ browser.runtime.getURL(READING_FILE))
    .then(() => {
      const api = (globalThis as Record<string, unknown>)[READING_GLOBAL] as ReadingApi | undefined;
      if (!api) throw new Error(`${READING_FILE} loaded but set no ${READING_GLOBAL}`);
      return api;
    })
    .catch((error: unknown) => {
      loading = null;
      throw error;
    });
  return loading;
}
