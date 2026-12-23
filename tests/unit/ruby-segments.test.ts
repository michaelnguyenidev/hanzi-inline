import { describe, expect, it } from 'vitest';
import { lookup } from '../../core/reading';
import { segments as walkerSegments } from '../../core/ruby-renderer';
import { annotateFor, ruby } from '../../renderers/ruby';
import type { RubySettings } from '../../utils/settings';

// The renderer gets `lookup` from the lazily loaded core; in tests it is the core itself.
const segments = (text: string, options: Pick<RubySettings, 'reading' | 'hanViet'> = { reading: 'pinyin', hanViet: false }) =>
  walkerSegments(text, annotateFor(options), lookup);

describe('segments', () => {
  it('gives each Han character its own reading and keeps other runs together', () => {
    expect(segments('我看著 TV, 123。')).toEqual([
      { text: '我', annotation: { reading: 'wǒ', hanViet: null } },
      { text: '看', annotation: { reading: 'kàn', hanViet: null } },
      { text: '著', annotation: { reading: 'zhe', hanViet: null } },
      { text: ' TV, 123。', annotation: null },
    ]);
  });

  it('joins back to the input exactly (copy stays clean)', () => {
    const text = '銀行的行長說：「這件事得好好想想。」 — ok 🙂';
    expect(segments(text).map((s) => s.text).join('')).toBe(text);
  });

  it('uses the reading core for polyphones (銀行 → háng)', () => {
    expect(segments('銀行').map((s) => s.annotation?.reading)).toEqual(['yín', 'háng']);
  });

  it('text with no Han is one plain run', () => {
    expect(segments('hello')).toEqual([{ text: 'hello', annotation: null }]);
  });
});

describe('#15 AC2: every choice of reading, with and without Hán Việt', () => {
  const [zhuyin, pinyin, hanViet] = [['ㄧㄣˊ', 'ㄏㄤˊ'], ['yín', 'háng'], ['ngân', 'hàng']];
  it.each([
    ['zhuyin-side', zhuyin],
    ['zhuyin-top', zhuyin],
    ['pinyin', pinyin],
  ] as const)('%s', (reading, expected) => {
    expect(segments('銀行', { reading, hanViet: false }).map((s) => s.annotation)).toEqual(expected!.map((r) => ({ reading: r, hanViet: null })));
    expect(segments('銀行', { reading, hanViet: true }).map((s) => s.annotation)).toEqual(expected!.map((r, i) => ({ reading: r, hanViet: hanViet![i] })));
  });

  it('none: Hán Việt alone, or nothing', () => {
    expect(segments('銀行', { reading: 'none', hanViet: true }).map((s) => s.annotation)).toEqual(hanViet!.map((h) => ({ reading: null, hanViet: h })));
    expect(segments('銀行', { reading: 'none', hanViet: false })).toEqual([{ text: '銀行', annotation: null }]);
  });

  it('a character with no Hán Việt (々) gets only its reading, and stays plain when there is no reading either', () => {
    expect(segments('人々', { reading: 'zhuyin-side', hanViet: true })[1]!.annotation).toMatchObject({ hanViet: null, reading: expect.any(String) });
    expect(segments('人々', { reading: 'none', hanViet: true })[1]).toEqual({ text: '々', annotation: null });
  });
});

it('is one renderer, with the id of the method', () => {
  expect(ruby.id).toBe('ruby');
});
