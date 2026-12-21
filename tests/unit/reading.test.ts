import { describe, expect, it } from 'vitest';
import polyphones from '../fixtures/polyphones.json';
import { lookup, pinyinToZhuyin, toSimplified } from '../../core/reading';
import { MAINLAND_OVERRIDES } from '../../core/reading/overrides';

type Sample = [string, [string, string][]];
const samples = polyphones as Sample[];

/** Score a sample: the pairs are matched to the sentence in order of appearance. */
function score(sentence: string, pairs: [string, string][]) {
  const result = lookup(sentence);
  const wrong: string[] = [];
  let cursor = 0;
  let right = 0;
  for (const [ch, expected] of pairs) {
    const i = result.findIndex((r, idx) => idx >= cursor && r.char === ch);
    if (i < 0) throw new Error(`fixture error: ${ch} not found in ${sentence}`);
    cursor = i + 1;
    if (result[i]!.pinyin === expected) right++;
    else wrong.push(`${sentence} ${ch}: got ${result[i]!.pinyin}, want ${expected}`);
  }
  return { right, wrong };
}

describe('lookup', () => {
  it('keeps length and order, passes non-Han through untouched (C1)', () => {
    const text = 'abc 123，你好!𠀀 x';
    const r = lookup(text);
    expect(r.map((c) => c.char).join('')).toBe(text);
    expect(r).toHaveLength(Array.from(text).length);
    for (const c of r.filter((c) => !c.isHan)) expect([c.pinyin, c.zhuyin, c.hanViet]).toEqual([null, null, []]);
    expect(r.filter((c) => c.isHan).map((c) => c.char)).toEqual(['你', '好', '𠀀']);
    expect(lookup('')).toEqual([]);
  });

  it('gives pinyin with tone marks and zhuyin for a Han character', () => {
    expect(lookup('你')[0]).toMatchObject({ char: '你', isHan: true, pinyin: 'nǐ', zhuyin: 'ㄋㄧˇ' });
  });

  it('reads traditional text through simplified (C2)', () => {
    expect(lookup('我們').map((c) => c.pinyin)).toEqual(['wǒ', 'men']);
  });
});

describe('toSimplified (C2)', () => {
  it('returns one code point per input code point, for any text', () => {
    for (const text of ['我們得到了很多幫助', '滑鼠軟體', 'abc 資料庫 𠀀', '']) {
      expect(toSimplified(text)).toHaveLength(Array.from(text).length);
    }
  });
});

describe('polyphone fixture (C3)', () => {
  it('scores at least 84% and prints it', () => {
    let right = 0;
    let total = 0;
    const wrong: string[] = [];
    for (const [sentence, pairs] of samples) {
      const s = score(sentence, pairs);
      right += s.right;
      total += pairs.length;
      wrong.push(...s.wrong);
    }
    const pct = (right / total) * 100;
    console.log(`polyphones: ${right}/${total} = ${pct.toFixed(1)}%`);
    if (wrong.length) console.log(`still wrong:\n${wrong.join('\n')}`);
    expect(pct).toBeGreaterThanOrEqual(84);
  });
});

describe('overrides (C4)', () => {
  it('every row is proved by a sentence in the fixture', () => {
    const simplified = samples.map(([s]) => toSimplified(s).join(''));
    for (const phrase of Object.keys(MAINLAND_OVERRIDES)) {
      expect(simplified.some((s) => s.includes(phrase)), `no fixture sentence contains ${phrase}`).toBe(true);
    }
  });

  it('every row has one pinyin syllable per character', () => {
    for (const [phrase, py] of Object.entries(MAINLAND_OVERRIDES)) {
      expect(py.split(' '), phrase).toHaveLength(Array.from(phrase).length);
    }
  });
});

describe('pinyinToZhuyin (C5)', () => {
  const syllables: [string, string][] = [
    // initials
    ['bā', 'ㄅㄚ'], ['pó', 'ㄆㄛˊ'], ['mǎ', 'ㄇㄚˇ'], ['fù', 'ㄈㄨˋ'], ['dì', 'ㄉㄧˋ'], ['tī', 'ㄊㄧ'],
    ['nǐ', 'ㄋㄧˇ'], ['lǜ', 'ㄌㄩˋ'], ['gē', 'ㄍㄜ'], ['kě', 'ㄎㄜˇ'], ['hē', 'ㄏㄜ'], ['jī', 'ㄐㄧ'],
    ['qī', 'ㄑㄧ'], ['xī', 'ㄒㄧ'], ['zhī', 'ㄓ'], ['chī', 'ㄔ'], ['shī', 'ㄕ'], ['rì', 'ㄖˋ'],
    ['zī', 'ㄗ'], ['cí', 'ㄘˊ'], ['sī', 'ㄙ'],
    // simple finals
    ['ā', 'ㄚ'], ['ō', 'ㄛ'], ['é', 'ㄜˊ'], ['ǎi', 'ㄞˇ'], ['èi', 'ㄟˋ'], ['āo', 'ㄠ'], ['ōu', 'ㄡ'],
    ['ān', 'ㄢ'], ['ēn', 'ㄣ'], ['áng', 'ㄤˊ'], ['ēng', 'ㄥ'], ['ér', 'ㄦˊ'], ['ê̄', 'ㄝ'], ['ế', 'ㄝˊ'],
    // i- finals and the y- forms
    ['yī', 'ㄧ'], ['yǎ', 'ㄧㄚˇ'], ['yo', '˙ㄧㄛ'], ['yě', 'ㄧㄝˇ'], ['yào', 'ㄧㄠˋ'], ['yǒu', 'ㄧㄡˇ'],
    ['yán', 'ㄧㄢˊ'], ['yīn', 'ㄧㄣ'], ['yáng', 'ㄧㄤˊ'], ['yíng', 'ㄧㄥˊ'], ['yòng', 'ㄩㄥˋ'],
    ['liǎo', 'ㄌㄧㄠˇ'], ['liú', 'ㄌㄧㄡˊ'], ['jiān', 'ㄐㄧㄢ'], ['xīn', 'ㄒㄧㄣ'], ['liàng', 'ㄌㄧㄤˋ'],
    ['qīng', 'ㄑㄧㄥ'], ['xióng', 'ㄒㄩㄥˊ'], ['diē', 'ㄉㄧㄝ'], ['jiāo', 'ㄐㄧㄠ'],
    // u- finals and the w- forms
    ['wū', 'ㄨ'], ['wā', 'ㄨㄚ'], ['wǒ', 'ㄨㄛˇ'], ['wài', 'ㄨㄞˋ'], ['wèi', 'ㄨㄟˋ'], ['wǎn', 'ㄨㄢˇ'],
    ['wēn', 'ㄨㄣ'], ['wáng', 'ㄨㄤˊ'], ['wēng', 'ㄨㄥ'], ['kù', 'ㄎㄨˋ'], ['guā', 'ㄍㄨㄚ'], ['guó', 'ㄍㄨㄛˊ'],
    ['kuài', 'ㄎㄨㄞˋ'], ['huì', 'ㄏㄨㄟˋ'], ['duì', 'ㄉㄨㄟˋ'], ['guān', 'ㄍㄨㄢ'], ['dūn', 'ㄉㄨㄣ'],
    ['huáng', 'ㄏㄨㄤˊ'], ['zhōng', 'ㄓㄨㄥ'], ['dōng', 'ㄉㄨㄥ'], ['zuò', 'ㄗㄨㄛˋ'], ['chuāng', 'ㄔㄨㄤ'],
    // ü finals, with j/q/x written as u and l/n written as ü
    ['yú', 'ㄩˊ'], ['yuè', 'ㄩㄝˋ'], ['yuán', 'ㄩㄢˊ'], ['yūn', 'ㄩㄣ'], ['jù', 'ㄐㄩˋ'], ['quē', 'ㄑㄩㄝ'],
    ['xuǎn', 'ㄒㄩㄢˇ'], ['jūn', 'ㄐㄩㄣ'], ['nǚ', 'ㄋㄩˇ'], ['lüè', 'ㄌㄩㄝˋ'], ['nüè', 'ㄋㄩㄝˋ'],
    // the five tones; neutral tone is a dot before, first tone has no mark
    ['mā', 'ㄇㄚ'], ['má', 'ㄇㄚˊ'], ['mǎ', 'ㄇㄚˇ'], ['mà', 'ㄇㄚˋ'], ['ma', '˙ㄇㄚ'],
    ['le', '˙ㄌㄜ'], ['de', '˙ㄉㄜ'], ['zhe', '˙ㄓㄜ'],
    // syllables with no vowel
    ['m', '˙ㄇ'], ['ń', 'ㄋˊ'], ['ǹg', 'ㄫˋ'],
  ];

  it.each(syllables)('%s -> %s', (py, zhuyin) => {
    expect(pinyinToZhuyin(py)).toBe(zhuyin);
  });

  it('refuses what is not a syllable', () => {
    expect(pinyinToZhuyin('')).toBeNull();
    expect(pinyinToZhuyin('abc1')).toBeNull();
    expect(pinyinToZhuyin('xyz')).toBeNull();
  });

  // zhuyin of every distinct answer in the fixture, written out by hand
  const fixtureZhuyin: Record<string, string> = {
    zhe: '˙ㄓㄜ', zhǎng: 'ㄓㄤˇ', zhù: 'ㄓㄨˋ', zháo: 'ㄓㄠˊ', le: '˙ㄌㄜ', hái: 'ㄏㄞˊ', děi: 'ㄉㄟˇ',
    dé: 'ㄉㄜˊ', de: '˙ㄉㄜ', liǎo: 'ㄌㄧㄠˇ', háng: 'ㄏㄤˊ', xíng: 'ㄒㄧㄥˊ', cháng: 'ㄔㄤˊ', lè: 'ㄌㄜˋ',
    huán: 'ㄏㄨㄢˊ', wèi: 'ㄨㄟˋ', wéi: 'ㄨㄟˊ', yuè: 'ㄩㄝˋ', zhòng: 'ㄓㄨㄥˋ', chóng: 'ㄔㄨㄥˊ',
    jiāo: 'ㄐㄧㄠ', jiào: 'ㄐㄧㄠˋ', huì: 'ㄏㄨㄟˋ', kuài: 'ㄎㄨㄞˋ', hào: 'ㄏㄠˋ', hǎo: 'ㄏㄠˇ',
    jué: 'ㄐㄩㄝˊ', chā: 'ㄔㄚ', chà: 'ㄔㄚˋ', chāi: 'ㄔㄞ', dōu: 'ㄉㄡ', dū: 'ㄉㄨ', kōng: 'ㄎㄨㄥ',
    kòng: 'ㄎㄨㄥˋ', cáng: 'ㄘㄤˊ', zàng: 'ㄗㄤˋ', diào: 'ㄉㄧㄠˋ', tiáo: 'ㄊㄧㄠˊ', lā: 'ㄌㄚ', jī: 'ㄐㄧ',
  };

  it('is right for every answer in the polyphone fixture', () => {
    const distinct = new Set(samples.flatMap(([, pairs]) => pairs.map(([, py]) => py)));
    for (const py of distinct) {
      expect(fixtureZhuyin[py], `no hand-written zhuyin for ${py}`).toBeDefined();
      expect(pinyinToZhuyin(py), py).toBe(fixtureZhuyin[py]);
    }
    expect(Object.keys(fixtureZhuyin).sort()).toEqual([...distinct].sort());
  });
});
