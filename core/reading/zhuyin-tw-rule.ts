// The rule of the Taiwan layer, without its data. No imports: scripts/build-zhuyin-tw.mjs runs this same file to
// decide which phrases the data needs.

export const MAX_PHRASE = 8;
/** Tone changes of 一 and 不 are the core's job; the source mixes them into its phrases. */
export const KEEP_CORE: ReadonlySet<string> = new Set(['一', '不']);

export interface TaiwanTables {
  /** character -> its Taiwan reading, only where the core's reading of it is not used in Taiwan */
  chars: ReadonlyMap<string, string>;
  /** phrase (2 to `MAX_PHRASE` characters) -> its readings, each with one syllable per character */
  phrases: ReadonlyMap<string, readonly (readonly string[])[]>;
}

/**
 * `chars` is the text, one code point each; `core` is the core's zhuyin at the same positions, `null` where it has none
 * (that stays `null`).
 *
 * The core knows the context, so its reading stays wherever ANY phrase over the character allows it: 好 in 他很好學 is
 * ㄏㄠˋ because 好學 allows it, even though 很好 does not. Otherwise the longest phrase decides, then the character table.
 */
export function applyTaiwan(
  chars: readonly string[],
  core: readonly (string | null)[],
  tables: TaiwanTables,
): (string | null)[] {
  const allowed = new Set<number>();
  const longest = new Map<number, { length: number; zhuyin: string }>();
  for (let from = 0; from < chars.length; from++) {
    if (core[from] === null) continue;
    let phrase = chars[from]!;
    for (let length = 2; length <= MAX_PHRASE && from + length <= chars.length; length++) {
      if (core[from + length - 1] === null) break; // punctuation or Latin: no phrase goes across
      phrase += chars[from + length - 1]!;
      const readings = tables.phrases.get(phrase);
      if (!readings) continue;
      for (let k = 0; k < length; k++) {
        const at = from + k;
        if (readings.some((r) => r[k] === core[at])) allowed.add(at);
        else if (length > (longest.get(at)?.length ?? 0)) longest.set(at, { length, zhuyin: readings[0]![k]! });
      }
    }
  }
  return chars.map((ch, i) => {
    const own = core[i]!;
    if (own === null || KEEP_CORE.has(ch) || allowed.has(i)) return own;
    return longest.get(i)?.zhuyin ?? tables.chars.get(ch) ?? own;
  });
}
