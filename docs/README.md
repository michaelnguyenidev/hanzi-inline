# docs

Read `architecture.md` first.

- [architecture.md](architecture.md) — parts of the extension, the data flow from popup to page, the renderer contract
- [reference/font-method.md](reference/font-method.md) — method A: how the font is loaded, what it cannot do, what was measured under a strict CSP
- [reference/tooltip-method.md](reference/tooltip-method.md) — method D: the hover box, word boundaries, how its style is isolated, limits
- [reference/ruby-methods.md](reference/ruby-methods.md) — methods B1 (pinyin), B2 (zhuyin), B3 (Hán Việt): one shared ruby walker, how copy stays clean, B2 at the side and in clerical script, batch processing, what was measured on a long page and a framework-like page
- [reference/ruby-methods.md](reference/ruby-methods.md) — methods B1 (pinyin), B2 (zhuyin), B3 (Hán Việt): one shared ruby walker, how copy stays clean, batch processing, what was measured on a long page and a framework-like page
- [reference/hold-mode.md](reference/hold-mode.md) — "hold Alt" mode: when Alt counts as held, screen and paragraph scope, keeping the line in place, what was measured, limits
- [reference/reading-core.md](reference/reading-core.md) — the pure reading lookup for B, C, D: steps, override tables, the Taiwan zhuyin layer, accuracy, size
- [adr/README.md](adr/README.md) — decisions, one file each
