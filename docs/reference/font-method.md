# Method Đổi font — change the font (`font`)

Popup label: "Đổi font". It has no options. Code: `renderers/font.ts`.

The extension loads **Bpmf Huninn** (`@fontsource/bpmf-huninn`, OFL-1.1), a font that has the zhuyin drawn inside each
Han character, and forces it on the page's text. The page's text is never changed. It always shows
zhuyin, whatever the options of Ruby and Tooltip are.

## How it works

1. **Build** (`wxt.config.ts`): the package's 104 woff2 chunks (split by `unicode-range`) and its license are copied to
   `fonts/bpmf-huninn/`. The chunk list (file + range) is read from the package's own `400.css` and passed to the
   renderer as the build constant `__BPMF_CHUNKS__`. These files, Ruby's clerical-script font and the reading core
   `reading.js` (neither used by Đổi font) are the only `web_accessible_resources`.
2. **`enable()`**:
   - Reads the computed font of every `input, textarea, [contenteditable], pre, code` (outermost ones only), then adds one
     `<style data-phien-am="font">` with `*:not(<those>, [contenteditable] *, pre *, code *) { font-family: "Bpmf Huninn" !important }`
     and one rule per kept element restoring its own font (they would otherwise inherit the forced font from an ancestor).
     Each kept element gets `data-phien-am="font-keep-<n>"`.
   - Registers one `FontFace` per chunk on `document.fonts`, by extension URL. The browser fetches a chunk only when text
     in its range is drawn.
   - Scans the page's text, finds the chunks it needs, and waits until they are loaded. If the browser cannot load one by
     URL, it is read with `fetch` in the content script and registered again from the bytes (`core/extension-font.ts`,
     shared with Ruby).
   - Logs one line `[phien-am] font: N chunk(s) needed; X by url, Y by bytes`.
3. **`disable()`** removes the `<style>`, the `data-phien-am` attributes it set and every `FontFace` it added.

In ["hold Alt" mode](hold-mode.md) only the elements with text in scope are forced (`data-phien-am="font-text"`), and the chunks are
loaded ahead but registered on the page only while Alt is held.

## Known limits (expected, not bugs)

- A polyphonic character shows only the font's default reading.
- The readings follow the Taiwan standard.
- Latin text on the page falls back to the browser's default font (the forced family has no Latin glyphs).
- Simplified characters may have no zhuyin.
- Elements added later to the page (a new `contenteditable` area) are not in the keep list; their font follows the forced rule.
- In the bytes fallback, only characters on the page at `enable()` time get their chunk; text added later may stay in the
  default font. Through the URL path, later text loads its chunk on demand.
- Shadow DOM and iframes are not touched.

## Strict CSP: what was measured

`tests/e2e/font.spec.ts` serves the test page with `Content-Security-Policy: font-src 'self'` and with
`default-src 'self'` (no inline style either). In both, Chromium loads the chunks **by URL**: the font and the injected
`<style>` work, and the bytes fallback is not used (`6 by url, 0 by bytes`). Requests made for an extension's content
script are not held to the page's `font-src`.

The bytes fallback is kept for a browser or page that does refuse the URL. A test forces that refusal (it aborts the
browser's font requests) and checks the fallback loads the font and that turning Đổi font off is still clean.

## Size

The zip is about 6.4 MB: Ruby's clerical-script font is about half of it, the chunks of this method most of the rest. CI prints the figure in the
"Zip" step.
