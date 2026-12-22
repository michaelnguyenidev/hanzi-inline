# Methods B1, B2, B3 — ruby (`ruby-pinyin`, `ruby-zhuyin`, `ruby-hanviet`)

| Method | Popup label | Draws over each Han character |
|---|---|---|
| B1 `ruby-pinyin` | "B1 — Ruby pinyin (chỉ pinyin)" | pinyin (`ReadingChar.pinyin`) |
| B2 `ruby-zhuyin` | "B2 — Ruby zhuyin (chỉ zhuyin)" | zhuyin (`ReadingChar.zhuyin`), above the character |
| B3 `ruby-hanviet` | "B3 — Ruby Hán Việt (chỉ Hán Việt)" | the first Han Viet reading (`ReadingChar.hanViet[0]`); a character with none stays plain text |

All three are one page walker, `core/ruby-renderer.ts` (`createRubyRenderer(id, annotate)`), with `core/text-nodes.ts`
(finding the text nodes) and `core/batch.ts` (time-sliced processing). A method is a file in `renderers/` of one line: its id and
its `annotate` function. Each always draws its own reading and ignores the three reading toggles. The rest of this page
says "B1" where it measured B1; the walker is the same code for B2 and B3 (the same test suite, `tests/e2e/ruby.spec.ts`,
runs for each). Zhuyin to the right of the character (Taiwan book style) is not built; it would be CSS on top of this.

## How it works

- Every page text node that holds a Han character is replaced by `<span data-phien-am="<id>">` holding plain text
  runs and one `<ruby data-phien-am="<id>">字<rt data-rt="zì"></rt></ruby>` per Han character. The annotation comes
  from `lookup(text)` (the [reading core](reading-core.md): Mainland pinyin and Hán Việt, Taiwan zhuyin) through the method's `annotate`. `enable()` first loads the
  core (`core/reading-loader.ts`, see [ADR 11](../adr/11-lazy-reading-core.md)); a failed load leaves the page untouched.
- **Copy stays clean.** The `<rt>` is empty; a style added by the method draws the annotation with `rt::before { content: attr(data-rt) }`
  and sets `user-select: none; pointer-events: none` on it. So `textContent`, `Selection.toString()` and the clipboard
  give the page's own text. Chromium needed no extra separator handling (checked in `ruby.spec.ts`, R5).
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

## Measured

Headless Chromium, the test page `test-pages/long.html` (2,001 text nodes: one heading, 2,000 paragraphs), page in front:

| What | Result |
|---|---|
| Text nodes processed | 2,001 in 108–173 batches |
| Longest single batch | 27–40 ms (budget 8 ms, plus the cost of the last node) |
| Longest gap in the page's own 5 ms timer | 103–168 ms (the first walk of the page) |
| Whole pass | 5–10 s, mostly layout of the new ruby between batches |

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

- `ruby` makes lines taller and can overlap on a page with a fixed `line-height` (a grading matter, not a bug).
- Shadow DOM and iframes are not touched; the whole page is processed, not only what is on screen (except in ["hold Alt" mode](hold-mode.md)).
- A framework that removes or moves a held `Text` by reference throws while B1 is on (above).
- A copied `<ruby>` marker node (the page called `cloneNode` on one) is replaced by its plain text on `disable()`.
