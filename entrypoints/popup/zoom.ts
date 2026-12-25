// "Cỡ trang": Chrome's own zoom of the tab the popup was opened on. It is not a setting of the extension: Chrome
// remembers it for the site, so nothing is stored and the content script knows nothing about it. `getZoom` and
// `setZoom` need no permission.
import { browser } from 'wxt/browser';

const LEVELS = [100, 125, 150, 200, 250];

const option = (percent: number) => new Option(`${percent}%`, String(percent));

// The five levels, and the page's own level in its place when it is none of them (110% from Ctrl +).
function show(select: HTMLSelectElement, percent: number) {
  const percents = LEVELS.includes(percent) ? LEVELS : [...LEVELS, percent].sort((a, b) => a - b);
  select.replaceChildren(...percents.map(option));
  select.value = String(percent);
}

/** What can go wrong, as a key of the popup's table (text.ts). */
export type ZoomProblem = 'zoomRefused' | 'zoomUnreadable';

// Returns what writes the status line again: the caller runs it when the language changes.
export function initZoom(select: HTMLSelectElement, status: HTMLElement, words: (problem: ZoomProblem) => string): () => void {
  let problem: ZoomProblem | null = null;
  const write = () => {
    status.textContent = problem ? words(problem) : '';
  };
  void follow(select, (next) => {
    problem = next;
    write();
  });
  return write;
}

async function follow(select: HTMLSelectElement, say: (problem: ZoomProblem | null) => void) {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    const tabId = tab!.id!;
    // A zoom factor is a float: compare and show whole percents.
    let current = Math.round((await browser.tabs.getZoom(tabId)) * 100);
    show(select, current);
    select.disabled = false;

    select.addEventListener('change', async () => {
      const picked = Number(select.value);
      say(null);
      try {
        await browser.tabs.setZoom(tabId, picked / 100);
        current = picked;
      } catch {
        say('zoomRefused'); // chrome:// pages and the like
      }
      show(select, current);
    });
  } catch {
    say('zoomUnreadable');
  }
}
