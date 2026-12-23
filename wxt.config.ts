import { defineConfig } from 'wxt';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

// Bpmf Huninn (OFL-1.1) ships as ~100 woff2 chunks split by `unicode-range`. We copy the chunks into the
// package and hand the chunk list (file + range) to the font renderer as a build-time constant, read from
// the package's own CSS, so the two can never drift apart. Loading a chunk is lazy: only chunks whose
// characters appear on a page are fetched.
const FONT_PUBLIC_DIR = 'fonts/bpmf-huninn';
const fontPackage = path.dirname(createRequire(import.meta.url).resolve('@fontsource/bpmf-huninn/package.json'));

function readFontChunks(): { file: string; range: string }[] {
  const css = readFileSync(path.join(fontPackage, '400.css'), 'utf8');
  const chunks = [...css.matchAll(/url\(\.\/files\/(bpmf-huninn-\d+-400-normal\.woff2)\)[^;]*;\s*unicode-range:\s*([^;]+);/g)].map(
    (m) => ({ file: m[1]!, range: m[2]!.trim() }),
  );
  if (chunks.length === 0) throw new Error('no font chunks found in @fontsource/bpmf-huninn/400.css');
  for (const { file } of chunks) {
    if (!existsSync(path.join(fontPackage, 'files', file))) throw new Error(`missing font file ${file}`);
  }
  return chunks;
}

const fontChunks = readFontChunks();

// TW-MOE-Li, the clerical-script font of method Ruby: CC BY-ND, so the Ministry's file is packaged as it is, with its license.
const LISHU_DIR = 'fonts/tw-moe-li';
const LISHU_FILES = ['TW-MOE-Li.ttf', 'LICENSE.txt'];

export default defineConfig({
  manifest: {
    name: 'Phiên âm chữ Hán',
    description: 'Hiển thị pinyin, zhuyin và Hán Việt trực tiếp trên trang web.',
    permissions: ['storage'],
    // Only the fonts and the reading core (`entrypoints/reading.ts`) are exposed to pages, so the content script can
    // load them; the core is loaded only when a method that needs it is on (core/reading-loader.ts).
    web_accessible_resources: [
      { resources: [`${FONT_PUBLIC_DIR}/*.woff2`, `${LISHU_DIR}/TW-MOE-Li.ttf`, 'reading.js'], matches: ['<all_urls>'] },
    ],
  },
  vite: () => ({
    define: { __BPMF_CHUNKS__: JSON.stringify(fontChunks) },
  }),
  hooks: {
    'build:publicAssets': (_wxt, files) => {
      for (const { file } of fontChunks) {
        files.push({ absoluteSrc: path.join(fontPackage, 'files', file), relativeDest: `${FONT_PUBLIC_DIR}/${file}` });
      }
      // The OFL requires the license text to travel with the font.
      files.push({ absoluteSrc: path.join(fontPackage, 'LICENSE'), relativeDest: `${FONT_PUBLIC_DIR}/LICENSE.txt` });
      for (const file of LISHU_FILES) {
        files.push({ absoluteSrc: path.resolve('assets', LISHU_DIR, file), relativeDest: `${LISHU_DIR}/${file}` });
      }
    },
  },
});
