import { Converter } from 'opencc-js/t2cn';

// `t2cn` (not the full build) keeps the bundle small. `tw` covers the Taiwan standard forms.
const convert = Converter({ from: 'tw', to: 'cn' });

const charCache = new Map<string, string>();

/** Convert one character alone: no phrase can match, so the length cannot change. */
function convertChar(ch: string): string {
  let out = charCache.get(ch);
  if (out === undefined) {
    out = convert(ch);
    charCache.set(ch, out);
  }
  return out;
}

/**
 * Traditional -> simplified, one code point in, one code point out (C2).
 * The whole text is converted at once so OpenCC can use its context; if that changes the
 * number of characters, the text is converted character by character instead. If even that
 * cannot keep the length, the original character stays (the caller then reads it directly).
 */
export function toSimplified(text: string): string[] {
  const chars = Array.from(text);
  const whole = Array.from(convert(text));
  if (whole.length === chars.length) return whole;
  return chars.map((ch) => {
    const one = convertChar(ch);
    return Array.from(one).length === 1 ? one : ch;
  });
}
