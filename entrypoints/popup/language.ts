// The language of the popup. It has a key of its own in storage, not a place in `settings`: every change of `settings`
// runs the method again on every open page.
import { browser } from 'wxt/browser';
import type { Lang } from './text';

export const LANGUAGE_KEY = 'language';

/** `auto`: "Follow Chrome". */
export type LanguageChoice = 'auto' | Lang;

export const LANGUAGE_CHOICES: readonly { id: LanguageChoice }[] = [{ id: 'auto' }, { id: 'vi' }, { id: 'en' }];

/** Anything missing or unknown is "Follow Chrome". */
export const normalizeLanguage = (raw: unknown): LanguageChoice => (raw === 'vi' || raw === 'en' ? raw : 'auto');

/** `uiLanguage` is Chrome's own (`vi`, `en-US`): only Vietnamese is Vietnamese, as for `_locales`. */
export function languageFor(choice: LanguageChoice, uiLanguage: string): Lang {
  if (choice !== 'auto') return choice;
  return uiLanguage.split('-')[0] === 'vi' ? 'vi' : 'en';
}

export async function loadLanguage(): Promise<LanguageChoice> {
  return normalizeLanguage((await browser.storage.local.get(LANGUAGE_KEY))[LANGUAGE_KEY]);
}

export async function saveLanguage(choice: LanguageChoice): Promise<void> {
  await browser.storage.local.set({ [LANGUAGE_KEY]: choice });
}
