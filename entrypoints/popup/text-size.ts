// "Cỡ chữ": the text size of the site in the tab the popup was opened on (utils/text-size.ts). The popup only stores it;
// the content script of every tab of that hostname follows the storage.
import { browser } from 'wxt/browser';
import { HOSTNAME_MESSAGE, loadTextSize, saveTextSize, TEXT_SIZE_LEVELS } from '../../utils/text-size';

// Returns what writes the status line again: the caller runs it when the language changes.
export function initTextSize(select: HTMLSelectElement, status: HTMLElement, refused: () => string): () => void {
  let failed = false;
  const write = () => {
    status.textContent = failed ? refused() : '';
  };
  void follow(select).catch(() => {
    failed = true; // no content script there: chrome:// pages and the like
    write();
  });
  return write;
}

async function follow(select: HTMLSelectElement) {
  select.append(...TEXT_SIZE_LEVELS.map((percent) => new Option(`${percent}%`, String(percent))));
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  const host: unknown = await browser.tabs.sendMessage(tab!.id!, { type: HOSTNAME_MESSAGE });
  if (typeof host !== 'string') throw new Error('no answer');
  select.value = String(await loadTextSize(host));
  select.addEventListener('change', () => void saveTextSize(host, Number(select.value)));
  select.disabled = false;
}
