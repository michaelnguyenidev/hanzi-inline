import { TAIWAN_ZHUYIN_OVERRIDES } from './overrides';
import { SIMPLIFIED_ONLY, TW_CHARS, TW_PHRASES } from './zhuyin-tw-data';
import { applyTaiwan, type TaiwanTables } from './zhuyin-tw-rule';

let loaded: (TaiwanTables & { simplifiedOnly: Set<string> }) | undefined;

function load() {
  if (loaded) return loaded;
  const chars = new Map<string, string>();
  for (const row of TW_CHARS.split('\n')) {
    const ch = String.fromCodePoint(row.codePointAt(0)!);
    chars.set(ch, row.slice(ch.length));
  }
  const phrases = new Map<string, string[][]>();
  for (const row of TW_PHRASES.split('\n')) {
    const tab = row.indexOf('\t');
    phrases.set(row.slice(0, tab), row.slice(tab + 1).split('|').map((r) => r.split(' ')));
  }
  for (const [phrase, zhuyin] of Object.entries(TAIWAN_ZHUYIN_OVERRIDES)) phrases.set(phrase, [zhuyin.split(' ')]);
  loaded = { chars, phrases, simplifiedOnly: new Set(SIMPLIFIED_ONLY) };
  return loaded;
}

/**
 * The Taiwan-standard zhuyin of a traditional text, laid over the core's Mainland answer (`applyTaiwan` has the rule).
 * A text with any character that only simplified writing uses keeps the core's zhuyin as a whole.
 */
export function taiwanZhuyin(chars: readonly string[], core: readonly (string | null)[]): (string | null)[] {
  const tables = load();
  if (chars.some((ch) => tables.simplifiedOnly.has(ch))) return [...core];
  return applyTaiwan(chars, core, tables);
}
