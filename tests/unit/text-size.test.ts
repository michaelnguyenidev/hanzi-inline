import { afterEach, describe, expect, it, vi } from 'vitest';

// `wxt/browser` needs a real extension runtime: a store in memory stands in for it.
const store: Record<string, unknown> = {};
vi.mock('wxt/browser', () => ({
  browser: {
    storage: {
      local: {
        get: async (key: string) => (key in store ? { [key]: store[key] } : {}),
        set: async (items: object) => void Object.assign(store, items),
        remove: async (key: string) => void delete store[key],
      },
    },
  },
}));

const { loadTextSize, saveTextSize, toTextSize } = await import('../../utils/text-size');
const { createTextSize, sizePair, sizeRule } = await import('../../core/text-size');

afterEach(() => vi.unstubAllGlobals());

describe('the stored text size', () => {
  it('AC4: is kept per hostname, and 100% removes the key', async () => {
    await saveTextSize('a.example', 200);
    expect(store).toEqual({ 'textSize:a.example': 200 });
    expect(await loadTextSize('a.example')).toBe(200);
    expect(await loadTextSize('b.example')).toBe(100);
    await saveTextSize('a.example', 100);
    expect(store).toEqual({});
  });

  it('reads anything that is not one of the levels as 100%', () => {
    for (const raw of [undefined, null, '200', 0, 110, 400, NaN, {}]) expect(toTextSize(raw)).toBe(100);
    expect([125, 150, 200, 250, 300, 350].map(toTextSize)).toEqual([125, 150, 200, 250, 300, 350]);
  });
});

describe('the marks and rules', () => {
  it('AC2 + AC3: scale the size and a px line height, and leave "normal" alone', () => {
    expect(sizePair('13.3333px', 'normal')).toBe('13.333-normal');
    expect(sizeRule(sizePair('16px', '24px'), 150)).toContain('[data-phien-am-size="16-24"]');
    expect(sizeRule('16-24', 150)).toContain('font-size: 24px !important; line-height: 36px !important;');
    expect(sizeRule('16-normal', 350)).toContain('font-size: 56px !important; }');
    expect(sizeRule('16-normal', 350)).not.toContain('line-height');
  });
});

it('AC11: at 100% the page is not walked, watched or written', () => {
  const touched: string[] = [];
  const spy = (name: string) => new Proxy({}, { get: (_, key) => void touched.push(`${name}.${String(key)}`) });
  vi.stubGlobal('document', spy('document'));
  vi.stubGlobal('MutationObserver', class { constructor() { touched.push('MutationObserver'); } });
  createTextSize().set(100);
  expect(touched).toEqual([]);
});
