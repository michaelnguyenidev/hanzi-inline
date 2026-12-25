# Architecture

## Parts

| Path | Role |
|---|---|
| `utils/settings.ts` | `Settings` type (the chosen method, and one group of options per method: `fontMethod`, `ruby`, `tooltip`), the option lists, `normalize` (also converts settings stored before #15), `mergeSettings`, and the only code that reads or writes the settings in `browser.storage.local`. It holds ids, no words for a reader |
| `core/renderer.ts` | the `Renderer { id, enable(settings, hold?), disable(), prepare?() }` contract, `Hold`, `MARKER_ATTR`, `countLeftovers()` |
| `core/controller.ts` | `Controller`: keeps the active renderer, runs switches one at a time through a promise queue; `press()` / `release()` for "hold Alt" mode |
| `core/hold-key.ts`, `core/scope.ts`, `core/anchor.ts` | "hold Alt" mode: when Alt counts as held, which text is in scope, keeping the line being read in place; see [reference/hold-mode.md](reference/hold-mode.md) |
| `renderers/` | one file per display method; `index.ts` maps each method id to its renderer |
| `renderers/font.ts` | method Đổi font (`font`): a font with the reading drawn in it, forced on the page's text; see [reference/font-method.md](reference/font-method.md) |
| `renderers/tooltip.ts` | method Tooltip (`tooltip`): hover box in a Shadow DOM; see [reference/tooltip-method.md](reference/tooltip-method.md) |
| `core/throttle.ts`, `core/word.ts` | pure helpers for Tooltip: rate limit for `mousemove`, word boundary around a position (`Intl.Segmenter`) |
| `core/ruby-renderer.ts` | the page walker of Ruby: text nodes replaced by marked `<ruby>`, original `Text` objects restored on disable; what is drawn comes in a `Look`; see [reference/ruby-methods.md](reference/ruby-methods.md) |
| `renderers/ruby.ts` | method Ruby (`ruby`): turns its options (reading, Hán Việt, font) into a `Look`: what is drawn for a character, its elements and its CSS |
| `core/zhuyin-parts.ts` | pure: one zhuyin syllable split into the column of symbols and the tone mark, for zhuyin at the side |
| `fonts/registry.ts` | the one list of the fonts a reader can choose, for Đổi font and Ruby, with their sources and hashes; see [reference/font-method.md](reference/font-method.md#the-list-of-fonts) |
| `core/font-set.ts` | one font of the list on the page: reads its `chunks.json` and the files the text needs, registers and removes its faces; used by `font.ts` and `ruby.ts` |
| `core/extension-font.ts` | loads one font file of the package, by URL or else from its bytes (used by `core/font-set.ts`) |
| `assets/fonts/` | the fonts that are not on npm, unmodified, each with its license: 教育部隸書 (the Ministry's file) and Taiwan Pinyin Kai (its source repository is gone) |
| `scripts/fetch-fonts.mjs`, `scripts/font-files.ts` | the fonts at build time: fetch those with an https address (none today) into `.cache/fonts/`, checked by hash; list what of each font goes in the package |
| `core/text-nodes.ts` | shared walk for text-replacing methods: eligible Han text nodes, `SKIP_SELECTOR` |
| `core/batch.ts` | `runInBatches`: time-sliced processing with an injected clock and pause (pure) |
| `core/unicode-range.ts` | pure: parse CSS `unicode-range` and find the files of a font that a text needs (used by `core/font-set.ts` and the build) |
| `core/reading/` | pure reading lookup (`lookup(text)`): traditional to simplified, `pinyin-pro`, override tables, zhuyin with a Taiwan layer; no DOM; see [reference/reading-core.md](reference/reading-core.md) |
| `entrypoints/reading.ts`, `core/reading-loader.ts` | the reading core built as its own web-accessible file `reading.js`, and the loader Ruby and Tooltip call in `enable()` (and `prepare()`); the content script does not bundle the core ([ADR 11](adr/11-lazy-reading-core.md)) |
| `public/icon/` | the extension's icon (`16`, `32`, `48`, `128` PNG), which WXT puts in the manifest's `icons`. A trial drawing (A1); the final one is made before the Store release |
| `wxt.config.ts` | the manifest, and the fonts of the list put in the package: files, license and `chunks.json` in `fonts/<id>/` |
| `public/_locales/` | the extension's name and description for Chrome, in `vi` and `en`; see [Two languages](#two-languages) |
| `entrypoints/content.ts` | content script on `<all_urls>`: loads settings, applies them, re-applies on change; connects the Alt key to the controller |
| `entrypoints/popup/` | vanilla popup built from the option lists in `utils/settings.ts`; writes settings and, in `zoom.ts`, zooms the tab; of the method options it shows only those of the chosen method |
| `entrypoints/popup/text.ts`, `language.ts` | every word of the popup in Vietnamese and English, and which of the two is shown (the `language` key of storage) |
| `entrypoints/popup/zoom.ts` | "Cỡ trang": Chrome's zoom of the active tab (`tabs.getZoom` / `setZoom`, no permission needed); see [Page zoom](#page-zoom) |
| `test-pages/basic.html` | page with hard cases (polyphones, inputs, editable areas, code, dynamic content) for tests and by-hand checks |
| `test-pages/tooltip.html` | page for Tooltip: hostile page CSS, form fields, code, a tall body to scroll |
| `test-pages/hold-alt.html` | paragraphs of several lines, on the page and in a scrolling area, and form fields, for "hold Alt" mode |
| `test-pages/long.html`, `framework.html` | 2,000 paragraphs; a page that updates its own text nodes on a timer (Ruby measurements) |

## Data flow

1. The popup writes the new settings to `browser.storage.local`.
2. Each tab's content script gets `storage.onChanged` and calls `Controller.apply(settings)`.
3. The controller queues the request. When it runs, it calls `disable()` on the active renderer, warns if any
   `[data-phien-am]` element is left, then calls `enable(settings)` on the new one.

Storage is the single source of truth, so a tab opened later, a reloaded tab and several tabs at once all converge
with no messaging. Any settings change, even of one option, is a full disable then enable.

With `settings.holdAlt` on, step 3 ends with `prepare()` instead of `enable()`: the page stays untouched until Alt is held
([reference/hold-mode.md](reference/hold-mode.md)).

## Two languages

Vietnamese and English, in two places that do not follow the same choice:

- **The extension's name, description and toolbar title** are Chrome's: `public/_locales/`, picked by Chrome's own
  language. Vietnamese Chrome reads `vi`; every other language reads `en` (`default_locale`).
- **The popup's words** are the table in `entrypoints/popup/text.ts`, because `i18n.getMessage` always follows Chrome and
  the reader can choose: "Theo Chrome" (the default: Vietnamese when `i18n.getUILanguage()` is `vi`, else English),
  Tiếng Việt or English. The English is the copy approved in #25. The options of `utils/settings.ts` and the fonts of
  `fonts/registry.ts` are ids, and the table has their words by id; a font's own name is the same in every language.

The choice is the key `language` of `storage.local`, outside `settings`: a change of `settings` runs the method again on
every page, and a language is nothing to a page. Missing or unknown reads as "Theo Chrome".

`index.html` holds no words and a hidden `<body>`: `main.ts` reads the choice, writes every word (`data-text` and
`data-label` name the keys) with `<html lang>` and `<title>`, then shows the body, so the other language never flashes. A
new choice writes the same words again in place. The content script does not import the table (`check:manifest`). The words
of the Tooltip box on a page (Pinyin, Zhuyin, Hán Việt) are the renderer's and are not translated, nor are console messages.

## Page zoom

"Cỡ trang" (100, 125, 150, 200, 250%) is not a setting of the extension and is outside the data flow above. The popup
reads and sets Chrome's own zoom of the tab it was opened on, so the whole page grows, annotations included, under every
method and with the method off. Chrome remembers the level for the site, so other tabs of the same site follow. Nothing
is stored, and the content script and the renderers know nothing about it.

- Opening the popup only reads the level. A level outside the five (110% after Ctrl +) is shown as one more option.
- On a page Chrome does not let an extension zoom (`chrome://` pages), the choice goes back and the popup says so.
- Not done on purpose: `text-size-adjust` has no effect in desktop Chromium, and CSS `zoom` pushes a `100vw` bar off the screen (measured for #23).

## Rules the code relies on

- A stored method id with no renderer (a removed method) is read as `off` (`normalize`, and `Controller` for a map without it).
- If `enable()` throws, the controller calls `disable()` to clean the half-done work, logs the error, and keeps the queue alive.
- The content script subscribes to changes before its first load, so a change made during startup is not lost; the queue keeps order.
- Settings are saved as a patch: only the options named in it change, so each method keeps its own. Converted old settings are written back at the first save, not on load.
- The popup does not follow settings changed elsewhere; it renders once.

## Tests

- `tests/unit/` (Vitest): `normalize` with the conversion of old settings, `saveSettings`, the controller with slow fake renderers (no overlap, error recovery, press and release), the Alt key rules (`hold-key.test.ts`), the list of fonts and what the build takes of them (`font-files.test.ts`), the popup's language choice and words (`popup-language.test.ts`), `unicode-range`, `throttle`, `word`, `batch` and the ruby segments, and the reading core (`reading.test.ts`, with the polyphone fixture in `tests/fixtures/polyphones.json`; `zhuyin-tw.test.ts` for the Taiwan zhuyin).
- `tests/e2e/` (Playwright): loads `.output/chrome-mv3` unpacked into headless Chromium (`channel: 'chromium'`),
  serves `test-pages/*.html` from a local server (`/csp.html` is the same page behind a strict CSP). The popup and switching
  are in `switcher.spec.ts`, the two languages in `language.spec.ts` (the others run Chrome in Vietnamese: `launch()` in `fixtures.ts`), Đổi font in `font.spec.ts`, every font of the list in `fonts.spec.ts`, Ruby in `ruby.spec.ts` (drawing, copy and restore for sixteen combinations, the whole suite for four),
  its layout, line breaks and clerical script in `ruby-zhuyin.spec.ts`, the tooltip tests in `tooltip.spec.ts`, "hold Alt" mode for every method in
  `hold.spec.ts`, "Cỡ trang" in `zoom.spec.ts`; all but `ruby.spec.ts` save screenshots to `evidence/`. The extension id is computed from the unpacked path (see ADR 2), so the
  tests run the exact shipped manifest.
- `scripts/check-manifest.mjs`: permission and web-accessible-resources check on the built manifest, the packaged fonts against `fonts/registry.ts` (files, licenses, hashes, a row in `THIRD_PARTY_NOTICES.md`), the name and description in `_locales/`, no popup words in the content script, and byte budgets on the content script (the reading core must not be bundled into it) and on `reading.js` gzipped.
