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

/** What a thing turns into: 洗发白, 剪了发黄的照片, 洗了发黑的衣服. 发 is "turn" there. */
const TURNS_INTO: ReadonlySet<string> = new Set(['白', '黄', '旧', '硬', '皱', '亮', '黑']);

/**
 * Words for hair, or for what goes on it, whose 发 pinyin-pro reads `fā`. One 发 in each, and no character outside
 * the BMP: string indexes of these words are used as code point indexes.
 */
const HAIR_WORDS: readonly string[] = [
  '染发', '金发', '黑发', '秀发', '束发', '植发', '护发', '护发素', '发胶', '喷发胶', '发夹', '发丝',
  '发质', '发根', '发根部', '发梢', '发带', '发箍', '发量', '发色', '发饰', '发膜', '发蜡',
];

/** Not hair, though the segmenter cuts them so that the hair word looks whole: 拉黑 + 发, 本金 + 发, 发 + 丝巾. */
const LOOKS_LIKE_HAIR: readonly string[] = [
  '拉黑发', '本金发', '群发量', '日发量', '首发量', '收发量', '印发量', '核发量', '投发量', '单发量', '递发量',
  '订单发量', '快递发量', '发带货', '发丝巾', '发质检', '发质保', '发质押', '发色团', '发色剂',
];

/**
 * Cutting, then a word that starts with 发: pinyin-pro reads that 发 fà, as in 剪发. A list, not a rule on 剪: 剪发布 is
 * also the cape worn for a haircut.
 */
const CUT_AND_SEND: readonly string[] = ['剪发票', '裁剪发布', '修剪发布'];

/** The verbs besides 理 that take 发 (hair) as their object. */
const HAIR_VERBS: ReadonlySet<string> = new Set('洗染剪烫');

/** What may stand between such a verb and 发: 理个发, 洗了发, 理一次发. */
const BETWEEN: ReadonlySet<string> = new Set('了过完好个一两几次回趟下');
/** After 洗 or 剪 these two also mean "done, then send": 洗完发朋友圈, 视频剪好发群里. */
const DONE: ReadonlySet<string> = new Set('完好');

/** After 染, 剪 or 烫 these make 发 "send": 剪了发给我, 熨烫了发货. */
const SENT: ReadonlySet<string> = new Set('给到往货');

/** 按理 and 照理 are "by rights" (按理发工资), unless a barber's word follows (按理发店的规定). */
const BARBER: ReadonlySet<string> = new Set('店师厅馆室廊员');

/**
 * 髮 (hair) is fà, and pinyin-pro often answers fā, the reading of 發 (send). Turns `fā` into `fà` for hair, and `fà`
 * back into `fā` in a phrase of `CUT_AND_SEND`. The neutral tone of 頭髮 stays. `MAINLAND_OVERRIDES` rows cannot do
 * the first: simplified writes both as 发, and a row 理发 would also take 管理发展. So: 髮 as written is hair, and a
 * written 发 is hair in a word of `HAIR_WORDS` or after 理 or a verb of `HAIR_VERBS`, where the word boundaries allow
 * it. `chars` is the text as written, `simplified` and `pinyin` are aligned with it, one entry per code point.
 */
export function fixHairPinyin(chars: readonly string[], simplified: readonly string[], pinyin: readonly string[]): string[] {
  let cut: Word[] | undefined; // only if a candidate needs it
  const words = () => (cut ??= wordsByCodePoint(simplified.join('')));
  return pinyin.map((py, i) => {
    if (chars[i] === '髮') return py === 'fā' ? 'fà' : py;
    if (py === 'fà') return cutsThenSends(simplified, i, words) ? 'fā' : py;
    if (py !== 'fā' || chars[i] !== '发') return py;
    return inHairWord(simplified, i, words) || afterVerb(simplified, i, words) ? 'fà' : py;
  });
}

/**
 * Is the 发 at `i` in a word of `HAIR_WORDS`? No word may reach into it from the left (污染发生, 资金发放). On the
 * right, only a word that starts where the hair word does may run past it (金发女郎, but not 金发给).
 */
function inHairWord(text: readonly string[], i: number, words: () => Word[]): boolean {
  return HAIR_WORDS.some((word) => {
    const start = i - word.indexOf('发');
    const end = start + word.length;
    if (!standsAt(text, word, start) || words()[start]!.start !== start) return false;
    const last = words()[end - 1]!;
    if (last.start !== start && last.start + last.length > end) return false;
    return !LOOKS_LIKE_HAIR.some((other) => {
      const from = i - other.indexOf('发');
      if (!standsAt(text, other, from) || words()[from]!.start !== from) return false;
      // 发带货 only where 货 ends a word: 发带货源 and 发带货架 are about headbands.
      const goods = words()[from + 2];
      return other !== '发带货' || goods!.start + goods!.length === from + 3;
    });
  });
}

/** Is the 发 at `i` in a phrase of `CUT_AND_SEND`, and the start of its own word (not 剪发|票根)? */
function cutsThenSends(text: readonly string[], i: number, words: () => Word[]): boolean {
  return CUT_AND_SEND.some((phrase) => standsAt(text, phrase, i - phrase.indexOf('发')) && words()[i]!.start === i);
}

/**
 * Is the 发 at `i` the object of 理, 洗, 染, 剪 or 烫? The verb must start a word, and 发 must be in that word or be a
 * word alone. The guards on what follows are for every verb but 理.
 */
function afterVerb(text: readonly string[], i: number, words: () => Word[]): boolean {
  let at = i - 1;
  while (BETWEEN.has(text[at] ?? '')) at--;
  const next = text[i + 1] ?? '';
  const does = text[at] ?? '';
  if (does !== '理') {
    if (!HAIR_VERBS.has(does) || TURNS_INTO.has(next)) return false;
    if (does !== '洗' && SENT.has(next)) return false;
    if ((does === '洗' || does === '剪') && text.slice(at + 1, i).some((ch) => DONE.has(ch))) return false;
  }
  const verb = words()[at]!;
  const hair = words()[i]!;
  if (verb.start !== at || (hair !== verb && (hair.start !== i || hair.length !== 1))) return false;
  if (text[at] !== '理') return true;
  const byRights = (text[at - 1] === '按' || text[at - 1] === '照') && words()[at - 1]!.length === 1;
  return !byRights || BARBER.has(next);
}

function standsAt(text: readonly string[], word: string, start: number): boolean {
  return start >= 0 && Array.from(word).every((ch, k) => text[start + k] === ch);
}

interface Word {
  start: number;
  length: number;
}

function wordsByCodePoint(text: string): Word[] {
  const out: Word[] = [];
  for (const { segment } of new Intl.Segmenter('zh', { granularity: 'word' }).segment(text)) {
    const word = { start: out.length, length: Array.from(segment).length };
    for (let i = 0; i < word.length; i++) out.push(word);
  }
  return out;
}
