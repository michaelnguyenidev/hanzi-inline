import { describe, expect, it } from 'vitest';
import { lookup } from '../../core/reading';
import { segments as walkerSegments, type Annotate } from '../../core/ruby-renderer';
import { pinyinOf } from '../../renderers/ruby-pinyin';
import { rubyHanViet } from '../../renderers/ruby-hanviet';
import { rubyZhuyin } from '../../renderers/ruby-zhuyin';

// The renderers get `lookup` from the lazily loaded core; in tests it is the core itself.
const walk = (text: string, annotate: Annotate) => walkerSegments(text, annotate, lookup);
const segments = (text: string) => walk(text, pinyinOf);

describe('segments (B1)', () => {
  it('gives each Han character its own pinyin and keeps other runs together', () => {
    expect(segments('我看著 TV, 123。')).toEqual([
      { text: '我', annotation: 'wǒ' },
      { text: '看', annotation: 'kàn' },
      { text: '著', annotation: 'zhe' },
      { text: ' TV, 123。', annotation: null },
    ]);
  });

  it('joins back to the input exactly (copy stays clean)', () => {
    const text = '銀行的行長說：「這件事得好好想想。」 — ok 🙂';
    expect(segments(text).map((s) => s.text).join('')).toBe(text);
  });

  it('uses the reading core for polyphones (銀行 → háng)', () => {
    expect(segments('銀行').map((s) => s.annotation)).toEqual(['yín', 'háng']);
  });

  it('text with no Han is one plain run', () => {
    expect(segments('hello')).toEqual([{ text: 'hello', annotation: null }]);
  });
});

describe('B2 and B3 share the walker and differ only in the annotation function', () => {
  it('B2 draws zhuyin from the core (看著 → ㄎㄢˋ ˙ㄓㄜ)', () => {
    expect(walk('看著', (r) => r.zhuyin).map((s) => s.annotation)).toEqual(['ㄎㄢˋ', '˙ㄓㄜ']);
  });

  it('B3 draws the first Han Viet reading (銀行 → ngân hàng) and leaves a character with none as plain text', () => {
    const hv = (r: { hanViet: string[] }) => r.hanViet[0] ?? null;
    expect(walk('銀行', hv).map((s) => s.annotation)).toEqual(['ngân', 'hàng']);
    expect(walk('a🙂b', hv)).toEqual([{ text: 'a🙂b', annotation: null }]);
  });

  it('are real renderers with their own ids', () => {
    expect(rubyZhuyin.id).toBe('ruby-zhuyin');
    expect(rubyHanViet.id).toBe('ruby-hanviet');
  });
});
