import { describe, expect, it } from 'vitest';
import { segments } from '../../renderers/ruby-pinyin';

describe('segments (B1)', () => {
  it('gives each Han character its own pinyin and keeps other runs together', () => {
    expect(segments('我看著 TV, 123。')).toEqual([
      { text: '我', pinyin: 'wǒ' },
      { text: '看', pinyin: 'kàn' },
      { text: '著', pinyin: 'zhe' },
      { text: ' TV, 123。', pinyin: null },
    ]);
  });

  it('joins back to the input exactly (copy stays clean)', () => {
    const text = '銀行的行長說：「這件事得好好想想。」 — ok 🙂';
    expect(segments(text).map((s) => s.text).join('')).toBe(text);
  });

  it('uses the reading core for polyphones (銀行 → háng)', () => {
    expect(segments('銀行').map((s) => s.pinyin)).toEqual(['yín', 'háng']);
  });

  it('text with no Han is one plain run', () => {
    expect(segments('hello')).toEqual([{ text: 'hello', pinyin: null }]);
  });
});
