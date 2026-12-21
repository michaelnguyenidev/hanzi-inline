/** One input character (one code point) with its readings. */
export interface ReadingChar {
  /** The character exactly as it was in the input. */
  char: string;
  isHan: boolean;
  /** Pinyin with tone marks (`zhǎng`); neutral tone has no mark. `null` for anything that is not read. */
  pinyin: string | null;
  /** Zhuyin (`ㄓㄤˇ`); first tone has no mark, neutral tone is `˙` before the syllable. `null` when there is no reading. */
  zhuyin: string | null;
  /**
   * Hán Việt readings (`trưởng`), first one is the default. Looked up by the original character plus its
   * pinyin, so a polyphone picks its own reading. Empty for anything that is not Han or not in the data.
   */
  hanViet: string[];
}
