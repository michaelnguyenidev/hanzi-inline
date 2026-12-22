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
