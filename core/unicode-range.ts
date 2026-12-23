// Which files of a font a text needs, from CSS `unicode-range` strings ("U+3401,U+3d18-3d19"). Pure: also used by the build
// (`scripts/font-files.ts`), so its imports, if it ever has any, must work in Node.

/** One file of a font, as listed in the `chunks.json` of its folder in the package. A font in one file has no `range`. */
export interface FontChunk {
  file: string;
  range?: string; // CSS unicode-range
}

const FIRST_CJK = 0x2e80;
/** What a font in one file is used for: with Latin too, a page with no Chinese text would read all its megabytes. */
export const CJK_RANGE = 'U+2E80-10FFFF';

export interface CodepointRange {
  start: number;
  end: number;
}

export function parseUnicodeRange(range: string): CodepointRange[] {
  const out: CodepointRange[] = [];
  for (const part of range.split(',')) {
    const m = /^\s*U\+([0-9a-f]+)(?:-([0-9a-f]+))?\s*$/i.exec(part);
    if (!m) continue;
    const start = parseInt(m[1]!, 16);
    out.push({ start, end: m[2] ? parseInt(m[2], 16) : start });
  }
  return out;
}

export interface ChunkIndex {
  size: number; // how many chunks there are
  // Index of the chunk that covers the code point, or undefined.
  find(codepoint: number): number | undefined;
}

// Build a lookup over many chunks. Ranges are sorted once; each lookup is a binary search, so no two may overlap.
export function buildChunkIndex(chunks: readonly Pick<FontChunk, 'range'>[]): ChunkIndex {
  const flat: (CodepointRange & { chunk: number })[] = [];
  chunks.forEach(({ range = CJK_RANGE }, chunk) => {
    for (const r of parseUnicodeRange(range)) flat.push({ ...r, chunk });
  });
  flat.sort((a, b) => a.start - b.start);
  return {
    size: chunks.length,
    find(codepoint) {
      let lo = 0;
      let hi = flat.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const r = flat[mid]!;
        if (codepoint < r.start) hi = mid - 1;
        else if (codepoint > r.end) lo = mid + 1;
        else return r.chunk;
      }
      return undefined;
    },
  };
}

// The set of chunk indexes needed to draw every code point of `text`.
export function chunksForText(text: string, index: ChunkIndex): Set<number> {
  const needed = new Set<number>();
  for (const ch of text) {
    if (needed.size === index.size) break; // a font in one file: the first Chinese character is enough
    const cp = ch.codePointAt(0)!;
    if (cp < FIRST_CJK) continue; // Latin and symbols are not worth a wait: the browser reads their file, if there is one, when it draws them
    const chunk = index.find(cp);
    if (chunk !== undefined) needed.add(chunk);
  }
  return needed;
}
