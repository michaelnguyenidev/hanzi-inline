# 11 — the reading core is a separate file, imported by the content script when a method needs it

## Context

The reading core (`core/reading/`: `pinyin-pro`, `opencc-js`, the Hán Việt data) is about 580 KB. Bundled into the
content script, it was parsed on every page, with the extension off too. Only B1/B2/B3 and D use it. The permissions
stay `storage` only, so `scripting.executeScript` is not available, and WXT builds every script (content and unlisted)
as a classic IIFE, so a dynamic `import()` inside the content script is inlined, not split into a chunk.

## Options

- Keep it bundled: no change, 680 KB on every page.
- A background service worker that answers lookups by message: adds a `background` key, and the ruby walker would wait
  on a message per text node.
- A second, always-listed content script: loaded on every page anyway, so nothing is saved.
- A WXT unlisted script `/reading.js`, listed in `web_accessible_resources`, imported from the content script with
  `import(browser.runtime.getURL('/reading.js'))` when a method that needs it is turned on.

## Choice

The unlisted script (`entrypoints/reading.ts`). The import evaluates the file in the content script's isolated world;
because the IIFE has no exports, it leaves `{ lookup }` on `globalThis.__phienAmReading`, and `core/reading-loader.ts`
reads it from there and caches the promise. The ruby walker and the tooltip take a `load` function (the loader by
default) and call it at the start of `enable()`, before they touch the page.

## Consequences

- The content script went from 686,435 bytes (313,640 gzipped) to 105,715 (42,644); see `docs/reference/reading-core.md` § Size.
- `reading.js` is readable by any page, like the font chunks: a page can tell the extension is installed. It holds no secret.
- Code the content script reaches must import only types from `core/reading`; a value import puts the core back in the
  bundle. `pnpm check:manifest` fails when the content script is over its byte budget, and the e2e test `#11` in
  `switcher.spec.ts` fails if `reading.js` is fetched with Tắt or A on.
- Unit tests import `core/reading` directly; only the renderers go through the loader.
