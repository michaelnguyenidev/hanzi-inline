/**
 * Pronunciation fixes, Mainland standard. Key: a SIMPLIFIED phrase (the text is converted
 * before the lookup). Value: pinyin with tone marks, one syllable per character, space-separated.
 * Every row must be proved by at least one sentence in `tests/fixtures/polyphones.json`
 * (`tests/unit/reading.test.ts` checks it). Do not edit an answer in the fixture to fit a row here.
 */
export const MAINLAND_OVERRIDES: Record<string, string> = {
  得好好: 'děi hǎo hǎo',
  得很: 'de hěn',
  还给: 'huán gěi',
  选为: 'xuǎn wéi',
  教书: 'jiāo shū',
  有空: 'yǒu kòng',
  藏起来: 'cáng qǐ lái',
  调整: 'tiáo zhěng',
  银行: 'yín háng',
};

/**
 * Fixes for the Taiwan zhuyin. Key: the phrase as written in TRADITIONAL characters. Value: zhuyin, one syllable per
 * character, space-separated, neutral tone first (`˙ㄉㄜ`). A row replaces the dictionary's readings of that phrase.
 * Every row must be proved by a sentence in `tests/fixtures/zhuyin-taiwan.json` (`tests/unit/zhuyin-tw.test.ts` checks it).
 */
export const TAIWAN_ZHUYIN_OVERRIDES: Record<string, string> = {
  明朝: 'ㄇㄧㄥˊ ㄔㄠˊ',
  端的: 'ㄉㄨㄢ ˙ㄉㄜ',
  藏起來: 'ㄘㄤˊ ㄑㄧˇ ㄌㄞˊ',
};

const TURNS_INTO: ReadonlySet<string> = new Set(['白', '黄', '旧', '硬', '皱', '亮']);

/**
 * 髮 (hair) is fà, and pinyin-pro often answers fā, the reading of 發 (send). Changes `fā` only, so the neutral
 * tone of 頭髮 stays. A `MAINLAND_OVERRIDES` row cannot do this: simplified writes both as 发, and a row 理发
 * would also take 管理发展. So: 髮 as written is hair, and a written 发 is hair in 理发 and 洗发 when 理 or 洗
 * starts a word and 发 is in that word or is a word alone, except before what washing turns a thing into
 * (洗发白: 发 is "turn" there). `chars` is the text as written, `simplified` and `pinyin` are aligned with it,
 * one entry per code point.
 */
export function fixHairPinyin(chars: readonly string[], simplified: readonly string[], pinyin: readonly string[]): string[] {
  let words: { start: number; length: number }[] | undefined; // the word over each code point, cut only if needed
  return pinyin.map((py, i) => {
    if (py !== 'fā') return py;
    if (chars[i] === '髮') return 'fà';
    if (chars[i] !== '发' || (simplified[i - 1] !== '理' && simplified[i - 1] !== '洗')) return py;
    if (simplified[i - 1] === '洗' && TURNS_INTO.has(simplified[i + 1] ?? '')) return py;
    words ??= wordsByCodePoint(simplified.join(''));
    const verb = words[i - 1]!;
    const hair = words[i]!;
    return verb.start === i - 1 && (hair === verb || (hair.start === i && hair.length === 1)) ? 'fà' : py;
  });
}

function wordsByCodePoint(text: string): { start: number; length: number }[] {
  const out: { start: number; length: number }[] = [];
  for (const { segment } of new Intl.Segmenter('zh', { granularity: 'word' }).segment(text)) {
    const word = { start: out.length, length: Array.from(segment).length };
    for (let i = 0; i < word.length; i++) out.push(word);
  }
  return out;
}
