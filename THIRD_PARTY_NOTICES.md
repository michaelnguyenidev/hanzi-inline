# Third-party notices

## Fonts

The fonts a reader can choose (`fonts/registry.ts`). Those from npm are build-time dependencies whose woff2 files are copied into the
extension package; the others are in this repo (`assets/fonts/`) or are downloaded by `scripts/fetch-fonts.mjs`, checked by SHA-256.
This project changes no font file. In the package each font has its full license next to it, at `fonts/<id>/LICENSE.txt`. `pnpm check:manifest` fails
if that file, or the row of a font in this table, is missing. OFL-1.1 is the SIL Open Font License 1.1.

| Font | Source | Copyright | License |
|---|---|---|---|
| 教育部隸書 | [language.moe.gov.tw](https://language.moe.gov.tw/material/info?m=9fe3fb11-c3d5-41f2-b029-6d18a2c2fd0d), version 3.00 | © 中華民國教育部 (Ministry of Education, Taiwan) | CC BY-ND 3.0 TW, see below |
| LXGW WenKai TC | [`@fontsource/lxgw-wenkai-tc`](https://fontsource.org/fonts/lxgw-wenkai-tc) 5.3.2 | Copyright 2024 The LXGW WenKai Project Authors (https://github.com/lxgw/LxgwWenkaiTC) | OFL-1.1 |
| Iansui | [`@fontsource/iansui`](https://fontsource.org/fonts/iansui) 5.3.2 | Copyright 2025 The Iansui Project Authors (https://github.com/ButTaiwan/iansui) | OFL-1.1 |
| Huninn | [`@fontsource/huninn`](https://fontsource.org/fonts/huninn) 5.3.2 | Copyright 2025 The Huninn Project Authors (https://github.com/justfont/Huninn) | OFL-1.1 |
| Noto Serif TC | [`@fontsource/noto-serif-tc`](https://fontsource.org/fonts/noto-serif-tc) 5.3.2 | Google Inc. | OFL-1.1 |
| Noto Sans TC | [`@fontsource/noto-sans-tc`](https://fontsource.org/fonts/noto-sans-tc) 5.3.2 | Google Inc. | OFL-1.1 |
| UoqMunThenKhung | [`@fontsource/uoqmunthenkhung`](https://fontsource.org/fonts/uoqmunthenkhung) 5.3.2 | Copyright 2025 The UoqMunThenKhung Project Authors (https://github.com/MoonlitOwen/ThenKhung) | OFL-1.1 |
| Chocolate Classical Sans | [`@fontsource/chocolate-classical-sans`](https://fontsource.org/fonts/chocolate-classical-sans) 5.3.2 | Copyright 2024 The Chocolate Classical Sans Project Authors (https://github.com/MoonlitOwen/ChocolateSans) | OFL-1.1 |
| WDXL Lubrifont TC | [`@fontsource/wdxl-lubrifont-tc`](https://fontsource.org/fonts/wdxl-lubrifont-tc) 5.3.2 | Copyright 2025 The WDXL Lubrifont Project Authors (https://github.com/NightFurySL2001/WD-XL-font) | OFL-1.1 |
| LXGW Marker Gothic | [`@fontsource/lxgw-marker-gothic`](https://fontsource.org/fonts/lxgw-marker-gothic) 5.3.2 | Copyright 2024 The LXGW Marker Gothic Project Authors (https://github.com/lxgw/LxgwMarkerGothic) | OFL-1.1 |
| Cactus Classical Serif | [`@fontsource/cactus-classical-serif`](https://fontsource.org/fonts/cactus-classical-serif) 5.3.2 | Copyright 2024 The Cactus Classical Serif Project Authors (https://github.com/MoonlitOwen/CactusSerif) | OFL-1.1 |
| Chiron GoRound TC | [`@fontsource/chiron-goround-tc`](https://fontsource.org/fonts/chiron-goround-tc) 5.3.2 | Copyright 2025 The Chiron GoRound TC Project Authors (https://github.com/chiron-fonts/chiron-go-round-tc) | OFL-1.1 |
| LINE Seed TW | [`@fontsource/line-seed-tw`](https://fontsource.org/fonts/line-seed-tw) 5.2.1 | Copyright (c) 2025, LY Corporation, with Reserved Font Name "LINE Seed TW" | OFL-1.1 |
| GenKiGothic2 TW | [`@fontsource/genkigothic2-tw`](https://fontsource.org/fonts/genkigothic2-tw) 5.2.1 | Copyright 2014-2019 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'. Source is a trademark of Adobe in the United States and/or other countries. | OFL-1.1 |
| GenSekiGothic2 TW | [`@fontsource/gensekigothic2-tw`](https://fontsource.org/fonts/gensekigothic2-tw) 5.2.1 | Copyright 2014-2019 Adobe (http://www.adobe.com/), with Reserved Font Name 'Source'. Source is a trademark of Adobe in the United States and/or other countries. | OFL-1.1 |
| IBM Plex Sans TC | [`@fontsource/ibm-plex-sans-tc`](https://fontsource.org/fonts/ibm-plex-sans-tc) 5.2.1 | Copyright © 2017 IBM Corp. with Reserved Font Name "Plex" | OFL-1.1 |
| Chiron Hei HK | [`@fontsource/chiron-hei-hk`](https://fontsource.org/fonts/chiron-hei-hk) 5.3.3 | Copyright 2025 The Chiron Hei HK Project Authors (https://github.com/chiron-fonts/chiron-hei-hk) | OFL-1.1 |
| Bpmf Huninn | [`@fontsource/bpmf-huninn`](https://fontsource.org/fonts/bpmf-huninn) 5.3.2 | Copyright 2025 The Bpmf Project Authors (https://github.com/ButTaiwan/bpmfvs) | OFL-1.1 |
| Bpmf Iansui | [`@fontsource/bpmf-iansui`](https://fontsource.org/fonts/bpmf-iansui) 5.3.2 | Copyright 2025 The Bpmf Project Authors (https://github.com/ButTaiwan/bpmfvs) | OFL-1.1 |
| Bpmf Zihi Kai | [`@fontsource/bpmf-zihi-kai-std`](https://fontsource.org/fonts/bpmf-zihi-kai-std) 5.3.2 | Copyright 2025 The Bpmf Project Authors (https://github.com/ButTaiwan/bpmfvs) | OFL-1.1, see below |
| Taiwan Pinyin Kai | [FW1201/tw-pinyin-font](https://github.com/FW1201/tw-pinyin-font) release v1.000 | Copyright 2026 The Taiwan Pinyin Kai Project Authors; 2022-2026 The LXGW WenKai Project Authors | OFL-1.1 |
| Carter ZHPY Sans | [cf/pinyin-font-prebuilt](https://github.com/cf/pinyin-font-prebuilt) at `81caf996` | Carter Feldman; derived from [Noto CJK](https://github.com/googlefonts/noto-cjk) | OFL-1.1, see below |
| Mengshen Serif | [21d4e/Mengshen-pinyin-font](https://github.com/21d4e/Mengshen-pinyin-font) release v3.1.0 | Copyright (c) 2020 mengshen project, and the authors of the fonts it is made from | OFL-1.1 and M+ FONTS License, see below |
| Mengshen Sans | [21d4e/Mengshen-pinyin-font](https://github.com/21d4e/Mengshen-pinyin-font) release v3.1.0 | Copyright (c) 2020 mengshen project, and the authors of the fonts it is made from | OFL-1.1 and M+ FONTS License, see below |
| Mengshen Handwritten | [21d4e/Mengshen-pinyin-font](https://github.com/21d4e/Mengshen-pinyin-font) release v3.1.0 | Copyright (c) 2020 mengshen project, and the authors of the fonts it is made from | OFL-1.1 and M+ FONTS License, see below |

### 教育部隸書 (TW-MOE-Li)

- Font: 教育部隸書 (TW-MOE-Li) Version 3.00, © 中華民國教育部 (Ministry of Education, Taiwan).
- Source: https://language.moe.gov.tw/material/info?m=9fe3fb11-c3d5-41f2-b029-6d18a2c2fd0d
- License: Creative Commons Attribution-NoDerivs 3.0 Taiwan (CC BY-ND 3.0 TW), https://creativecommons.org/licenses/by-nd/3.0/tw/.
  The font file itself says: "This license allows for redistribution, commercial and non-commercial, as long as it is passed along
  unchanged and in whole, with credit to MOE."
- So the file is committed and packaged byte for byte (`assets/fonts/tw-moe-li/TW-MOE-Li.ttf`, SHA-256
  `f0ba5eda31727ad89cc0b1f6b9a7dfda02f061fa101c18548b6f8ea0145c108b`): never subset it, convert it or add glyphs to it.
  Its license ships next to it at `fonts/lishu/LICENSE.txt`. `pnpm check:manifest` checks the hash, the license and this credit.

### Mengshen Serif, Sans, Handwritten

- Made from Source Han Serif, Sarasa Gothic SC, Sarasa Mono SC, xiaolaiMonoSC and SetoFont-SP (all OFL-1.1) and from "M+ 1m medium", which is under the M+
  FONTS License: "Unlimited permission is granted to use, copy, and distribute it, with or without modification, either commercially
  or noncommercially."
- The release's own `Mengshen-LICENSES.txt`, with every source and the full text of each license, ships whole next to each of the three.

### Carter ZHPY Sans

- The README of its repository puts the font under OFL-1.1 and names Noto CJK as its source, but the repository has no copy of that license.
  `assets/fonts/carter-zhpy-sans/OFL.txt` quotes the notice and adds the text; it ships as the license of the font.

### Bpmf Zihi Kai

- Published on Google Fonts, and so in the npm package, under OFL-1.1 as a whole. An older license note of its author, in the
  [release files](https://github.com/ButTaiwan/bpmfvs/releases/tag/v1.500), names the sources of the shapes and puts the Han characters under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Credit for both: But Ko; 國家發展委員會 (National Development Council, Taiwan),
  CNS11643 中文標準交換碼全字庫, 全字庫正楷體, 2018, under the [Open Government Data License](https://data.gov.tw/license); Source Han Serif, Adobe, OFL-1.1.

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
