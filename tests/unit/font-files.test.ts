import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TEXT } from '../../entrypoints/popup/text';
import { FONTS, type FontEntry } from '../../fonts/registry';
import { chineseFaces, isRemote, packageFiles } from '../../scripts/font-files';

// What the build takes from the sources of the fonts (#16). It must pass on a machine that never ran scripts/fetch-fonts.mjs.

const face = (file: string, range?: string) =>
  `@font-face {\n  font-family: 'X';\n  src: url(./files/${file}.woff2) format('woff2'), url(./files/${file}.woff) format('woff');\n${range ? `  unicode-range: ${range};\n` : ''}}\n`;

describe('chineseFaces', () => {
  const latin = face('x-latin-400-normal', 'U+0000-00FF');

  it('takes the numbered files only, even next to one file with all of Chinese', () => {
    const css = face('x-0-400-normal', 'U+4e00-4e01') + face('x-12-400-normal', 'U+4e02,U+5000') + face('x-chinese-traditional-400-normal', 'U+4E00-9FFF') + latin;
    expect(chineseFaces(css, 'x')).toEqual([
      { file: 'x-0-400-normal.woff2', range: 'U+4e00-4e01' },
      { file: 'x-12-400-normal.woff2', range: 'U+4e02,U+5000' },
    ]);
  });

  it('takes the one file of a font that is not split', () => {
    expect(chineseFaces(face('x-chinese-traditional-400-normal') + latin, 'x')).toEqual([{ file: 'x-chinese-traditional-400-normal.woff2' }]);
  });

  it('fails when two files have the same character, when one of many has no range, and when there is no Chinese', () => {
    expect(() => chineseFaces(face('x-0-400-normal', 'U+4e00-4e05') + face('x-1-400-normal', 'U+4e05'), 'x')).toThrow('both have U+4e05');
    expect(() => chineseFaces(face('x-0-400-normal', 'U+4e00') + face('x-1-400-normal'), 'x')).toThrow('x-1-400-normal.woff2 has no unicode-range');
    expect(() => chineseFaces(latin, 'x')).toThrow('no font file with Chinese');
  });
});

describe('the list of fonts', () => {
  const entries: readonly FontEntry[] = FONTS;

  // No name and no count here: dropping a font must stay a change of one entry (AC6).
  it('says for every font what it looks like, in both languages, and for those of Đổi font which reading they draw, one group after the other', () => {
    for (const { id, label, use, group } of entries) {
      for (const { fontKind } of Object.values(TEXT)) expect(fontKind[id], label).toBeTruthy();
      expect(group !== undefined, label).toBe(use === 'font');
    }
    const groups = entries.flatMap(({ group }) => group ?? []);
    expect(groups).toEqual([...groups].sort().reverse()); // zhuyin, then pinyin
  });

  it('has no id or label twice, and every download has a hash', () => {
    expect(new Set(entries.map((f) => f.id)).size).toBe(entries.length);
    expect(new Set(entries.map((f) => f.label)).size).toBe(entries.length);
    for (const { label, source } of entries) {
      if ('npm' in source) continue;
      for (const file of [source.file, source.license]) if (isRemote(file)) expect(file.sha256, label).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it.each(entries.filter((f) => 'npm' in f.source))('$label: its npm package has a pinned version and gives font files, a license and their list', (font) => {
    const { devDependencies } = JSON.parse(readFileSync('package.json', 'utf8')) as { devDependencies: Record<string, string> };
    expect(devDependencies[(font.source as { npm: string }).npm]).toMatch(/^\d/);
    const files = packageFiles(font);
    const list = files.find((f) => f.relativeDest === `fonts/${font.id}/chunks.json`)!;
    const chunks = JSON.parse((list as { contents: string }).contents) as { file: string }[];
    expect(chunks.length === 1 || chunks.length > 100).toBe(true);
    expect(files.map((f) => f.relativeDest).sort()).toEqual([...chunks.map(({ file }) => file), 'LICENSE.txt', 'chunks.json'].map((f) => `fonts/${font.id}/${f}`).sort());
    for (const f of files) if ('absoluteSrc' in f) expect(existsSync(f.absoluteSrc)).toBe(true);
  });

  it('a font that was not fetched stops the build with the command to run', () => {
    const file = { from: 'https://example.com/not-there.ttf', sha256: '0'.repeat(64) };
    const font: FontEntry = { id: 'x', label: 'X', use: 'ruby', drawnAs: 'X', source: { file, license: file } };
    expect(() => packageFiles(font)).toThrow('node scripts/fetch-fonts.mjs');
  });
});
