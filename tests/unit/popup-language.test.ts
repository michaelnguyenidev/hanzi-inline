import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { LANGUAGE_CHOICES, languageFor, loadLanguage, normalizeLanguage, saveLanguage } from '../../entrypoints/popup/language';
import { TEXT } from '../../entrypoints/popup/text';

// The two languages of the popup (#26; test names carry its AC numbers).

const store: Record<string, unknown> = {};
vi.mock('wxt/browser', () => ({
  browser: {
    storage: {
      local: {
        get: async (key: string) => ({ [key]: store[key] }),
        set: async (items: object) => void Object.assign(store, items),
      },
    },
  },
}));

describe('AC2: "Follow Chrome"', () => {
  it.each([
    ['vi', 'vi'],
    ['vi-VN', 'vi'],
    ['en', 'en'],
    ['en-US', 'en'],
    ['ja', 'en'],
    ['zh-TW', 'en'],
    ['', 'en'],
  ])('Chrome in "%s" gives %s', (chrome, lang) => {
    expect(languageFor('auto', chrome)).toBe(lang);
  });

  it('a chosen language holds whatever Chrome is in', () => {
    expect(languageFor('en', 'vi')).toBe('en');
    expect(languageFor('vi', 'ja')).toBe('vi');
  });
});

describe('the stored choice', () => {
  beforeEach(() => {
    for (const key of Object.keys(store)) delete store[key];
  });

  it('reads anything missing or unknown as "Follow Chrome"', async () => {
    for (const raw of [undefined, null, '', 'fr', 'VI', 1, {}, ['vi']]) expect(normalizeLanguage(raw)).toBe('auto');
    expect(await loadLanguage()).toBe('auto');
  });

  it('AC3 + AC4: has a key of its own, gives each choice back and leaves the settings alone', async () => {
    const settings = { method: 'ruby' };
    store.settings = settings;
    for (const { id } of LANGUAGE_CHOICES) {
      await saveLanguage(id);
      expect(await loadLanguage()).toBe(id);
      expect(store).toEqual({ settings, language: id });
    }
    expect(store.settings).toBe(settings);
  });
});

describe('the words', () => {
  const read = (path: string) => readFileSync(path, 'utf8');
  const strings = (value: unknown): string[] => (typeof value === 'string' ? [value] : Object.values(value as object).flatMap(strings));

  it('AC5: none is empty, in either language', () => {
    for (const words of strings(TEXT)) expect(words.trim()).not.toBe('');
  });

  it('AC1: the extension has the popup name in each language of Chrome', () => {
    expect([TEXT.vi.name, TEXT.en.name]).toEqual(['Phiên âm Hán tự', 'Hanzi Inline']);
    for (const lang of ['vi', 'en'] as const) {
      expect(JSON.parse(read(`public/_locales/${lang}/messages.json`)).extName.message).toBe(TEXT[lang].name);
    }
  });

  // What TypeScript cannot check: the HTML names its words by key, and holds none of its own.
  it('AC5 + AC6: index.html names only strings of the table, and has no word of its own', () => {
    const html = read('entrypoints/popup/index.html').replace(/<!--[\s\S]*?-->/g, '');
    const keys = [...html.matchAll(/data-(?:text|label)="([^"]*)"/g)].map(([, key]) => key!);
    expect(keys.length).toBeGreaterThan(10);
    for (const key of keys) expect(typeof TEXT.vi[key as keyof typeof TEXT.vi], key).toBe('string');
    expect(html.replace(/<[^>]*>/g, '').trim()).toBe('');
    expect(html).not.toMatch(/(aria-label|title|alt|placeholder)="|<title/);
  });
});
