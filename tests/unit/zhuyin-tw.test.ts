import { describe, expect, it } from 'vitest';
import polyphones from '../fixtures/polyphones.json';
import before from '../fixtures/reading-before-taiwan.json';
import taiwan from '../fixtures/zhuyin-taiwan.json';
import { lookup, pinyinToZhuyin } from '../../core/reading';
import { TAIWAN_ZHUYIN_OVERRIDES } from '../../core/reading/overrides';
import { SIMPLIFIED_ONLY, TW_CHARS, TW_PHRASES } from '../../core/reading/zhuyin-tw-data';
import { applyTaiwan, KEEP_CORE, MAX_PHRASE } from '../../core/reading/zhuyin-tw-rule';

const sentences = (polyphones as [string, unknown][]).map(([s]) => s);
const han = (text: string) => lookup(text).filter((r) => r.isHan);
const zhuyin = (text: string) => han(text).map((r) => r.zhuyin).join(' ');
/** Where the zhuyin is not the Mainland one: [character, Mainland, Taiwan]. */
const changes = (text: string) =>
  han(text)
    .map((r) => [r.char, r.pinyin && pinyinToZhuyin(r.pinyin), r.zhuyin])
    .filter(([, mainland, now]) => mainland !== now);

describe('Taiwan zhuyin (#14)', () => {
  // `reading-before-taiwan.json` is what `lookup` answered before the Taiwan layer existed.
  it.each(before)('AC1: pinyin and Hán Việt are what they were: $text', (row) => {
    const r = han(row.text);
    expect(r.map((c) => c.pinyin).join(' ')).toBe(row.pinyin);
    expect(r.map((c) => c.hanViet.join('/') || '-').join(' ')).toBe(row.hanViet);
  });

  it('AC1: the snapshot covers the whole polyphone fixture', () => {
    expect(before.map((row) => row.text)).toEqual(sentences);
  });

  it('AC1: one entry can hold Mainland pinyin and Taiwan zhuyin', () => {
    expect(lookup('垃圾').map((r) => [r.pinyin, r.zhuyin])).toEqual([['lā', 'ㄌㄜˋ'], ['jī', 'ㄙㄜˋ']]);
  });

  it('AC2: the table has 20 words', () => expect(taiwan.words).toHaveLength(20));
  it.each(taiwan.words)('AC2: %s is %s', (word, expected) => {
    expect(zhuyin(word!)).toBe(expected);
  });

  it.each(sentences)('AC3: the only differences from Mainland are the listed ones: %s', (text) => {
    expect(changes(text)).toEqual((taiwan.changes as Record<string, string[][]>)[text] ?? []);
  });
  it.each(taiwan.sentences)('AC3: %s', (text, expected) => {
    expect(zhuyin(text!)).toBe(expected);
  });

  it.each(before)('AC4: simplified text keeps its zhuyin: $simplified', (row) => {
    expect(zhuyin(row.simplified)).toBe(row.simplifiedZhuyin);
  });
  it('AC4: one simplified-only character keeps the whole text Mainland, shared characters included', () => {
    expect(changes('研究')).not.toEqual([]);
    expect(changes('他们研究企鹅')).toEqual([]);
  });

  it('AC5: 一 and 不 keep the reading of the core', () => {
    const text = '一個人不是一定不對，一起不一樣，一丁不識，第一天不要';
    const kept = han(text).filter((r) => KEEP_CORE.has(r.char));
    expect(kept).toHaveLength(11);
    for (const r of kept) expect(r.zhuyin).toBe(pinyinToZhuyin(r.pinyin!));
  });
});

describe('applyTaiwan', () => {
  const tables = {
    chars: new Map([['丁', 'D']]),
    phrases: new Map([['甲乙', [['a', 'b']]], ['乙丙', [['x', 'c'], ['y', 'c']]], ['甲乙丙', [['a', 'z', 'c']]]]),
  };
  it('keeps the reading of the core when any phrase over the character allows it', () => {
    expect(applyTaiwan(['甲', '乙', '丙'], ['a', 'y', 'c'], tables)).toEqual(['a', 'y', 'c']);
  });
  it('otherwise takes the longest phrase, then the character table, then the core', () => {
    expect(applyTaiwan(['甲', '乙', '丙'], ['a', 'q', 'c'], tables)).toEqual(['a', 'z', 'c']);
    expect(applyTaiwan(['丁', '戊'], ['q', 'q'], tables)).toEqual(['D', 'q']);
  });
  it('leaves a position with no reading alone and matches no phrase across it', () => {
    expect(applyTaiwan(['甲', '，', '乙'], ['q', null, 'q'], tables)).toEqual(['q', null, 'q']);
    expect(applyTaiwan(['丁'], [null], tables)).toEqual([null]);
  });
});

describe('Taiwan data', () => {
  it('every override row is proved by a sentence and has one syllable per character', () => {
    for (const [phrase, reading] of Object.entries(TAIWAN_ZHUYIN_OVERRIDES)) {
      expect(taiwan.sentences.some(([s]) => s!.includes(phrase)), `no sentence contains ${phrase}`).toBe(true);
      expect(reading.split(' '), phrase).toHaveLength(Array.from(phrase).length);
    }
  });

  it('the generated rows are well formed: syllables match characters, neutral tone comes first', () => {
    const bad: string[] = [];
    for (const row of TW_PHRASES.split('\n')) {
      const [phrase, readings] = row.split('\t') as [string, string];
      const length = Array.from(phrase).length;
      if (length < 2 || length > MAX_PHRASE || readings.split('|').some((r) => r.split(' ').length !== length)) bad.push(row);
    }
    for (const row of TW_CHARS.split('\n')) if (!/^\p{Script=Han}˙?[ㄅ-ㄩ]+[ˊˇˋ]?$/u.test(row)) bad.push(row);
    expect(bad).toEqual([]);
    expect(/[ㄅ-ㄩ]˙(?=[ |\n]|$)/.test(TW_PHRASES)).toBe(false);
  });

  it('characters both systems write the same are not simplified-only', () => {
    for (const ch of '研究企里后干台只') expect(SIMPLIFIED_ONLY.includes(ch), ch).toBe(false);
    for (const ch of '国这们说') expect(SIMPLIFIED_ONLY.includes(ch), ch).toBe(true);
  });
});
