# docs

Read `architecture.md` first.

- [architecture.md](architecture.md) — parts of the extension, the data flow from popup to page, the two languages, the renderer contract
- [reference/font-method.md](reference/font-method.md) — method Đổi font, and the list of fonts it shares with Ruby: how to add or drop one, how a font is packaged and loaded, what it cannot do, what was measured under a strict CSP
- [reference/tooltip-method.md](reference/tooltip-method.md) — method Tooltip: the hover box, its rows, word boundaries, how its style is isolated, limits
- [reference/ruby-methods.md](reference/ruby-methods.md) — method Ruby: a reading, Hán Việt below and a font in any combination, what is put on the page, how copy stays clean, line breaks, the chosen font, what was measured on a long page and a framework-like page
- [reference/hold-mode.md](reference/hold-mode.md) — "hold Alt" mode: when Alt counts as held, screen and paragraph scope, keeping the line in place, what was measured, limits
- [reference/reading-core.md](reference/reading-core.md) — the pure reading lookup for Ruby and Tooltip: steps, override tables, the Taiwan zhuyin layer, accuracy, size
- [adr/README.md](adr/README.md) — decisions, one file each
