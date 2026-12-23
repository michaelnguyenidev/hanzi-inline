import { beforeEach, describe, expect, it, vi } from 'vitest';

// `wxt/browser` needs a real extension runtime: a store in memory stands in for it.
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

const { DEFAULT_SETTINGS, loadSettings, normalize, rubyShowsSomething, saveSettings } = await import('../../utils/settings');

describe('normalize', () => {
  it('returns the defaults for nothing stored', () => {
    expect(normalize(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalize(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalize('junk')).toEqual(DEFAULT_SETTINGS);
  });

  it('AC2 + AC5: defaults to off, Ruby with zhuyin at the side, no Hán Việt and the page font, and all three tooltip rows', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      method: 'off',
      ruby: { reading: 'zhuyin-side', hanViet: false, font: 'page' },
      tooltip: { pinyin: true, zhuyin: true, hanViet: true },
      holdAlt: false,
      holdScope: 'screen',
    });
  });

  it('AC6: gives stored settings back as they are', () => {
    const chosen = {
      method: 'tooltip',
      ruby: { reading: 'pinyin', hanViet: true, font: 'lishu' },
      tooltip: { pinyin: false, zhuyin: true, hanViet: false },
      holdAlt: true,
      holdScope: 'paragraph',
    };
    expect(normalize(chosen)).toEqual(chosen);
  });

  it('replaces unknown or missing values with the defaults, one by one', () => {
    expect(normalize({ method: 'removed-method', ruby: { reading: 'left', hanViet: 'yes', font: null }, tooltip: 3, holdAlt: 'yes', holdScope: 'everything' })).toEqual(DEFAULT_SETTINGS);
    expect(normalize({ method: 'ruby', ruby: { hanViet: true } })).toEqual({
      ...DEFAULT_SETTINGS,
      method: 'ruby',
      ruby: { reading: 'zhuyin-side', hanViet: true, font: 'page' },
    });
  });

  it('AC5: a tooltip with no row left reads as all three', () => {
    expect(normalize({ ruby: {}, tooltip: { pinyin: false, zhuyin: false, hanViet: false } }).tooltip).toEqual(DEFAULT_SETTINGS.tooltip);
  });
});

describe('AC7: settings stored before #15', () => {
  const old = { showPinyin: true, showZhuyin: false, showHanViet: false, zhuyinPosition: 'side', zhuyinFont: 'page', holdAlt: false, holdScope: 'screen' };
  const side = { reading: 'zhuyin-side', hanViet: false, font: 'page' };
  const topLishu = { reading: 'zhuyin-top', hanViet: false, font: 'lishu' };
  const looks = { zhuyinPosition: 'top', zhuyinFont: 'lishu' };

  it.each([
    ['ruby-zhuyin', {}, 'ruby', side],
    ['ruby-zhuyin', looks, 'ruby', topLishu],
    // These two never used the position and the font of zhuyin: the page must look as it did.
    ['ruby-pinyin', {}, 'ruby', { reading: 'pinyin', hanViet: false, font: 'page' }],
    ['ruby-pinyin', looks, 'ruby', { reading: 'pinyin', hanViet: false, font: 'page' }],
    ['ruby-hanviet', {}, 'ruby', { reading: 'none', hanViet: true, font: 'page' }],
    ['ruby-hanviet', looks, 'ruby', { reading: 'none', hanViet: true, font: 'page' }],
    // Ruby is not on here: its options are remembered for later.
    ['font', looks, 'font', topLishu],
    ['tooltip', looks, 'tooltip', topLishu],
    ['off', looks, 'off', topLishu],
    ['dummy-a', {}, 'off', side],
    ['dummy-b', looks, 'off', topLishu],
    ['removed-method', {}, 'off', side],
  ])('%s with %o becomes %s', (method, extra, newMethod, ruby) => {
    expect(normalize({ ...old, ...extra, method })).toEqual({ ...DEFAULT_SETTINGS, method: newMethod, ruby });
  });

  it('keeps clerical script and hold Alt together', () => {
    expect(normalize({ ...old, method: 'ruby-zhuyin', zhuyinFont: 'lishu', holdAlt: true, holdScope: 'paragraph' })).toEqual({
      ...DEFAULT_SETTINGS,
      method: 'ruby',
      ruby: { reading: 'zhuyin-side', hanViet: false, font: 'lishu' },
      holdAlt: true,
      holdScope: 'paragraph',
    });
  });

  it('reads a missing or unknown position and font as side and page font', () => {
    expect(normalize({ method: 'ruby-zhuyin' }).ruby).toEqual(side);
    expect(normalize({ method: 'ruby-zhuyin', zhuyinPosition: 'left', zhuyinFont: null }).ruby).toEqual(side);
  });

  it('the old reading toggles do not choose the tooltip rows: that method ignored them', () => {
    expect(normalize({ ...old, method: 'tooltip', showPinyin: false, showHanViet: true }).tooltip).toEqual(DEFAULT_SETTINGS.tooltip);
  });
});

describe('saveSettings', () => {
  beforeEach(() => void delete store.settings);

  it('AC6: saving one option keeps the others of its group and every other group', async () => {
    await saveSettings({ method: 'ruby', ruby: { reading: 'pinyin' } });
    await saveSettings({ ruby: { hanViet: true } });
    await saveSettings({ tooltip: { zhuyin: false } });
    await saveSettings({ method: 'tooltip' });
    expect(store.settings).toEqual({
      ...DEFAULT_SETTINGS,
      method: 'tooltip',
      ruby: { reading: 'pinyin', hanViet: true, font: 'page' },
      tooltip: { pinyin: true, zhuyin: false, hanViet: true },
    });
  });

  it('AC7: loading old data does not write; the first save writes it converted, without the old keys', async () => {
    const old = { method: 'ruby-zhuyin', showPinyin: true, zhuyinPosition: 'top', zhuyinFont: 'lishu', holdAlt: true, holdScope: 'paragraph' };
    store.settings = old;
    await loadSettings();
    expect(store.settings).toBe(old);
    await saveSettings({ ruby: { hanViet: true } });
    expect(store.settings).toEqual({
      ...DEFAULT_SETTINGS,
      method: 'ruby',
      ruby: { reading: 'zhuyin-top', hanViet: true, font: 'lishu' },
      holdAlt: true,
      holdScope: 'paragraph',
    });
  });
});

it('AC4: Ruby shows nothing only with no reading, no Hán Việt and the page font', () => {
  const none = { reading: 'none', hanViet: false, font: 'page' } as const;
  expect(rubyShowsSomething(none)).toBe(false);
  expect(rubyShowsSomething({ ...none, reading: 'pinyin' })).toBe(true);
  expect(rubyShowsSomething({ ...none, hanViet: true })).toBe(true);
  expect(rubyShowsSomething({ ...none, font: 'lishu' })).toBe(true);
});
