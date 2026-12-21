# Third-party notices

## Bpmf Huninn

- Package: [`@fontsource/bpmf-huninn`](https://fontsource.org/fonts/bpmf-huninn) 5.3.2 (build-time dependency; its woff2 files are copied into the extension package)
- Font: Bpmf Huninn, Copyright 2025 The Bpmf Project Authors (https://github.com/ButTaiwan/bpmfvs)
- License: SIL Open Font License 1.1. The full text ships in the extension package at `fonts/bpmf-huninn/LICENSE.txt`
  (`pnpm check:manifest` fails if it is missing) and in `node_modules/@fontsource/bpmf-huninn/LICENSE`.

## pinyin-pro

- Package: [`pinyin-pro`](https://github.com/zh-lx/pinyin-pro) 3.29.5 (bundled into the content script; reads Han characters and returns pinyin)
- Copyright (c) 2022-present zh-lx
- License: MIT. The full text is in `node_modules/pinyin-pro/LICENSE`.

## opencc-js

- Package: [`opencc-js`](https://github.com/nk2028/opencc-js) 1.4.2, only the `opencc-js/t2cn` build (bundled into the content script; converts traditional to simplified before the lookup)
- Code: Copyright (c) 2020-2021 The nk2028 Project, MIT License (`node_modules/opencc-js/LICENSE`).
- Dictionary data inside it comes from [`opencc-data`](https://github.com/nk2028/opencc-data), derived from the OpenCC project, under the Apache License 2.0
  (full text in `node_modules/opencc-js/LICENSES/Apache-2.0.txt` and `THIRD_PARTY_LICENSES.md`).
