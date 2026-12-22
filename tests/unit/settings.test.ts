import { describe, expect, it, vi } from 'vitest';

// `wxt/browser` needs a real extension runtime; normalize() does not touch it.
vi.mock('wxt/browser', () => ({ browser: {} }));

const { DEFAULT_SETTINGS, normalize } = await import('../../utils/settings');

describe('normalize', () => {
  it('returns the defaults for nothing stored', () => {
    expect(normalize(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalize(null)).toEqual(DEFAULT_SETTINGS);
    expect(normalize('junk')).toEqual(DEFAULT_SETTINGS);
  });

  it('defaults to off with only Pinyin on', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      method: 'off',
      showPinyin: true,
      showZhuyin: false,
      showHanViet: false,
      holdAlt: false,
      holdScope: 'viewport',
    });
  });

  it('merges stored values over the defaults', () => {
    expect(normalize({ method: 'dummy-b', showZhuyin: true })).toEqual({
      method: 'dummy-b',
      showPinyin: true,
      showZhuyin: true,
      showHanViet: false,
      holdAlt: false,
      holdScope: 'viewport',
    });
  });

  it('AC9: a method id that no longer exists falls back to off, without throwing', () => {
    expect(normalize({ method: 'removed-method', showHanViet: true })).toEqual({
      ...DEFAULT_SETTINGS,
      method: 'off',
      showHanViet: true,
    });
  });

  it('#12 AC1: keeps the stored hold-Alt choice, and reads an unknown value as the default', () => {
    expect(normalize({ holdAlt: true, holdScope: 'paragraph' })).toEqual({ ...DEFAULT_SETTINGS, holdAlt: true, holdScope: 'paragraph' });
    expect(normalize({ holdAlt: 'yes', holdScope: 'everything' })).toEqual(DEFAULT_SETTINGS);
  });
});
