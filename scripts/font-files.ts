import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { parseUnicodeRange, type FontChunk } from '../core/unicode-range.ts';
import type { FontEntry, SourceFile } from '../fonts/registry.ts';

// The build's side of the font list (`fonts/registry.ts`): where the files of an entry are on this machine, and what of
// them goes in the package. Every font gets a folder `fonts/<id>/` with its font files, `LICENSE.txt` and `chunks.json`.

export type PackageFile = { relativeDest: string } & ({ absoluteSrc: string } | { contents: string });

const ROOT = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);

export const isRemote = ({ from }: SourceFile) => from.startsWith('https://');

/** Where a source file is on this machine; for an address, where `scripts/fetch-fonts.mjs` puts it. */
export function localPath(file: SourceFile): string {
  if (!isRemote(file)) return path.join(ROOT, file.from);
  return path.join(ROOT, '.cache/fonts', `${file.sha256?.slice(0, 12)}-${path.posix.basename(file.from)}`);
}

/**
 * The faces of a Fontsource stylesheet that hold Chinese: the numbered chunks when there are any, else the one file. The
 * small Latin, Cyrillic… files are left out. A package can have both (Chiron Hei HK): the one file then repeats the chunks.
 */
export function chineseFaces(css: string, name: string): FontChunk[] {
  const faces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].flatMap(([, body]) => {
    const file = /url\(\.\/files\/([^)]+-400-normal\.woff2)\)/.exec(body!)?.[1];
    const range = /unicode-range:\s*([^;]+);/.exec(body!)?.[1]?.trim();
    return file ? [{ file, ...(range && { range }) }] : [];
  });
  const numbered = faces.filter(({ file }) => /-\d+-400-normal\.woff2$/.test(file));
  const found = numbered.length > 0 ? numbered : faces.filter(({ file }) => file.endsWith('-chinese-traditional-400-normal.woff2'));
  if (found.length === 0) throw new Error(`${name}: no font file with Chinese characters`);
  assertNoOverlap(found, name);
  return found;
}

// core/unicode-range.ts finds the one chunk of a character; with two, it would miss one of them.
function assertNoOverlap(chunks: FontChunk[], name: string) {
  if (chunks.length === 1) return;
  const ranges = chunks.flatMap(({ file, range }) => {
    if (!range) throw new Error(`${name}: ${file} has no unicode-range`);
    return parseUnicodeRange(range).map((r) => ({ ...r, file }));
  });
  ranges.sort((a, b) => a.start - b.start);
  ranges.forEach((r, i) => {
    const before = ranges[i - 1];
    if (before && r.start <= before.end) throw new Error(`${name}: ${before.file} and ${r.file} both have U+${r.start.toString(16)}`);
  });
}

/** Everything of a font that goes in the package. */
export function packageFiles(font: FontEntry): PackageFile[] {
  const { source } = font;
  let chunks: FontChunk[];
  let sourceOf: (file: string) => string;
  let license: string;
  if ('npm' in source) {
    const folder = path.dirname(require.resolve(`${source.npm}/package.json`));
    chunks = chineseFaces(readFileSync(path.join(folder, '400.css'), 'utf8'), source.npm);
    sourceOf = (file) => path.join(folder, 'files', file);
    license = path.join(folder, 'LICENSE');
  } else {
    chunks = [{ file: path.posix.basename(source.file.from) }];
    sourceOf = () => localPath(source.file);
    license = localPath(source.license);
  }
  const dir = `fonts/${font.id}`;
  const copied = [
    ...chunks.map(({ file }) => ({ absoluteSrc: sourceOf(file), relativeDest: `${dir}/${file}` })),
    { absoluteSrc: license, relativeDest: `${dir}/LICENSE.txt` }, // every one of these licenses must travel with its font
  ];
  for (const { absoluteSrc } of copied) {
    if (!existsSync(absoluteSrc)) throw new Error(`${font.label}: ${absoluteSrc} is missing. Run: node scripts/fetch-fonts.mjs`);
  }
  return [...copied, { contents: JSON.stringify(chunks), relativeDest: `${dir}/chunks.json` }];
}
