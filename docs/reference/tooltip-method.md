# Method Tooltip (`tooltip`)

Hover a Han character and a box appears near the pointer with the word under it and its pinyin, zhuyin and Hán Việt.
The page's text is never changed. `settings.tooltip` says which of the three rows the box has (all by default). At least one is always
on: the popup disables the last ticked box, and stored settings with none are read as all three.

## How it works (`renderers/tooltip.ts`)

1. `enable()` appends **one** marked host `<div data-phien-am="tooltip">` to `<html>` (not `<body>`, so the page's body is byte-for-byte
   what it was). The box lives in the host's open Shadow DOM. Showing and hiding only touch the shadow tree, so the page's own
   MutationObservers see nothing after `enable()`.
2. `mousemove` on `document` (capture, passive) goes through `core/throttle.ts` (at most one look per 50 ms, latest event wins).
3. `targetAt(x, y)`: `document.caretPositionFromPoint` (`caretRangeFromPoint` as fallback) gives a caret, which sits **between**
   characters. The character after it and the one before it are tried; the one whose client rect contains the pointer wins, so empty
   space at the end of a line is not a hit. Only text nodes count, and not inside `input, textarea, [contenteditable], pre, code`.
4. The pointer must rest on the same character for 150 ms before the box shows. Moving to another character restarts the wait.
5. `core/word.ts` finds the word: `Intl.Segmenter('zh', { granularity: 'word' })` over a window of 64 units each side of the character.
   Chosen over `pinyin-pro`'s `segment` because it is built into Chrome (no bytes), reads Traditional as well as Simplified,
   and does not tie word boundaries to the pronunciation library. The reading is looked up on the whole **window** and then sliced
   to the word, so a polyphone still sees its neighbours (行 in 行長 is `háng`).
6. Hidden by: pointer leaving the character or the window, any scroll, Esc (stays hidden until the pointer leaves that character).
7. `disable()` removes the four listeners, cancels the timers and removes the host: `countLeftovers() === 0`.

In ["hold Alt" mode](hold-mode.md) all of this exists only while Alt is held, and `enable()` shows the box at once for the word
already under the pointer.

## Isolation

- Host: `all: initial !important` plus position, size, z-index and `pointer-events: none`, set through CSSOM (`style.setProperty(..., 'important')`).
  Inline important beats any page rule, even `div { display: none !important }`, and CSSOM calls are not blocked by a CSP without `'unsafe-inline'`.
- Box style: a constructed stylesheet (`adoptedStyleSheets`), which a page CSP does not block; a `<style>` in the shadow root is the fallback.
  `tests/e2e/tooltip.spec.ts` runs it under `default-src 'self'`.
- `pointer-events: none` on the host: the box never takes the pointer, so it cannot flicker or block clicks.

## Limits

- No meaning (CC-CEDICT or Vietnamese) yet; no touch trigger; no keyboard trigger other than "hold Alt" mode; not run together with Đổi font or Ruby.
- Text split across several text nodes (inline tags inside a word) is segmented per text node, so a word can be cut at a tag.
- Text inside shadow roots of the page and inside iframes is not looked at (`caretPositionFromPoint` is called without `shadowRoots`).
- In headless Chromium, several mouse steps over a form field stall about 3 s, with the extension off too, so the T5 test moves once per field.
