// Every font a reader can choose, for method Ruby and for method Đổi font. The settings, the popup, the build, the download
// script and the package check all read this one list: to drop a font, delete its entry. The first entry of each `use` comes
// first in the popup, and the first `font` one is the default of Đổi font.
//
// Plain data with no import: Node runs it as it is for `scripts/`, and the content script bundles it. What the build does
// with a source is in `scripts/font-files.ts`.

/** A file of a source: an https address, fetched into `.cache/fonts` before the build, or a path in the repo. */
export interface SourceFile {
  from: string;
  /** The bytes this must be: the download and `pnpm check:manifest` refuse anything else. An address must have one. */
  sha256?: string;
}

export interface FontEntry {
  /** Stored in the settings, and the name of the folder in the package (`fonts/<id>/`): never reuse one for another font. */
  id: string;
  label: string;
  /** What the letters look like, in a few words. */
  kind: string;
  /** The method that offers it. Fonts for `font` have the reading drawn into each character; fonts for `ruby` do not. */
  use: 'ruby' | 'font';
  /** The reading a `font` one draws. */
  group?: 'zhuyin' | 'pinyin';
  /** The family name inside the file, which Chromium reports for text drawn with it. */
  drawnAs: string;
  /** An npm package of Fontsource (also a line in package.json), or one font file with its license. */
  source: { npm: string } | { file: SourceFile; license: SourceFile };
}

const MENGSHEN = 'https://github.com/21d4e/Mengshen-pinyin-font/releases/download/v3.1.0';
const MENGSHEN_LICENSE = { from: `${MENGSHEN}/Mengshen-LICENSES.txt`, sha256: 'ea0b124c0bb46628bc3fd4fa119cfed784a520106cd5576c46f5b0f23883eaaf' };
const TAIWAN_PINYIN_KAI = 'https://github.com/FW1201/tw-pinyin-font/releases/download/v1.000';

export const FONTS = [
  // Ruby
  {
    id: 'lishu', // the only id stored before there was a list (#13)
    label: '教育部隸書',
    kind: 'lệ thư',
    use: 'ruby',
    drawnAs: 'TW-MOE-Li',
    // CC BY-ND: the Ministry's file as it is, never a subset or another format.
    source: {
      file: { from: 'assets/fonts/tw-moe-li/TW-MOE-Li.ttf', sha256: 'f0ba5eda31727ad89cc0b1f6b9a7dfda02f061fa101c18548b6f8ea0145c108b' },
      license: { from: 'assets/fonts/tw-moe-li/LICENSE.txt' },
    },
  },
  { id: 'lxgw-wenkai-tc', label: 'LXGW WenKai TC', kind: 'khải thư, nét thanh', use: 'ruby', drawnAs: 'LXGW WenKai TC', source: { npm: '@fontsource/lxgw-wenkai-tc' } },
  { id: 'iansui', label: 'Iansui', kind: 'khải thư, như viết bút cứng', use: 'ruby', drawnAs: 'Iansui', source: { npm: '@fontsource/iansui' } },
  { id: 'huninn', label: 'Huninn', kind: 'nét tròn, mềm', use: 'ruby', drawnAs: 'Huninn', source: { npm: '@fontsource/huninn' } },
  { id: 'noto-serif-tc', label: 'Noto Serif TC', kind: 'minh thể, có chân', use: 'ruby', drawnAs: 'Noto Serif TC ExtraLight', source: { npm: '@fontsource/noto-serif-tc' } },
  { id: 'noto-sans-tc', label: 'Noto Sans TC', kind: 'hắc thể, không chân', use: 'ruby', drawnAs: 'Noto Sans TC Thin', source: { npm: '@fontsource/noto-sans-tc' } },
  { id: 'uoqmunthenkhung', label: 'UoqMunThenKhung', kind: 'minh thể đậm, nét uốn', use: 'ruby', drawnAs: 'UoqMunThenKhung', source: { npm: '@fontsource/uoqmunthenkhung' } },
  { id: 'chocolate-classical-sans', label: 'Chocolate Classical Sans', kind: 'hắc thể, dáng chữ cổ điển', use: 'ruby', drawnAs: 'Chocolate Classical Sans', source: { npm: '@fontsource/chocolate-classical-sans' } },
  { id: 'wdxl-lubrifont-tc', label: 'WDXL Lubrifont TC', kind: 'nét đậm, chữ hẹp, kiểu trang trí', use: 'ruby', drawnAs: 'WDXL Lubrifont TC', source: { npm: '@fontsource/wdxl-lubrifont-tc' } },
  { id: 'lxgw-marker-gothic', label: 'LXGW Marker Gothic', kind: 'như viết bút dạ', use: 'ruby', drawnAs: 'LXGW Marker Gothic', source: { npm: '@fontsource/lxgw-marker-gothic' } },
  { id: 'cactus-classical-serif', label: 'Cactus Classical Serif', kind: 'minh thể mảnh, dáng chữ cổ điển', use: 'ruby', drawnAs: 'Cactus Classical Serif', source: { npm: '@fontsource/cactus-classical-serif' } },
  { id: 'chiron-goround-tc', label: 'Chiron GoRound TC', kind: 'hắc thể đầu nét tròn', use: 'ruby', drawnAs: 'Chiron GoRound TC ExtraLight', source: { npm: '@fontsource/chiron-goround-tc' } },
  { id: 'line-seed-tw', label: 'LINE Seed TW', kind: 'hắc thể hiện đại', use: 'ruby', drawnAs: 'LINE Seed TW_OTF', source: { npm: '@fontsource/line-seed-tw' } },
  { id: 'genkigothic2-tw', label: 'GenKiGothic2 TW', kind: 'hắc thể, không chân', use: 'ruby', drawnAs: 'GenKiGothic2 TW R', source: { npm: '@fontsource/genkigothic2-tw' } },
  { id: 'gensekigothic2-tw', label: 'GenSekiGothic2 TW', kind: 'hắc thể, góc nét hơi mềm', use: 'ruby', drawnAs: 'GenSekiGothic2 TW R', source: { npm: '@fontsource/gensekigothic2-tw' } },
  { id: 'ibm-plex-sans-tc', label: 'IBM Plex Sans TC', kind: 'hắc thể mảnh, vuông vắn', use: 'ruby', drawnAs: 'IBM Plex Sans TC', source: { npm: '@fontsource/ibm-plex-sans-tc' } },
  { id: 'chiron-hei-hk', label: 'Chiron Hei HK', kind: 'hắc thể, dáng chữ Hồng Kông', use: 'ruby', drawnAs: 'Chiron Hei HK ExtraLight', source: { npm: '@fontsource/chiron-hei-hk' } },

  // Đổi font
  { id: 'bpmf-huninn', label: 'Bpmf Huninn', kind: 'nét tròn, mềm', use: 'font', group: 'zhuyin', drawnAs: 'Bpmf Huninn', source: { npm: '@fontsource/bpmf-huninn' } },
  { id: 'bpmf-iansui', label: 'Bpmf Iansui', kind: 'khải thư, như viết bút cứng', use: 'font', group: 'zhuyin', drawnAs: 'Bpmf Iansui', source: { npm: '@fontsource/bpmf-iansui' } },
  { id: 'bpmf-zihi-kai', label: 'Bpmf Zihi Kai', kind: 'khải thư, như sách giáo khoa', use: 'font', group: 'zhuyin', drawnAs: 'Bpmf Zihi Kai Std', source: { npm: '@fontsource/bpmf-zihi-kai-std' } },
  {
    id: 'taiwan-pinyin-kai',
    label: 'Taiwan Pinyin Kai',
    kind: 'khải thư, nét thanh',
    use: 'font',
    group: 'pinyin',
    drawnAs: '臺灣拼音楷',
    source: {
      file: { from: `${TAIWAN_PINYIN_KAI}/TaiwanPinyinKai-Regular.woff2`, sha256: '1a522e7ebc37a5c021218b52cd1ac798442e5dbfa4782f872a1c4ee9d88a36d9' },
      license: { from: `${TAIWAN_PINYIN_KAI}/OFL.txt`, sha256: 'f0684296c5563759798ef5a082f3351bb4cfbc80bccb42de8e61200647580e02' },
    },
  },
  {
    id: 'carter-zhpy-sans',
    label: 'Carter ZHPY Sans',
    kind: 'hắc thể, không chân',
    use: 'font',
    group: 'pinyin',
    drawnAs: 'CarterZHPYSans',
    source: {
      file: {
        from: 'https://raw.githubusercontent.com/cf/pinyin-font-prebuilt/81caf996708b2352584443b93712d6cc2ed4ba46/fonts/CarterZHPYSans.woff2',
        sha256: 'ff05f79234314f891c820b2f631a8ae2a10623e5fe8b50c2e8cb44b59fb14dad',
      },
      license: { from: 'assets/fonts/carter-zhpy-sans/OFL.txt' }, // its repo names the license but has no copy of it
    },
  },
  {
    id: 'mengshen-serif',
    label: 'Mengshen Serif',
    kind: 'minh thể, có chân',
    use: 'font',
    group: 'pinyin',
    drawnAs: '萌神宋體',
    source: { file: { from: `${MENGSHEN}/Mengshen-Serif.ttf`, sha256: '0c1f8bb19a102be3c5ee6e24f6785532cc981c1e189c42d26c141738a72c14dd' }, license: MENGSHEN_LICENSE },
  },
  {
    id: 'mengshen-sans',
    label: 'Mengshen Sans',
    kind: 'hắc thể, không chân',
    use: 'font',
    group: 'pinyin',
    drawnAs: '萌神黑體',
    source: { file: { from: `${MENGSHEN}/Mengshen-Sans.ttf`, sha256: '4a4940863315cf1dcfab83579dfba47dc8556aafbabefbdffd9b0e2d72fc36ac' }, license: MENGSHEN_LICENSE },
  },
  {
    id: 'mengshen-handwritten',
    label: 'Mengshen Handwritten',
    kind: 'như viết tay',
    use: 'font',
    group: 'pinyin',
    drawnAs: '萌神手寫體',
    source: { file: { from: `${MENGSHEN}/Mengshen-Handwritten.ttf`, sha256: 'ef83971de468ec23cf46adc9bde85476811b97a90d72e7673779e352700220ec' }, license: MENGSHEN_LICENSE },
  },
] as const satisfies readonly FontEntry[];

type Entry = (typeof FONTS)[number];
export type FontId = Entry['id'];
export type RubyFontId = Extract<Entry, { use: 'ruby' }>['id'];
export type FontFamilyId = Extract<Entry, { use: 'font' }>['id'];
