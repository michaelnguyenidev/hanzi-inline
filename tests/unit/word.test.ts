import { describe, expect, it } from 'vitest';
import { wordAround } from '../../core/word';

function wordAt(text: string, char: string): string {
  const w = wordAround(text, text.indexOf(char));
  return w.window.slice(w.start, w.end);
}

describe('wordAround', () => {
  it('returns the whole word under a character, Traditional and Simplified', () => {
    expect(wordAt('銀行的行長說', '行')).toBe('銀行');
    expect(wordAt('銀行的行長說', '長')).toBe('行長');
    expect(wordAt('我们得到的结果', '结')).toBe('结果');
  });

  it('works on a long text without segmenting all of it', () => {
    const text = '字'.repeat(5000) + '銀行' + '字'.repeat(5000);
    const w = wordAround(text, text.indexOf('銀行') + 1);
    expect(w.window.length).toBeLessThanOrEqual(130);
    expect(w.window.slice(w.start, w.end)).toBe('銀行');
  });

  it('does not cut a surrogate pair at the window edge', () => {
    const text = '𠀀'.repeat(100); // U+20000, two UTF-16 units each
    const w = wordAround(text, 100);
    expect(w.window.codePointAt(0)).toBe(0x20000);
    expect(w.window.codePointAt(w.window.length - 2)).toBe(0x20000);
    expect(w.end - w.start).toBeGreaterThanOrEqual(2);
  });
});
