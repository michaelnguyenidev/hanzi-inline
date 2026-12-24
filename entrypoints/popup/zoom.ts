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

export async function initZoom(select: HTMLSelectElement, status: HTMLElement) {
  try {
    const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    const tabId = tab!.id!;
    // A zoom factor is a float: compare and show whole percents.
    let current = Math.round((await browser.tabs.getZoom(tabId)) * 100);
    show(select, current);
    select.disabled = false;

    select.addEventListener('change', async () => {
      const picked = Number(select.value);
      status.textContent = '';
      try {
        await browser.tabs.setZoom(tabId, picked / 100);
        current = picked;
      } catch {
        status.textContent = 'Trang này không đổi cỡ được.'; // chrome:// pages and the like
      }
      show(select, current);
    });
  } catch {
    status.textContent = 'Không đọc được cỡ của trang này.';
  }
}
