import { describe, expect, it } from 'vitest';
import polyphones from '../fixtures/polyphones.json';
import { hanVietOf, lookup, toNumberedPinyin, toSimplified } from '../../core/reading';

type Sample = [string, [string, string][]];
const sentences = (polyphones as Sample[]).map(([s]) => s);

describe('toNumberedPinyin', () => {
  it.each([
    ['zhǎng', 'zhang3'], ['cháng', 'chang2'], ['yī', 'yi1'], ['hào', 'hao4'], ['zhe', 'zhe5'],
    ['lǜ', 'lu:4'], ['nǚ', 'nu:3'], ['lüè', 'lu:e4'], ['ê̄', 'e1'],
  ])('%s -> %s', (py, key) => {
    expect(toNumberedPinyin(py)).toBe(key);
  });
});

describe('hanViet by character and pinyin (H1, H2)', () => {
  // the 26 pairs from the issue, checked by hand: [character, pinyin, first Hán Việt reading]
  const pairs: [string, string, string][] = [
    ['長', 'zhǎng', 'trưởng'], ['長', 'cháng', 'trường'], ['樂', 'yuè', 'nhạc'], ['樂', 'lè', 'lạc'],
    ['重', 'chóng', 'trùng'], ['重', 'zhòng', 'trọng'], ['行', 'háng', 'hàng'], ['行', 'xíng', 'hành'],
    ['好', 'hǎo', 'hảo'], ['好', 'hào', 'hiếu'], ['調', 'diào', 'điệu'], ['調', 'tiáo', 'điều'],
    ['會', 'kuài', 'cối'], ['會', 'huì', 'hội'], ['教', 'jiāo', 'giao'], ['教', 'jiào', 'giáo'],
    ['為', 'wèi', 'vị'], ['為', 'wéi', 'vi'], ['藏', 'cáng', 'tàng'], ['藏', 'zàng', 'tạng'],
    ['銀', 'yín', 'ngân'], ['我', 'wǒ', 'ngã'], ['著', 'zhù', 'trứ'], ['還', 'huán', 'hoàn'],
    ['都', 'dū', 'đô'], ['空', 'kōng', 'không'],
  ];

  it.each(pairs)('%s %s -> %s', (ch, py, hv) => {
    expect(hanVietOf(ch, py)[0]).toBe(hv);
  });

  it.each([
    ['不是', 'bú', 'ㄅㄨˊ'], ['不要', 'bú', 'ㄅㄨˊ'], ['不對', 'bú', 'ㄅㄨˊ'], ['不会', 'bú', 'ㄅㄨˊ'],
    ['好不好', 'bu', '˙ㄅㄨ'],
  ])('不 keeps bất when its tone changes: %s (#17)', (text, py, zhuyin) => {
    const bu = lookup(text).find((c) => c.char === '不')!;
    expect([bu.pinyin, bu.zhuyin, bu.hanViet]).toEqual([py, zhuyin, ['bất']]);
  });

  it('gives 不 no reading for a pinyin that is not a tone change of bù', () => {
    expect(hanVietOf('不', 'fǒu')).toEqual([]);
  });

  it('is reached through lookup, and the pinyin picks the reading', () => {
    const r = lookup('長大');
    expect(r[0]).toMatchObject({ char: '長', pinyin: 'zhǎng', hanViet: ['trưởng'] });
    expect(lookup('銀行的行長').map((c) => c.hanViet[0])).toEqual(['ngân', 'hàng', 'đích', 'hàng', 'trưởng']);
  });

  it('keeps every reading, default first', () => {
    expect(lookup('行')[0]!.hanViet).toEqual(['hành', 'hạnh']);
  });

  it('gives an empty list for what is not Han, and when the pinyin has no row and the character no catch-all', () => {
    expect(lookup('a1,')[0]!.hanViet).toEqual([]);
    expect(hanVietOf('長', null)).toEqual([]);
    expect(hanVietOf('長', 'xyz')).toEqual([]);
    expect(hanVietOf('a', 'a')).toEqual([]);
  });

  it('answers for simplified characters too', () => {
    expect(hanVietOf('长', 'zhǎng')[0]).toBe('trưởng');
    expect(hanVietOf('乐', 'yuè')[0]).toBe('nhạc');
    expect(hanVietOf('这', 'zhè')[0]).toBe('giá');
    expect(hanVietOf('说', 'shuō')[0]).toBe('thuyết');
    expect(lookup('长大')[0]!.hanViet[0]).toBe('trưởng');
  });
});

describe('coverage on the sample sentences (H3)', () => {
  function coverage(texts: string[]) {
    let han = 0;
    let found = 0;
    const missing = new Set<string>();
    for (const text of texts) {
      for (const c of lookup(text)) {
        if (!c.isHan) continue;
        han++;
        if (c.hanViet.length) found++;
        else missing.add(`${c.char}(${c.pinyin})`);
      }
    }
    return { han, found, pct: (found / han) * 100, missing: [...missing] };
  }

  const traditional = coverage(sentences);
  const simplified = coverage(sentences.map((s) => toSimplified(s).join('')));

  it('finds a reading for at least 95% of the characters, traditional and simplified', () => {
    console.log(`hanViet traditional: ${traditional.found}/${traditional.han} = ${traditional.pct.toFixed(1)}%`);
    console.log(`hanViet simplified: ${simplified.found}/${simplified.han} = ${simplified.pct.toFixed(1)}%`);
    if (traditional.missing.length) console.log(`no Hán Việt (traditional): ${traditional.missing.join(' ')}`);
    if (simplified.missing.length) console.log(`no Hán Việt (simplified): ${simplified.missing.join(' ')}`);
    expect(traditional.pct).toBeGreaterThanOrEqual(95);
    expect(simplified.pct).toBeGreaterThanOrEqual(95);
  });
});
