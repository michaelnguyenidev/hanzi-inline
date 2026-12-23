import { defineConfig } from 'wxt';
import { FONTS } from './fonts/registry';
import { packageFiles } from './scripts/font-files';

export default defineConfig({
  manifest: {
    name: 'Phiên âm chữ Hán',
    description: 'Hiển thị pinyin, zhuyin và Hán Việt trực tiếp trên trang web.',
    permissions: ['storage'],
    // Only the fonts, their chunk lists and the reading core (`entrypoints/reading.ts`) are exposed to pages, so the content
    // script can load them, and it loads only what the chosen method and font need. `*` also matches the `/` of a folder.
    web_accessible_resources: [{ resources: ['fonts/*.woff2', 'fonts/*.ttf', 'fonts/*.json', 'reading.js'], matches: ['<all_urls>'] }],
  },
  hooks: {
    // Not at load time: `wxt prepare` (postinstall) reads this config before scripts/fetch-fonts.mjs has ever run.
    'build:publicAssets': (_wxt, files) => {
      for (const font of FONTS) files.push(...packageFiles(font));
    },
  },
});
