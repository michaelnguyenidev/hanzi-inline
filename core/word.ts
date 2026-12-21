// Word boundary around one position in a string. Pure: no DOM, no storage, no network.
// Boundaries come from Intl.Segmenter (ICU dictionary, built into Chrome): it reads Traditional as well as
// Simplified, costs no bytes in the package, and does not depend on the pronunciation library.

export interface WordAround {
  /** The slice of the input that was segmented (a window around the position, never cut inside a surrogate pair). */
  window: string;
  /** UTF-16 offsets of the word inside `window`. */
  start: number;
  end: number;
}

const RADIUS = 64; // UTF-16 units on each side; a word is never that long, and it bounds the work per hover

let segmenter: Intl.Segmenter | null | undefined;

function getSegmenter(): Intl.Segmenter | null {
  if (segmenter === undefined) {
    try {
      segmenter = new Intl.Segmenter('zh', { granularity: 'word' });
    } catch {
      segmenter = null;
    }
  }
  return segmenter;
}

const isLow = (code: number) => code >= 0xdc00 && code <= 0xdfff;
const isHigh = (code: number) => code >= 0xd800 && code <= 0xdbff;

/**
 * The word of `text` that contains UTF-16 offset `index`. When the engine has no segmenter,
 * or finds no segment there, the word is the single code point at `index`.
 */
export function wordAround(text: string, index: number): WordAround {
  let from = Math.max(0, index - RADIUS);
  let to = Math.min(text.length, index + RADIUS);
  if (from > 0 && isLow(text.charCodeAt(from))) from--;
  if (to < text.length && isHigh(text.charCodeAt(to - 1))) to++;
  const window = text.slice(from, to);
  const rel = index - from;

  const single = (): WordAround => {
    const size = String.fromCodePoint(window.codePointAt(rel) ?? 0x20).length;
    return { window, start: rel, end: rel + size };
  };

  const seg = getSegmenter();
  if (!seg) return single();
  for (const s of seg.segment(window)) {
    if (s.index <= rel && rel < s.index + s.segment.length) {
      return { window, start: s.index, end: s.index + s.segment.length };
    }
  }
  return single();
}
