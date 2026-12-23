# Third-party notices

## Bpmf Huninn

- Package: [`@fontsource/bpmf-huninn`](https://fontsource.org/fonts/bpmf-huninn) 5.3.2 (build-time dependency; its woff2 files are copied into the extension package)
- Font: Bpmf Huninn, Copyright 2025 The Bpmf Project Authors (https://github.com/ButTaiwan/bpmfvs)
- License: SIL Open Font License 1.1. The full text ships in the extension package at `fonts/bpmf-huninn/LICENSE.txt`
  (`pnpm check:manifest` fails if it is missing) and in `node_modules/@fontsource/bpmf-huninn/LICENSE`.

## 教育部隸書 (TW-MOE-Li)

- Font: 教育部隸書 (TW-MOE-Li) Version 3.00, © 中華民國教育部 (Ministry of Education, Taiwan). Used by method Ruby, with any reading, when "Lệ thư" is chosen.
- Source: https://language.moe.gov.tw/material/info?m=9fe3fb11-c3d5-41f2-b029-6d18a2c2fd0d
- License: Creative Commons Attribution-NoDerivs 3.0 Taiwan (CC BY-ND 3.0 TW), https://creativecommons.org/licenses/by-nd/3.0/tw/.
  The font file itself says: "This license allows for redistribution, commercial and non-commercial, as long as it is passed along
  unchanged and in whole, with credit to MOE."
- So the file is committed and packaged byte for byte (`assets/fonts/tw-moe-li/TW-MOE-Li.ttf`, SHA-256
  `f0ba5eda31727ad89cc0b1f6b9a7dfda02f061fa101c18548b6f8ea0145c108b`): never subset it, convert it or add glyphs to it.
  Its license ships next to it at `fonts/tw-moe-li/LICENSE.txt`. `pnpm check:manifest` checks the hash, the license and this credit.

## pinyin-pro

- Package: [`pinyin-pro`](https://github.com/zh-lx/pinyin-pro) 3.29.5 (bundled into `reading.js`; reads Han characters and returns pinyin)
- Copyright (c) 2022-present zh-lx
- License: MIT. The full text is in `node_modules/pinyin-pro/LICENSE`.

## opencc-js

- Package: [`opencc-js`](https://github.com/nk2028/opencc-js) 1.4.2, only the `opencc-js/t2cn` build (bundled into `reading.js`; converts traditional to simplified before the lookup)
- Code: Copyright (c) 2020-2021 The nk2028 Project, MIT License (`node_modules/opencc-js/LICENSE`).
- Dictionary data inside it comes from [`opencc-data`](https://github.com/nk2028/opencc-data), derived from the OpenCC project, under the Apache License 2.0
  (full text in `node_modules/opencc-js/LICENSES/Apache-2.0.txt` and `THIRD_PARTY_LICENSES.md`).

## hanviet-pinyin-wordlist

- Data: [`ph0ngp/hanviet-pinyin-wordlist`](https://github.com/ph0ngp/hanviet-pinyin-wordlist), `hanviet.csv` at commit `b9923df92c8b55f013001390e37cddd35e986dc1`
  (Hán Việt readings of traditional characters, keyed by character and pinyin). Converted at build-script time by `scripts/build-hanviet.mjs`
  into `core/reading/hanviet-data.ts`, which is bundled into `reading.js`. Simplified forms were added as alias keys with `opencc-js/t2cn`.
- Copyright (c) 2024 Phong Phan
- License: MIT. Full text:

  > Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"),
  > to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense,
  > and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
  >
  > The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
  >
  > THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  > FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  > LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS
  > IN THE SOFTWARE.
- The list's own sources (from its README): hvdic.thivien.net (Từ điển Hán Nôm), Hán Việt Từ Điển Trích Dẫn (Đặng Thế Kiệt), Từ điển Hán Việt (Trần Văn Chánh, NXB Trẻ, 1999),
  Hán Việt tân từ điển (Nguyễn Quốc Hùng, Khai Trí, 1975), Hán Việt tự điển (Thiều Chửu, 1942), CC-CEDICT.

## McBopomofo

- Data: [`openvanilla/McBopomofo`](https://github.com/openvanilla/McBopomofo), `BPMFBase.txt`, `heterophony1.list` and `BPMFMappings.txt` from `Source/Data/` at commit
  `be42b296b2c1b1b88af8d5cc16592ea4b02a35c7` (Taiwan zhuyin of characters and phrases). Cut down by `scripts/build-zhuyin-tw.mjs` into
  `core/reading/zhuyin-tw-data.ts`, which is bundled into `reading.js`.
- Copyright (c) 2011-2026 Mengjuei Hsieh et al.
- License: MIT. Full text:

  > Permission is hereby granted, free of charge, to any person obtaining a copy
  > of this software and associated documentation files (the "Software"), to deal
  > in the Software without restriction, including without limitation the rights
  > to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
  > copies of the Software, and to permit persons to whom the Software is
  > furnished to do so, subject to the following conditions:
  >
  > The above copyright notice and this permission notice shall be included in all
  > copies or substantial portions of the Software.
  >
  > THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  > IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  > FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  > AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  > LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  > OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
  > SOFTWARE.
