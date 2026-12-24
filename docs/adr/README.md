# Architecture decisions

- [2-e2e-extension-id.md](2-e2e-extension-id.md) — how e2e finds the extension id with no background script
- [5-font-faces-not-css.md](5-font-faces-not-css.md) — why method A registers `FontFace` objects instead of injecting `@font-face` CSS
- [11-lazy-reading-core.md](11-lazy-reading-core.md) — why the reading core is its own web-accessible file, imported only when a method needs it
- [12-hold-alt-insert-on-press.md](12-hold-alt-insert-on-press.md) — why "hold Alt" inserts readings on press instead of toggling them with CSS
- [14-taiwan-zhuyin.md](14-taiwan-zhuyin.md) — why zhuyin follows the Taiwan standard while pinyin stays Mainland, and why it is a layer after the lookup
- [15-one-ruby-method.md](15-one-ruby-method.md) — why pinyin, zhuyin and Hán Việt are options of one Ruby method, and how old settings are converted
- [16-font-list-and-files.md](16-font-list-and-files.md) — why one list of fonts feeds everything, why chunk lists are files read on demand, and why some fonts were downloaded by the build (none is today)
