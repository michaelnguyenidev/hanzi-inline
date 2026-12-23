import { describe, expect, it } from 'vitest';
import { buildChunkIndex, chunksForText, parseUnicodeRange } from '../../core/unicode-range';

describe('parseUnicodeRange', () => {
  it('reads singles and ranges, case-insensitively, and skips junk', () => {
    expect(parseUnicodeRange('U+3401,U+3D18-3d19, nonsense')).toEqual([
      { start: 0x3401, end: 0x3401 },
      { start: 0x3d18, end: 0x3d19 },
    ]);
  });
});

describe('chunk index', () => {
  const index = buildChunkIndex([{ range: 'U+4e00-4e01,U+5000' }, { range: 'U+4e02,U+6000-6002' }]);

  it('finds the chunk that covers a code point, or none', () => {
    expect(index.find(0x4e00)).toBe(0);
    expect(index.find(0x4e01)).toBe(0);
    expect(index.find(0x4e02)).toBe(1);
    expect(index.find(0x6001)).toBe(1);
    expect(index.find(0x5001)).toBeUndefined();
  });

  it('lists the chunks a text needs, ignoring Latin and unknown characters', () => {
    expect([...chunksForText('abc 一 乂 \u{6001}x', index)].sort()).toEqual([0, 1]);
    expect(chunksForText('only latin 123', index).size).toBe(0);
  });

  it('needs the one file of a font without ranges for any Chinese text, and not for Latin', () => {
    const whole = buildChunkIndex([{}]);
    for (const text of ['銀', '，', 'ㄅ', '\u{20BB7}', 'TV 銀行']) expect([...chunksForText(text, whole)], text).toEqual([0]);
    expect(chunksForText('Tiếng Việt, “Latin” 123', whole).size).toBe(0);
  });
});
