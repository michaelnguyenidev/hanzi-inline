# "Hold Alt" mode

Popup: the switch "Chỉ hiện khi giữ Alt" (off by default) and the scope, "Cả phần đang thấy trên màn hình" (default) or
"Chỉ đoạn văn dưới con trỏ chuột". Stored as `holdAlt` and `holdScope`, one choice shared by all methods. The switch works for every
method. The popup shows the scope only while the switch is on and the method is not Tooltip, which does not use it.

Why readings are put in on press instead of being hidden with CSS: [ADR 12](../adr/12-hold-alt-insert-on-press.md).

With it on, the page is as if the extension were not there: no `data-phien-am` element or attribute, no `FontFace`, the
same body HTML. Holding Alt for 150 ms shows the chosen method; releasing Alt takes it away and puts the page's own
`Text` objects back.

## The key (`core/hold-key.ts`)

- Listeners exist only while the switch is on and a method is chosen.
- Other keys pressed while Alt is down change nothing. A key repeat is not a press.
- The hold also ends when the window loses focus, the tab is hidden or the page is left, because the page never sees the release then. If a
  release was lost some other way, the next key or mouse move without Alt ends it. Alt has to be pressed again after that.
- AltGr does not count: not as its own key, not as a modifier, not as Ctrl+Alt (how some Windows layouts report it). So
  Ctrl followed by Alt does nothing; Alt followed by Ctrl is a normal hold.
- Nothing starts while the focus is in a text input, a textarea or an editable area, and no key is blocked there.
- An accepted press of Alt and its release are `preventDefault`ed, meant to keep Chrome from moving the focus to its menu on
  Windows and Linux. So with the switch on, a tap of Alt on a page does not open that menu either. That it works cannot be
  tested headless; it is a row of the human checks (#3).

## Switching (`core/controller.ts`)

`press()` and `release()` go through the same queue as a settings change, so two `enable()` never overlap. A method gets
`enable(settings, hold)`; without `hold` it works as it always did. `hold.signal` is aborted at the moment of release,
outside the queue: a method that is still loading must then stop before it touches the page. When the switch is on,
choosing a method calls its `prepare()`, which loads what it needs (`reading.js`; for
Đổi font, and for Ruby with a chosen font, the font files that the page's text needs, kept in memory between presses and on the page only during one).

## The scope (`core/scope.ts`)

| Method | Whole screen | Paragraph under the pointer |
|---|---|---|
| Ruby | text nodes with a part on screen; scrolling adds the ones that come in, and those that leave stay until release | the text nodes of the paragraph that have a part on screen; scrolling adds more; another paragraph replaces it, the space between two keeps the last |
| Đổi font | same, by marking the parent element of each text node (`data-phien-am="font-text"`) | same |
| Tooltip | not used: the box shows for the word under the pointer, at once on press, then as [usual](tooltip-method.md) | |

A paragraph is a run of inline content in one block; a nested block or `<br><br>` ends it.

## Keeping the line in place (`core/anchor.ts`)

Readings make lines taller, or wider (zhuyin at the side), so the text wraps and stacks differently. Around each change of the page, in the same task, one character is measured before and after,
and the page (and a scrolling area inside it) is scrolled by the difference. The character is the one under the pointer in
paragraph scope, or the first one of the line nearest to the middle of the screen. It is remembered as an element plus an
offset in its text, which no method changes, so it survives the swap of `Text` nodes.

## Measured

Headless Chromium, 1280×720, `tests/e2e/hold.spec.ts`; the numbers move with machine load.

| What | Đổi font | Ruby, page font | Ruby in clerical script | Bound |
|---|---|---|---|---|
| All text on screen of `long.html` shown, after the 150 ms: CI runner | 36–56 ms | 13–44 ms | 35–49 ms | 300 ms |
| The same on a busy development machine | 145–338 ms | 43–176 ms (256 and 299 ms once each) | 194–281 ms | 300 ms |
| Movement of the line on press and on release | 0.5 px | 0 px | 0.5 px | 5 px |

For Đổi font and for Ruby with a chosen font most of the time is one layout of the whole page: registering a `FontFace` makes Chromium lay out all text again. That is
why they can go over the bound when the machine is busy, and why the AC10 test of Đổi font has failed there; read the CI run before looking for a bug.

The other fonts were compared once with these (#16), in turns on a machine under heavy load, three runs of three presses each. Every one of them had presses over the 300 ms bound there,
the fonts measured above too: LXGW WenKai TC, in many files, took 349–752 ms against 393–659 ms for clerical script; Mengshen Sans and Taiwan Pinyin Kai,
in one file, took 287–704 ms and 242–631 ms against 291–478 ms for Bpmf Huninn.

## Limits

- Lines wrap differently with readings, so the far end of the kept line can move to the line before or after.
  Mengshen Sans has narrower punctuation than most page fonts, so a paragraph can have fewer lines while Alt is held.
  After scrolling with Alt held, the line being read was then 21 px off on release in the test page, one line of it, every time.
- A page too short to scroll, or a line in a `position: fixed` box that does not scroll, cannot be corrected: it moves.
- Đổi font marks elements, not text. In paragraph scope, an article written as bare text with `<br><br>` in one block changes
  font as a whole. Text the page adds while Alt is held gets the font at the next scroll or pointer move.
- With the switch on, `reading.js` is loaded in every open page for Ruby and Tooltip, not only when Alt is pressed. The chosen font of Đổi font or Ruby is
  loaded ahead in every open page with Chinese text too: up to 21 MB (Mengshen Sans) for a font in one file. A press before that is done shows the font only when it is loaded.
- Iframes and shadow roots are not touched, and while the focus is in an iframe, the popup or the address bar the page gets no key.
