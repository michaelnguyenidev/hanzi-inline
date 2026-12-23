# 15 — one Ruby method with options, not one method per annotation

## Context

Pinyin, zhuyin and Hán Việt over the characters were three methods with the same page walker. The owner wanted to combine a
reading with Hán Việt and with a font (2026-12-23, #15). Only one method can be on at a time.

## Options

- Keep the three methods and let two be on together. Two walkers cannot share the page: each replaces the page's text nodes and
  skips what the other put there.
- A method id per combination: sixteen of them now, and twice as many with each new choice.
- One method, whose options say what is drawn for a character.

## Choice

The third. `Settings` has a group of options per method (`ruby`, `tooltip`), so each keeps its own while another is on. The walker
(`core/ruby-renderer.ts`) knows no option; `renderers/ruby.ts` turns them into a `Look`.

Settings stored in the old shape are converted when read, and written back at the first save. Not on load: every open tab loads
the settings, and they would all write at once.

## Consequences

- A character is drawn as one `<ruby>`, or as two nested ones when it has two annotations. The line breaks need care: see
  [ruby-methods.md](../reference/ruby-methods.md) § Layout.
- Two annotations make the pass over a long page slower (measured there).
- A new font or reading is a new value of an option, and works with all the others.
- `normalize` has to keep reading the old shape for as long as someone may update from it.
