import { customPinyin, pinyin } from 'pinyin-pro';
import { hanVietOf } from './hanviet';
import { MAINLAND_OVERRIDES } from './overrides';
import { toSimplified } from './simplify';
import { TAIWAN_OVERRIDES } from './taiwan';
import type { ReadingChar } from './types';
import { pinyinToZhuyin } from './zhuyin';

export type { ReadingChar } from './types';
export { pinyinToZhuyin } from './zhuyin';
export { toSimplified } from './simplify';
export { hanVietOf, toNumberedPinyin } from './hanviet';

// Pure module: no DOM, no storage, no network (issue #6, C7).
// Override layers, later ones win. The Taiwan layer is empty on purpose (C6).
customPinyin({ ...MAINLAND_OVERRIDES, ...TAIWAN_OVERRIDES });

const HAN = /\p{Script=Han}/u;

function plain(ch: string): ReadingChar {
  return { char: ch, isHan: false, pinyin: null, zhuyin: null, hanViet: [] };
}

function reading(ch: string, py: string): ReadingChar {
  const pinyinOrNull = py || null;
  return {
    char: ch,
    isHan: true,
    pinyin: pinyinOrNull,
    zhuyin: pinyinOrNull ? pinyinToZhuyin(pinyinOrNull) : null,
    hanViet: hanVietOf(ch, pinyinOrNull),
  };
}

/**
 * Look up every character of `text`. The result has one entry per code point, in order, and
 * joining the `char` fields gives `text` back. Characters that are not Han go through untouched.
 */
export function lookup(text: string): ReadingChar[] {
  const chars = Array.from(text);
  const simplified = toSimplified(text);
  const input = simplified.join('');
  const out = pinyin(input, { type: 'all', toneType: 'symbol' });

  // pinyin-pro returns one item per code point; if it ever does not, read character by character
  // so positions can never shift.
  const aligned = out.length === chars.length && out.every((item, i) => item.origin === simplified[i]);
  return chars.map((ch, i) => {
    if (!HAN.test(ch)) return plain(ch);
    if (aligned) return reading(ch, out[i]!.pinyin);
    return reading(ch, pinyin(simplified[i]!, { toneType: 'symbol' }));
  });
}
