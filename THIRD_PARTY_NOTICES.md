# Third-party notices

## Fonts

The fonts a reader can choose (`fonts/registry.ts`). Those from npm are build-time dependencies whose woff2 files are copied into the
extension package; the others are in this repo (`assets/fonts/`), checked by SHA-256.
This project changes no font file. In the package each font has its full license next to it, at `fonts/<id>/LICENSE.txt`. `pnpm check:manifest` fails
if that file, or the row of a font in this table, is missing. OFL-1.1 is the SIL Open Font License 1.1.

| Font | Source | Copyright | License |
|---|---|---|---|
| 教育部隸書 | [language.moe.gov.tw](https://language.moe.gov.tw/material/info?m=9fe3fb11-c3d5-41f2-b029-6d18a2c2fd0d), version 3.00 | © 中華民國教育部 (Ministry of Education, Taiwan) | CC BY-ND 3.0 TW, see below |
| LXGW WenKai TC | [`@fontsource/lxgw-wenkai-tc`](https://fontsource.org/fonts/lxgw-wenkai-tc) 5.3.2 | Copyright 2024 The LXGW WenKai Project Authors (https://github.com/lxgw/LxgwWenkaiTC) | OFL-1.1 |
| Huninn | [`@fontsource/huninn`](https://fontsource.org/fonts/huninn) 5.3.2 | Copyright 2025 The Huninn Project Authors (https://github.com/justfont/Huninn) | OFL-1.1 |
| Noto Serif TC | [`@fontsource/noto-serif-tc`](https://fontsource.org/fonts/noto-serif-tc) 5.3.2 | Google Inc. | OFL-1.1 |
| Noto Sans TC | [`@fontsource/noto-sans-tc`](https://fontsource.org/fonts/noto-sans-tc) 5.3.2 | Google Inc. | OFL-1.1 |
| Bpmf Huninn | [`@fontsource/bpmf-huninn`](https://fontsource.org/fonts/bpmf-huninn) 5.3.2 | Copyright 2025 The Bpmf Project Authors (https://github.com/ButTaiwan/bpmfvs) | OFL-1.1 |
| Bpmf Zihi Kai | [`@fontsource/bpmf-zihi-kai-std`](https://fontsource.org/fonts/bpmf-zihi-kai-std) 5.3.2 | Copyright 2025 The Bpmf Project Authors (https://github.com/ButTaiwan/bpmfvs) | OFL-1.1, see below |
| Taiwan Pinyin Kai | `assets/fonts/taiwan-pinyin-kai/`, from release v1.000 of `FW1201/tw-pinyin-font`, see below | Copyright 2026 The Taiwan Pinyin Kai Project Authors; 2022-2026 The LXGW WenKai Project Authors | OFL-1.1 |

### 教育部隸書 (TW-MOE-Li)

- Font: 教育部隸書 (TW-MOE-Li) Version 3.00, © 中華民國教育部 (Ministry of Education, Taiwan).
- Source: https://language.moe.gov.tw/material/info?m=9fe3fb11-c3d5-41f2-b029-6d18a2c2fd0d
- License: Creative Commons Attribution-NoDerivs 3.0 Taiwan (CC BY-ND 3.0 TW), https://creativecommons.org/licenses/by-nd/3.0/tw/.
  The font file itself says: "This license allows for redistribution, commercial and non-commercial, as long as it is passed along
  unchanged and in whole, with credit to MOE."
- So the file is committed and packaged byte for byte (`assets/fonts/tw-moe-li/TW-MOE-Li.ttf`, SHA-256
  `f0ba5eda31727ad89cc0b1f6b9a7dfda02f061fa101c18548b6f8ea0145c108b`): never subset it, convert it or add glyphs to it.
  Its license ships next to it at `fonts/lishu/LICENSE.txt`. `pnpm check:manifest` checks the hash, the license and this credit.

### Bpmf Zihi Kai

- Published on Google Fonts, and so in the npm package, under OFL-1.1 as a whole. An older license note of its author, in the
  [release files](https://github.com/ButTaiwan/bpmfvs/releases/tag/v1.500), names the sources of the shapes and puts the Han characters under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit for both: But Ko; 國家發展委員會 (National Development Council, Taiwan),
  CNS11643 中文標準交換碼全字庫, 全字庫正楷體, 2018, under the [Open Government Data License](https://data.gov.tw/license); Source Han Serif, Adobe, OFL-1.1.

### Taiwan Pinyin Kai

- Its source repository, https://github.com/FW1201/tw-pinyin-font, is gone (it answered 404 on 2026-12-24). OFL-1.1 allows the font to be passed on,
  so the font file and the license of release v1.000 are kept in this repo, byte for byte: `assets/fonts/taiwan-pinyin-kai/TaiwanPinyinKai-Regular.woff2`
  and `OFL.txt`. `pnpm check:manifest` checks both hashes.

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
