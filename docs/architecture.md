# Architecture

## Parts

| Path | Role |
|---|---|
| `utils/settings.ts` | `Settings` type, `METHOD_OPTIONS`, `normalize`, and the only code that reads or writes `browser.storage.local` |
| `core/renderer.ts` | the `Renderer { id, enable(settings, hold?), disable(), prepare?() }` contract, `Hold`, `MARKER_ATTR`, `countLeftovers()` |
| `core/controller.ts` | `Controller`: keeps the active renderer, runs switches one at a time through a promise queue; `press()` / `release()` for "hold Alt" mode |
| `core/hold-alt.ts`, `core/scope.ts`, `core/anchor.ts` | "hold Alt" mode: when Alt counts as held, which text is in scope, keeping the line being read in place; see [reference/hold-alt.md](reference/hold-alt.md) |
| `renderers/` | one file per display method; `index.ts` maps each method id to its renderer |
| `renderers/font.ts` | method A (`font`): Bpmf Huninn forced on the page's text; see [reference/font-method.md](reference/font-method.md) |
| `renderers/tooltip.ts` | method D (`tooltip`): hover box in a Shadow DOM; see [reference/tooltip-method.md](reference/tooltip-method.md) |
| `core/throttle.ts`, `core/word.ts` | pure helpers for D: rate limit for `mousemove`, word boundary around a position (`Intl.Segmenter`) |
| `core/ruby-renderer.ts` | the page walker shared by B1/B2/B3: text nodes replaced by marked `<ruby>`, original `Text` objects restored on disable; see [reference/ruby-methods.md](reference/ruby-methods.md) |
| `renderers/ruby-pinyin.ts`, `ruby-zhuyin.ts`, `ruby-hanviet.ts` | methods B1, B2, B3: each is its id plus the function that picks the text drawn over a character |
| `core/text-nodes.ts` | shared walk for text-replacing methods: eligible Han text nodes, `SKIP_SELECTOR` |
| `core/batch.ts` | `runInBatches`: time-sliced processing with an injected clock and pause (pure) |
| `core/unicode-range.ts` | parse CSS `unicode-range` and map text to font chunks (used by `font.ts`) |
| `core/reading/` | pure reading lookup (`lookup(text)`): traditional to simplified, `pinyin-pro`, override tables, zhuyin with a Taiwan layer; no DOM; see [reference/reading-core.md](reference/reading-core.md) |
| `entrypoints/reading.ts`, `core/reading-loader.ts` | the reading core built as its own web-accessible file `reading.js`, and the loader B1/B2/B3 and D call in `enable()` (and `prepare()`); the content script does not bundle the core ([ADR 11](adr/11-lazy-reading-core.md)) |
| `wxt.config.ts` | also copies the font chunks and license into the package and passes the chunk list to the renderer at build time |
| `entrypoints/content.ts` | content script on `<all_urls>`: loads settings, applies them, re-applies on change; connects the Alt key to the controller |
| `entrypoints/popup/` | vanilla popup built from `METHOD_OPTIONS`; writes settings, nothing else |
| `test-pages/basic.html` | page with hard cases (polyphones, inputs, editable areas, code, dynamic content) for tests and by-hand checks |
| `test-pages/tooltip.html` | page for method D: hostile page CSS, form fields, code, a tall body to scroll |
| `test-pages/hold-alt.html` | paragraphs of several lines, on the page and in a scrolling area, and form fields, for "hold Alt" mode |
| `test-pages/long.html`, `framework.html` | 2,000 paragraphs; a page that updates its own text nodes on a timer (B1 measurements) |

## Data flow

1. The popup writes the new settings to `browser.storage.local`.
2. Each tab's content script gets `storage.onChanged` and calls `Controller.apply(settings)`.
3. The controller queues the request. When it runs, it calls `disable()` on the active renderer, warns if any
   `[data-phien-am]` element is left, then calls `enable(settings)` on the new one.

Storage is the single source of truth, so a tab opened later, a reloaded tab and several tabs at once all converge
with no messaging. Any settings change, even only a reading toggle, is a full disable then enable.

With `settings.holdAlt` on, step 3 ends with `prepare()` instead of `enable()`: the page stays untouched until Alt is held
([reference/hold-alt.md](reference/hold-alt.md)).

## Rules the code relies on

- A stored method id with no renderer (a removed method) is read as `off` (`normalize`, and `Controller` for a map without it).
- If `enable()` throws, the controller calls `disable()` to clean the half-done work, logs the error, and keeps the queue alive.
- The content script subscribes to changes before its first load, so a change made during startup is not lost; the queue keeps order.
- The popup does not follow settings changed elsewhere; it renders once.

## Tests

- `tests/unit/` (Vitest): `normalize`, the controller with slow fake renderers (no overlap, error recovery, press and release), the Alt key rules (`hold-alt.test.ts`), `unicode-range`, `throttle`, `word`, `batch` and the ruby segments, and the reading core (`reading.test.ts`, with the polyphone fixture in `tests/fixtures/polyphones.json`; `zhuyin-tw.test.ts` for the Taiwan zhuyin).
- `tests/e2e/` (Playwright): loads `.output/chrome-mv3` unpacked into headless Chromium (`channel: 'chromium'`),
  serves `test-pages/*.html` from a local server (`/csp.html` is the same page behind a strict CSP). The font tests are in
  `font.spec.ts`, B1/B2/B3's in `ruby.spec.ts` (one suite run per method), the tooltip tests (T1–T7) in `tooltip.spec.ts`, "hold Alt" mode for every method in `hold-alt.spec.ts`; the font, tooltip and hold-Alt ones save a screenshot to `evidence/`. The extension id is computed from the unpacked path (see ADR 2), so the
  tests run the exact shipped manifest.
- `scripts/check-manifest.mjs`: permission and web-accessible-resources check on the built manifest, the font license in the package, and byte budgets on the content script (the reading core must not be bundled into it) and on `reading.js` gzipped.
