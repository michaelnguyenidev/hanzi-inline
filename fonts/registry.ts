// Every font a reader can choose, for method Ruby and for method Đổi font. The settings, the popup, the build, the download
// script and the package check all read this one list: to drop a font, delete its entry. The first entry of each `use` comes
// first in the popup, and the first `font` one is the default of Đổi font.
//
// Plain data with no import: Node runs it as it is for `scripts/`, and the content script bundles it. What the build does
// with a source is in `scripts/font-files.ts`.

/** A file of a source: an https address, fetched into `.cache/fonts` before the build, or a path in the repo. */
export interface SourceFile {
  from: string;
  /** The bytes this must be: the download and `pnpm check:manifest` refuse anything else. An address must have one, a path may. */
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
  { id: 'huninn', label: 'Huninn', kind: 'nét tròn, mềm', use: 'ruby', drawnAs: 'Huninn', source: { npm: '@fontsource/huninn' } },
  { id: 'noto-serif-tc', label: 'Noto Serif TC', kind: 'minh thể, có chân', use: 'ruby', drawnAs: 'Noto Serif TC ExtraLight', source: { npm: '@fontsource/noto-serif-tc' } },
  { id: 'noto-sans-tc', label: 'Noto Sans TC', kind: 'hắc thể, không chân', use: 'ruby', drawnAs: 'Noto Sans TC Thin', source: { npm: '@fontsource/noto-sans-tc' } },

  // Đổi font
  { id: 'bpmf-huninn', label: 'Bpmf Huninn', kind: 'nét tròn, mềm', use: 'font', group: 'zhuyin', drawnAs: 'Bpmf Huninn', source: { npm: '@fontsource/bpmf-huninn' } },
  { id: 'bpmf-zihi-kai', label: 'Bpmf Zihi Kai', kind: 'khải thư, như sách giáo khoa', use: 'font', group: 'zhuyin', drawnAs: 'Bpmf Zihi Kai Std', source: { npm: '@fontsource/bpmf-zihi-kai-std' } },
  {
    id: 'taiwan-pinyin-kai',
    label: 'Taiwan Pinyin Kai',
    kind: 'khải thư, nét thanh',
    use: 'font',
    group: 'pinyin',
    drawnAs: '臺灣拼音楷',
    // Its repository is gone (#22), so the release files are kept here, byte for byte.
    source: {
      file: { from: 'assets/fonts/taiwan-pinyin-kai/TaiwanPinyinKai-Regular.woff2', sha256: '1a522e7ebc37a5c021218b52cd1ac798442e5dbfa4782f872a1c4ee9d88a36d9' },
      license: { from: 'assets/fonts/taiwan-pinyin-kai/OFL.txt', sha256: 'f0684296c5563759798ef5a082f3351bb4cfbc80bccb42de8e61200647580e02' },
    },
  },
] as const satisfies readonly FontEntry[];

type Entry = (typeof FONTS)[number];
export type FontId = Entry['id'];
export type RubyFontId = Extract<Entry, { use: 'ruby' }>['id'];
export type FontFamilyId = Extract<Entry, { use: 'font' }>['id'];
