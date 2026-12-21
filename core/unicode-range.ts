// Helpers for CSS `unicode-range` strings ("U+3401,U+3d18-3d19"), shared by renderers that load fonts by chunk.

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
  // Index of the chunk that covers the code point, or undefined.
  find(codepoint: number): number | undefined;
}

// Build a lookup over many chunks. Ranges are sorted once; each lookup is a binary search.
export function buildChunkIndex(ranges: readonly string[]): ChunkIndex {
  const flat: (CodepointRange & { chunk: number })[] = [];
  ranges.forEach((range, chunk) => {
    for (const r of parseUnicodeRange(range)) flat.push({ ...r, chunk });
  });
  flat.sort((a, b) => a.start - b.start);
  return {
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
export function chunksForText(text: string, index: ChunkIndex, into: Set<number> = new Set()): Set<number> {
  for (const ch of text) {
    const cp = ch.codePointAt(0)!;
    if (cp < 0x2e80) continue; // below the CJK blocks: not in this font's chunks
    const chunk = index.find(cp);
    if (chunk !== undefined) into.add(chunk);
  }
  return into;
}
