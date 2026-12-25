# Method Đổi font — change the font (`font`)

Popup label: "Đổi font" / "Font swap". Its one option is the font (`settings.fontMethod.family`, "Font" in the popup). Code: `renderers/font.ts`.

It forces a font that has the reading drawn inside each Han character on the page's text. The page's text is never changed. The
font decides the reading: zhuyin or pinyin, never Hán Việt. The options of Ruby and Tooltip change nothing here.

| Group | Fonts |
|---|---|
| Zhuyin | Bpmf Huninn (the default), Bpmf Zihi Kai |
| Pinyin | Taiwan Pinyin Kai |

## The list of fonts

`fonts/registry.ts` is the one list of the fonts of this method and of [Ruby](ruby-methods.md). The settings, the popup, the build and
the checks read it.

- **To drop a font**, delete its entry. Settings that name it read as the default. The default of Đổi font is the first `font` entry, so
  dropping Bpmf Huninn makes the next one the default. Its line in `package.json` and its row in `THIRD_PARTY_NOTICES.md` do no harm if they stay;
  take them out too. One exception: many e2e tests of Ruby use `lishu` as their example of a font, so they need another one if it goes.
- **To add a font**, add its entry, its row in the table of `THIRD_PARTY_NOTICES.md`, a few words on its look in both languages (`fontKind` in
  `entrypoints/popup/text.ts`; `pnpm compile` fails without them) and, for one from npm, its `devDependencies` line. The entry
  has `drawnAs`, the family name inside the file: `fonts.spec.ts` checks it against what Chromium says it drew with.
- An entry's source is a Fontsource package on npm, or one font file and its license: in `assets/fonts/`, or at an https address with a SHA-256.
  The build downloads the latter into `.cache/fonts/`; no font of today's list is one, and CI keeps no cache of that folder
  ([ADR 16](../adr/16-font-list-and-files.md)).

## How it works

1. **Build**. `scripts/fetch-fonts.mjs` first puts the fonts that have an https address in `.cache/fonts/` and checks their hashes.
   Then `wxt.config.ts` gives each font a folder `fonts/<id>/` in the package: its files, `LICENSE.txt` and `chunks.json`
   (`scripts/font-files.ts`). A font from Fontsource is about a hundred woff2 files split by `unicode-range`, or one file; `chunks.json`
   lists them, with the ranges. The font files, those lists and the reading core `reading.js` are the only `web_accessible_resources`.
2. **`enable()`**:
   - Reads the font's `chunks.json`, finds the files that the page's text needs, and waits until they are loaded (`core/font-set.ts`, shared with
     Ruby). Until then the page is not touched. If the browser cannot load a file by URL, it is read with `fetch` in the content script and made
     from the bytes (`core/extension-font.ts`). No file of another font is read.
   - Logs one line `[phien-am] font: <id>, N file(s) needed; X by url, Y by bytes`.
   - Reads the computed font of every `input, textarea, [contenteditable], pre, code` (outermost ones only), then adds one
     `<style data-phien-am="font">` with `*:not(<those>, [contenteditable] *, pre *, code *) { font-family: "Phien Am <id>" !important }`
     and one rule per kept element restoring its own font (they would otherwise inherit the forced font from an ancestor).
     Each kept element gets `data-phien-am="font-keep-<n>"`.
   - Registers one `FontFace` per file on `document.fonts`. Those not loaded yet are registered by extension URL: the browser fetches one when
     text in its range is drawn.
3. **`disable()`** removes the `<style>`, the `data-phien-am` attributes it set and every `FontFace` it added. The loaded files stay in memory for
   the next `enable()`, until another font is used or the page is closed.

In ["hold Alt" mode](hold-mode.md) only the elements with text in scope are forced (`data-phien-am="font-text"`), and the files are
loaded ahead but registered on the page only while Alt is held.

## Known limits (expected, not bugs)

- The readings are inside the font: a wrong one cannot be corrected here. The zhuyin fonts show one default reading per character, in the Taiwan
  standard. The pinyin font picks a reading by the neighbouring characters (銀行 háng, 行走 xíng); it loses them where a change of weight,
  such as `<b>`, splits the text.
- Latin text loses the page's font too. A font in many files draws it if it has Latin glyphs; a font in one file is used from U+2E80 up only
  (so that a page with no Chinese text never reads its megabytes), and Latin falls back to the browser's default font.
- Simplified characters may have no zhuyin.
- A font with no `unicode-range` match or no glyph for a character leaves it to the browser's default font. Fontsource's `unicode-range` can name
  characters the file does not have, so it says nothing about what a font covers.
- Elements added later to the page (a new `contenteditable` area) are not in the keep list; their font follows the forced rule.
- In the bytes fallback, only characters on the page at `enable()` time get their file; text added later may stay in the
  default font. Through the URL path, later text loads its file on demand.
- Shadow DOM and iframes are not touched.

## Strict CSP: what was measured

`tests/e2e/font.spec.ts` serves the test page with `Content-Security-Policy: font-src 'self'` and with
`default-src 'self'` (no inline style either). In both, Chromium loads the files **by URL**: the font and the injected
`<style>` work, and the bytes fallback is not used (`6 by url, 0 by bytes`). Requests made for an extension's content
script are not held to the page's `font-src`. `fonts.spec.ts` checks the strictest one for a font in one file and one in many, for both methods
(`chunks.json` is read with `fetch`, also not held to the page's policy).

The bytes fallback is kept for a browser or page that does refuse the URL. A test forces that refusal (it aborts the
browser's font requests) and checks the fallback loads the font and that turning Đổi font off is still clean.

## Size

With the fonts of today's list, the package is about 34 MB and the zip about 31 MB. The "Zip" step of CI prints the size of the zip and fails at
35 MB or more. The content script holds the list of fonts but no `chunks.json` (about 85 KB each for a font in many files): it is about 32 KB.
