import { HANVIET_DATA } from './hanviet-data';

/** char -> (pinyin with tone digit, or `*` for any reading) -> Hán Việt readings, first one is the default. */
let table: Map<string, Map<string, string[]>> | undefined;

function load(): Map<string, Map<string, string[]>> {
  if (table) return table;
  table = new Map();
  for (const row of HANVIET_DATA.split('\n')) {
    const [ch, ...entries] = row.split('\t');
    const byPinyin = new Map<string, string[]>();
    for (const entry of entries) {
      const eq = entry.indexOf('=');
      byPinyin.set(entry.slice(0, eq), entry.slice(eq + 1).split(','));
    }
    table.set(ch!, byPinyin);
  }
  return table;
}

const TONE: Record<string, string> = { '\u0304': '1', '\u0301': '2', '\u030c': '3', '\u0300': '4' };

/**
 * Pinyin with tone marks (`zhǎng`, `lǜ`) to the key the data uses (`zhang3`, `lu:4`).
 * No tone mark is the neutral tone, which the data writes as 5 (pinyin-pro would call it 0).
 */
export function toNumberedPinyin(py: string): string {
  let out = '';
  let tone = '5';
  for (const c of py.normalize('NFD')) {
    if (c in TONE) tone = TONE[c]!;
    else if (c === '\u0308') out += ':'; // ü is written u: (lu:4)
    else if (/\p{M}/u.test(c)) continue; // any other mark, such as the circumflex of ê
    else out += c;
  }
  return out + tone;
}

/**
 * Tone changes the data does not list: it has 不 as bù only, pinyin-pro answers 不是 `bú` and 好不好 `bu`; it has
 * hair 髮 as fà only, and 頭髮 reads it with the neutral tone. Only the key for Hán Việt changes, never the pinyin
 * shown. 一 needs no entry, the data reads it `*`.
 */
const CITATION_KEY: Record<string, Record<string, string>> = {
  不: { bu2: 'bu4', bu5: 'bu4' },
  髮: { fa5: 'fa4' },
  发: { fa5: 'fa4' },
};

/**
 * Hán Việt readings of one character read as `pinyin` (tone marks). The key is the original
 * character plus its pinyin, so a polyphone picks its own reading (長 zhǎng trưởng, 長 cháng trường).
 * A character the data reads one way whatever the pinyin falls back to that reading.
 * Empty when the character is not in the data.
 */
export function hanVietOf(ch: string, pinyin: string | null): string[] {
  const byPinyin = load().get(ch);
  if (!byPinyin) return [];
  const key = pinyin ? toNumberedPinyin(pinyin) : undefined;
  const exact = key ? byPinyin.get(CITATION_KEY[ch]?.[key] ?? key) : undefined;
  return exact ?? byPinyin.get('*') ?? [];
}
