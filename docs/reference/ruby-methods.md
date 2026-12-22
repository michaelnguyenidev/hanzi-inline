# Methods B1, B2, B3 — ruby (`ruby-pinyin`, `ruby-zhuyin`, `ruby-hanviet`)

| Method | Popup label | Draws for each Han character |
|---|---|---|
| B1 `ruby-pinyin` | "B1 — Ruby pinyin (chỉ pinyin)" | pinyin (`ReadingChar.pinyin`) |
| B2 `ruby-zhuyin` | "B2 — Ruby zhuyin (chỉ zhuyin)" | zhuyin (`ReadingChar.zhuyin`), to the right of the character (default) or above it; see [B2's looks](#b2s-looks) |
| B3 `ruby-hanviet` | "B3 — Ruby Hán Việt (chỉ Hán Việt)" | the first Han Viet reading (`ReadingChar.hanViet[0]`); a character with none stays plain text |

All three are one page walker, `core/ruby-renderer.ts` (`createRubyRenderer(id, annotate)`, plus a `Look` for B2), with `core/text-nodes.ts`
(finding the text nodes) and `core/batch.ts` (time-sliced processing). B1 and B3 are files of one line in `renderers/`: the id and
the `annotate` function. Each always draws its own reading and ignores the three reading toggles. The rest of this page
says "B1" where it measured B1; the walker is the same code for B2 and B3 (the same test suite, `tests/e2e/ruby.spec.ts`,
runs for each, and for B2 once per look).

## How it works

- Every page text node that holds a Han character is replaced by `<span data-phien-am="<id>">` holding plain text
  runs and one `<ruby data-phien-am="<id>">字<rt data-rt="zì"></rt></ruby>` per Han character. The annotation comes
  from `lookup(text)` (the [reading core](reading-core.md): Mainland pinyin and Hán Việt, Taiwan zhuyin) through the method's `annotate`. `enable()` first loads the
  core (`core/reading-loader.ts`, see [ADR 11](../adr/11-lazy-reading-core.md)); a failed load leaves the page untouched.
- **Copy stays clean.** The `<rt>` is empty; a style added by the method draws the annotation with `rt::before { content: attr(data-rt) }`
  and sets `user-select: none; pointer-events: none` on it. So `textContent`, `Selection.toString()` and the clipboard
  give the page's own text. Chromium needed no extra separator handling (checked in `ruby.spec.ts`, R5).
  B2 at the side draws from two attributes (`data-rt`, `data-tone`) in the same way.
- **Original nodes come back.** Each wrapper is mapped (weakly) to the page's own `Text` object. `disable()` puts that
  exact object back, so a framework holding a reference to it is not confused, and the body HTML is identical to before.
- **Never touched:** `script, style, noscript, template, textarea, input, select, option, pre, code, kbd, samp, ruby, rt,
  rp, svg, math, title`, `[contenteditable]` and anything carrying `data-phien-am` (`SKIP_SELECTOR`).
- **Page changes.** One `MutationObserver` on `body` (childList, subtree, characterData) queues new nodes. Anything inside
  a marked element is ignored, so B1 never re-processes its own inserts. It also observes each original `Text` it took out:
  a framework that keeps writing `nodeValue` on its held node gets the new text drawn again.
- **Long pages.** Work runs in batches of at most 8 ms and yields with `setTimeout(0)` between them. `enable()` does not
  wait for the pass: a method switch is never stuck behind a 2,000-paragraph page. `disable()` stops the pass at once.
  One line per pass: `[phien-am] <id>: N text node(s) in X ms, B batch(es), longest Y ms`.

## B2's looks

Two settings, shown in the popup only while B2 is chosen: `zhuyinPosition` (`side`, the default, or `top`) and `zhuyinFont`
(`page`, the default, or `lishu`). `renderers/ruby-zhuyin.ts` turns them into a `Look`: extra CSS, the attributes of each
`<rt>`, and a font to load. With `top` and `page` the look is empty and B2 draws exactly like B1.

- **At the side** (Taiwan book style). Chromium has no `ruby-position: inter-character`, so `<rt>` is an `inline-flex` box after the
  character. `core/zhuyin-parts.ts` splits the syllable: `::before` draws the symbols in a column (`data-rt`, one per line, the
  neutral dot ˙ on top), `::after` draws the tone mark to their right (`data-tone`).
- **Line breaks.** `<ruby>` stays `inline` with `white-space: nowrap`, so a character never parts from its zhuyin. It ends with an
  unseen ideograph (`::after`, font size 0, empty alternative text): without it Chromium starts a line with a ： or ； that follows.
- **Clerical script** (`lishu`, 隸書). The annotated characters use 教育部隸書 (`fonts/tw-moe-li/TW-MOE-Li.ttf`, 5.2 MB, about 4,800
  characters), loaded by `core/extension-font.ts` before the page is touched, and only for this choice. `disable()` removes the
  `FontFace` from the page; the loaded font stays in memory until the page is closed, for the next `enable()`. The license (CC BY-ND) allows no change to the file: no subset, no woff2, no zhuyin drawn into it.
- **Characters the font lacks** (most simplified ones) use the page's font. CSS cannot append the inherited list to a
  `font-family`, so each wrapper carries the font of the text it replaced as `--phien-am-font`. All of a pass's fonts are read before
  its first write. The zhuyin itself always uses the page's font, and so do Latin text and punctuation.

## Measured

Headless Chromium, the test page `test-pages/long.html` (2,001 text nodes: one heading, 2,000 paragraphs), page in front:

| What | Result |
|---|---|
| Text nodes processed | 2,001 in 108–173 batches |
| Longest single batch | 27–40 ms (budget 8 ms, plus the cost of the last node) |
| Longest gap in the page's own 5 ms timer | 103–168 ms (the first walk of the page) |
| Whole pass | 5–10 s, mostly layout of the new ruby between batches |

B2 on the same page, by look (three runs each, the machine shared with other work):

| Look | Whole pass | Longest batch | Longest gap |
|---|---|---|---|
| side, page font | 8.4–15.9 s | 47–91 ms | 179–219 ms |
| side, clerical script | 8.2–11.4 s | 41–69 ms | 173–217 ms |
| top, page font | 4.1–6.2 s | 46–57 ms | 153–233 ms |
| top, clerical script | 4.2–7.3 s | 48–94 ms | 161–188 ms |

At the side, a paragraph of 16 px text with `line-height: 24px` grows from 48 to 50 px over two lines.

The numbers move with machine load; the test asserts only the bounds (longest batch < 100 ms, gap < 250 ms).
If the page is in a background tab, Chromium itself slows its timers and the same pass shows gaps over a second: that is the
browser, not B1 blocking the page, so the test brings the page to the front before measuring.

A page that updates its own text on a timer (`test-pages/framework.html`, a node every 100 ms, four patterns):

| Pattern | With B1 on | After Tắt |
|---|---|---|
| keeps a `Text` and writes `nodeValue` | shows the new text with pinyin (20/20 samples) | latest text |
| `element.textContent = …` | new text with pinyin (20/20) | latest text |
| `replaceChildren(...)` list | new items with pinyin (20/20) | latest text |
| `removeChild` / `appendChild` on a held `Text` | the page's call throws `NotFoundError` on every tick (24–26 over the run), the text is still redrawn with pinyin | 0 errors, correct |

No error escapes uncaught (page errors 0 in every run). The last row is a limit: while B1 is on, the held `Text` is not in the
page (its wrapper is), so a framework that moves or removes it by reference fails, the same class of problem as Google
Translate with React. It cannot be fixed from the extension's isolated world. After `disable()` the original node is back
and the page works again.

## Known limits

- Readings above the character make lines taller and can overlap on a page with a fixed `line-height` (a grading matter, not a bug).
  B2 at the side makes them wider instead.
- Clerical script: if the page changes its font while B2 is on, characters the font lacks and the zhuyin keep the old one until the
  text is drawn again.
- B2 at the side is laid out for horizontal text; pages in vertical writing mode are not handled.
- The shapes of the zhuyin symbols come from the reader's own fonts.
- Shadow DOM and iframes are not touched; the whole page is processed, not only what is on screen (except in ["hold Alt" mode](hold-mode.md)).
- A framework that removes or moves a held `Text` by reference throws while B1 is on (above).
- A copied `<ruby>` marker node (the page called `cloneNode` on one) is replaced by its plain text on `disable()`.
