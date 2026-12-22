// Splits one zhuyin syllable for the Taiwan book layout: the symbols go in a column, the tone mark to the right of it.
// The neutral-tone dot is written first and stays on top of the column. Pure.

export interface ZhuyinParts {
  /** The column, one symbol per line. */
  base: string;
  /** ˊ ˇ ˋ, or '' for the first and the neutral tone. */
  tone: string;
}

const TONE_AT_END = /[ˊˇˋ]$/;

export function zhuyinParts(zhuyin: string): ZhuyinParts {
  const tone = TONE_AT_END.exec(zhuyin)?.[0] ?? '';
  return { base: [...zhuyin.slice(0, zhuyin.length - tone.length)].join('\n'), tone };
}
