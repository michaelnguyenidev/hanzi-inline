import { customPinyin, pinyin } from 'pinyin-pro';
import { hanVietOf } from './hanviet';
import { fixHairPinyin, MAINLAND_OVERRIDES } from './overrides';
import { toSimplified } from './simplify';
import type { ReadingChar } from './types';
import { pinyinToZhuyin } from './zhuyin';
import { taiwanZhuyin } from './zhuyin-tw';

export type { ReadingChar } from './types';
export { pinyinToZhuyin } from './zhuyin';
export { toSimplified } from './simplify';
export { hanVietOf, toNumberedPinyin } from './hanviet';

// Pure module: no DOM, no storage, no network (issue #6, C7).
// Mainland standard: the pinyin, and through it the Hán Việt. Only the zhuyin gets the Taiwan layer, afterwards.
customPinyin(MAINLAND_OVERRIDES);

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
 * Pinyin and Hán Việt follow the Mainland standard, zhuyin the Taiwan one (simplified text: Mainland too).
 */
export function lookup(text: string): ReadingChar[] {
  const chars = Array.from(text);
  const simplified = toSimplified(text);
  const input = simplified.join('');
  const out = pinyin(input, { type: 'all', toneType: 'symbol' });

  // pinyin-pro returns one item per code point; if it ever does not, read character by character
  // so positions can never shift.
  const aligned = out.length === chars.length && out.every((item, i) => item.origin === simplified[i]);
  const py = chars.map((_, i) => (aligned ? out[i]!.pinyin : pinyin(simplified[i]!, { toneType: 'symbol' })));
  const fixed = fixHairPinyin(chars, simplified, py);
  const result = chars.map((ch, i) => (HAN.test(ch) ? reading(ch, fixed[i]!) : plain(ch)));
  const zhuyin = taiwanZhuyin(chars, result.map((r) => r.zhuyin));
  return result.map((r, i) => ({ ...r, zhuyin: zhuyin[i]! }));
}
