# Method Ruby (`ruby`)

One method with three options, stored in `settings.ruby`. Every choice of the three works together.

| Option | Popup | Values |
|---|---|---|
| `reading` | "Phiên âm" | `zhuyin-side` (right of the character, the default), `zhuyin-top` and `pinyin` (above it), `none` |
| `hanViet` | "Hán Việt (dưới chữ)" | off (the default) or on: the first Hán Việt reading, always below the character |
| `font` | "Font" | `page` (the default), or one of the 17 fonts with `use: 'ruby'` in `fonts/registry.ts` |

With `none`, no Hán Việt and `page` there is nothing to show: the page is not touched at all and the popup says so. With `none`,
no Hán Việt and a chosen font only the font changes, and the reading core is not loaded.

`renderers/ruby.ts` turns the options into a `Look` (what is drawn for a character, and its CSS). `core/ruby-renderer.ts`
walks the page and knows nothing of the options, with `core/text-nodes.ts` (finding the text nodes) and `core/batch.ts`
(time-sliced processing).

## What is put on the page

Every page text node that holds a Han character is replaced by `<span data-phien-am="ruby">` holding plain text runs and one
element per annotated character:

| Options | For one character |
|---|---|
| a reading only | `<ruby>字<rt data-rt="zì"></rt></ruby>` |
| Hán Việt only | `<ruby>字<rt data-hv="tự"></rt></ruby>` |
| reading above + Hán Việt | `<ruby><ruby>字<rt data-hv></rt></ruby><rt data-rt></rt></ruby>` |
| zhuyin at the side + Hán Việt | `<ruby><span><ruby>字<rt data-hv></rt></ruby></span><rt data-rt data-tone></rt></ruby>` |

- **Marker values.** `data-phien-am="ruby"` is on the wrapper and on the outermost `<ruby>` of a character, and nowhere else. The parts
  inside carry `ruby-hv` (the inner `<ruby>`), `ruby-box` (the `<span>` around it) and `ruby-font` (below). `disable()` finds the
  wrappers by the exact value.
- **A character the core has no Hán Việt for** gets only its reading. With no reading either it is not annotated.
- **A chosen font** is on every Han character of the text: one that is not annotated goes in a `<span data-phien-am="ruby-font">`, so a
  line never mixes two fonts because a reading is missing.

## How it works

- The annotations come from `lookup(text)` (the [reading core](reading-core.md): Mainland pinyin and Hán Việt, Taiwan zhuyin).
  `enable()` first loads the core (`core/reading-loader.ts`, see [ADR 11](../adr/11-lazy-reading-core.md)) and the font, if they are
  needed; a failed load leaves the page untouched.
- **Copy stays clean.** Every `<rt>` is empty; CSS draws the annotation from its attributes (`::before { content: attr(data-rt) }`)
  and sets `user-select: none; pointer-events: none` on it. So `textContent`, `Selection.toString()` and the clipboard
  give the page's own text, in every combination of reading and Hán Việt, with the page font and with a chosen one (`ruby.spec.ts`, R5).
- **Original nodes come back.** Each wrapper is mapped (weakly) to the page's own `Text` object. `disable()` puts that
  exact object back, so a framework holding a reference to it is not confused, and the body HTML is identical to before.
- **Never touched:** `script, style, noscript, template, textarea, input, select, option, pre, code, kbd, samp, ruby, rt,
  rp, svg, math, title`, `[contenteditable]` and anything carrying `data-phien-am` (`SKIP_SELECTOR`).
- **Page changes.** One `MutationObserver` on `body` (childList, subtree, characterData) queues new nodes. Anything inside
  a marked element is ignored, so Ruby never re-processes its own inserts. It also observes each original `Text` it took out:
  a framework that keeps writing `nodeValue` on its held node gets the new text drawn again.
- **Long pages.** Work runs in batches of at most 8 ms and yields with `setTimeout(0)` between them. `enable()` does not
  wait for the pass: a method switch is never stuck behind a 2,000-paragraph page. `disable()` stops the pass at once.
  One line per pass: `[phien-am] ruby: N text node(s) in X ms, B batch(es), longest Y ms`.

## Layout

- **Zhuyin at the side** (Taiwan book style). Chromium has no `ruby-position: inter-character`, so `<rt>` is an `inline-flex` box after the
  character. `core/zhuyin-parts.ts` splits the syllable: `::before` draws the symbols in a column (`data-rt`, one per line, the
  neutral dot ˙ on top), `::after` draws the tone mark to their right (`data-tone`).
- **Line breaks.** With zhuyin at the side, `<ruby>` stays `inline` with `white-space: nowrap`, so a character never parts from its zhuyin. It ends with an
  unseen ideograph (`::after`, font size 0, empty alternative text): without it Chromium starts a line with a ： or ； that follows.
- **Hán Việt below** is a `<ruby>` with `ruby-position: under`, small (.34em) and with .25em free on each side, so the syllables of two
  neighbours never touch.
- **The box around the inner `<ruby>`** (zhuyin at the side) is `inline-block`. Without it the lines no longer break between
  characters and a sentence runs out of its paragraph.
  Things that do not work instead: `white-space: normal` on the inner `<ruby>` parts the character from its zhuyin; `<wbr>` lets ， and 。
  start a line; `inline-block` on a `<ruby>` breaks its ruby layout.
- `ruby-zhuyin.spec.ts` (AC9) checks all of this for every combination with an annotation, at 66 widths from 120 to 640 px.

## The font

- The list, and how to add or drop a font: [font-method.md](font-method.md#the-list-of-fonts). These fonts have no reading in them; Ruby draws it.
- `core/font-set.ts` reads the font's `chunks.json` and the files that the page's text needs (one of up to 7 MB, or some of about a hundred small ones)
  before the page is touched, and only for the chosen font. Text that the page adds later makes the browser read the file it needs. `disable()` removes the `FontFace`
  objects from the page; the loaded files stay in memory for the next `enable()`, until another font is used or the page is closed.
- `lishu` is 教育部隸書, clerical script (`fonts/lishu/TW-MOE-Li.ttf`, 5.2 MB, about 4,800 characters). Its license (CC BY-ND) allows no change
  to the file: no subset, no woff2, no zhuyin drawn into it.
- **Characters the font lacks** (most simplified ones) use the page's font. CSS cannot append the inherited list to a
  `font-family`, so each wrapper carries the font of the text it replaced as `--phien-am-font`. All of a pass's fonts are read before
  its first write. The annotations always use the page's font, and so do Latin text and punctuation.

## Measured

Headless Chromium, the test page `test-pages/long.html` (2,001 text nodes: one heading, 2,000 paragraphs), page in front, pinyin above:

| What | Result |
|---|---|
| Text nodes processed | 2,001 in 108–173 batches |
| Longest single batch | 27–40 ms (budget 8 ms, plus the cost of the last node) |
| Longest gap in the page's own 5 ms timer | 103–168 ms (the first walk of the page) |
| Whole pass | 5–10 s, mostly layout of the new ruby between batches |

The combinations the test runs, on the CI runner (one run, #15), which is faster and quieter than the machine of the other tables:

| Combination | Whole pass | Longest batch | Longest gap |
|---|---|---|---|
| zhuyin at the side | 1.2 s | 23 ms | 96 ms |
| zhuyin at the side + Hán Việt, clerical script | 2.5 s | 18 ms | 136 ms |
| zhuyin above + Hán Việt | 1.5 s | 16 ms | 124 ms |
| pinyin above + Hán Việt | 1.5 s | 19 ms | 90 ms |

Zhuyin on the same page, without Hán Việt (three runs each, the machine shared with other work):

| Look | Whole pass | Longest batch | Longest gap |
|---|---|---|---|
| side, page font | 8.4–15.9 s | 47–91 ms | 179–219 ms |
| side, clerical script | 8.2–11.4 s | 41–69 ms | 173–217 ms |
| top, page font | 4.1–6.2 s | 46–57 ms | 153–233 ms |
| top, clerical script | 4.2–7.3 s | 48–94 ms | 161–188 ms |

At the side, a paragraph of 16 px text with `line-height: 24px` grows from 48 to 50 px over two lines.

The numbers move with machine load (on a busy development machine even zhuyin at the side goes over the bounds, so read the CI run); the test asserts only the bounds (longest batch < 100 ms, gap < 250 ms).
If the page is in a background tab, Chromium itself slows its timers and the same pass shows gaps over a second: that is the
browser, not Ruby blocking the page, so the test brings the page to the front before measuring.

A page that updates its own text on a timer (`test-pages/framework.html`, a node every 100 ms, four patterns):

| Pattern | With Ruby on (pinyin) | After Tắt |
|---|---|---|
| keeps a `Text` and writes `nodeValue` | shows the new text with pinyin (20/20 samples) | latest text |
| `element.textContent = …` | new text with pinyin (20/20) | latest text |
| `replaceChildren(...)` list | new items with pinyin (20/20) | latest text |
| `removeChild` / `appendChild` on a held `Text` | the page's call throws `NotFoundError` on every tick (24–26 over the run), the text is still redrawn with pinyin | 0 errors, correct |

No error escapes uncaught (page errors 0 in every run). The last row is a limit: while Ruby is on, the held `Text` is not in the
page (its wrapper is), so a framework that moves or removes it by reference fails, the same class of problem as Google
Translate with React. It cannot be fixed from the extension's isolated world. After `disable()` the original node is back
and the page works again.

## Known limits

- Readings above the character make lines taller and can overlap on a page with a fixed `line-height` (a grading matter, not a bug).
  Zhuyin at the side makes them wider instead, and Hán Việt below makes them taller again. On a page with a small fixed `line-height`,
  annotations above and below can touch the next line.
- A chosen font: if the page changes its font while Ruby is on, characters the font lacks and the annotations keep the old one until the
  text is drawn again.
- Zhuyin at the side is laid out for horizontal text; pages in vertical writing mode are not handled.
- The shapes of the zhuyin symbols come from the reader's own fonts.
- Shadow DOM and iframes are not touched; the whole page is processed, not only what is on screen (except in ["hold Alt" mode](hold-mode.md)).
- A framework that removes or moves a held `Text` by reference throws while Ruby is on (above).
- A copied wrapper (the page called `cloneNode` on one) is replaced by its plain text on `disable()`.
