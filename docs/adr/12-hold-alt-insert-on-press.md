# 12 — "hold Alt" puts readings in on press and takes them out on release

## Context

In "hold Alt" mode the page must look, and be, as if the extension were not there while Alt is up, and the readings must
be there within 300 ms once Alt counts as held. The ruby methods need 5–10 s for all of a 2,000-paragraph page.

## Options

- Process the whole page once, and show or hide the readings with CSS. Fast on press, but the page keeps thousands of our
  nodes while nothing is shown, and a framework that moves a `Text` it holds keeps failing (see `docs/reference/ruby-methods.md`).
- Put the readings in on press, only for the text in scope, and take them out on release.

## Choice

The second. About 25 text nodes are on screen at a time, so the work fits the limit. What takes long and does not touch the
page (the reading core, the font files) is loaded when the mode is turned on (`prepare()`).

## Consequences

- With Alt up there is no trace on the page, and the `removeChild` limit of the ruby methods exists only while Alt is held.
- Methods need to know what is in scope (`core/scope.ts`) and follow scrolling and the pointer.
- Lines get taller on each press and lower on each release, so the line being read has to be kept in place (`core/anchor.ts`).
- The core or the fonts are loaded on every open page while the mode is on, even where Alt is never pressed.
