import { browser } from 'wxt/browser';

// "Cỡ chữ": how much bigger the text of a site is drawn. It is not part of `Settings`: one storage key per hostname,
// absent at 100%, so choosing it never makes a method run again, and choosing a method never touches it.

export const TEXT_SIZE_LEVELS = [100, 125, 150, 200, 250, 300, 350] as const;

/** The popup asks the content script of a tab for its hostname: the extension may not read the tab's address. */
export const HOSTNAME_MESSAGE = 'phien-am:hostname';

export const textSizeKey = (host: string) => `textSize:${host}`;

/** Whatever is stored, as one of the levels. */
export const toTextSize = (raw: unknown): number => TEXT_SIZE_LEVELS.find((level) => level === raw) ?? 100;

export async function loadTextSize(host: string): Promise<number> {
  const key = textSizeKey(host);
  return toTextSize((await browser.storage.local.get(key))[key]);
}

export async function saveTextSize(host: string, percent: number): Promise<void> {
  if (percent === 100) await browser.storage.local.remove(textSizeKey(host));
  else await browser.storage.local.set({ [textSizeKey(host)]: percent });
}

export function onTextSizeChanged(host: string, callback: (percent: number) => void): void {
  browser.storage.onChanged.addListener((changes, area) => {
    const change = changes[textSizeKey(host)];
    if (area === 'local' && change) callback(toTextSize(change.newValue));
  });
}
