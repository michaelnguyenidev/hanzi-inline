import { describe, expect, it } from 'vitest';
import { lookup } from '../../core/reading';
import { zhuyinParts } from '../../core/zhuyin-parts';

describe('zhuyinParts (#13 AC2)', () => {
  it.each([
    ['銀', 'ㄧㄣˊ', { base: 'ㄧ\nㄣ', tone: 'ˊ' }],
    ['說', 'ㄕㄨㄛ', { base: 'ㄕ\nㄨ\nㄛ', tone: '' }],
    ['著', '˙ㄓㄜ', { base: '˙\nㄓ\nㄜ', tone: '' }],
    ['是', 'ㄕˋ', { base: 'ㄕ', tone: 'ˋ' }],
    ['好', 'ㄏㄠˇ', { base: 'ㄏ\nㄠ', tone: 'ˇ' }],
  ])('%s %s: symbols in a column, the tone mark apart, the neutral dot on top', (_char, zhuyin, parts) => {
    expect(zhuyinParts(zhuyin)).toEqual(parts);
  });

  it('loses nothing of what the reading core gives', () => {
    for (const { zhuyin } of lookup('銀行的行長說：我看著他長大，他還是很快樂。')) {
      if (zhuyin === null) continue;
      const { base, tone } = zhuyinParts(zhuyin);
      expect(base.replaceAll('\n', '') + tone).toBe(zhuyin);
    }
  });
});
