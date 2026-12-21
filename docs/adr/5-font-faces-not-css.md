# 5 — method A registers `FontFace` objects, not `@font-face` CSS

## Context

The font comes as 104 woff2 chunks split by `unicode-range`. The first plan was to generate an `@font-face` rule per
chunk into the injected `<style>`. That makes the font load depend on the page's `style-src` and `font-src`, and gives no
hook to catch a refused load.

## Options

- `@font-face` rules in the `<style>`: simple, but a refused load is silent, and there is no place to retry.
- `FontFace` objects (`new FontFace(family, "url(...)", { unicodeRange })` added to `document.fonts`): same lazy loading
  by range, `load()` rejects when refused, and the same constructor takes bytes for a fallback.

## Choice

`FontFace` objects. The `<style>` only carries the `font-family` rule. `disable()` removes the faces with
`document.fonts.delete`, which `countLeftovers()` cannot see, so e2e checks `document.fonts` directly.

## Consequences

The bytes fallback needs no second code path for the CSS. Every face is removed one by one on `disable()`; forgetting
that leaves the font registered on the page (the e2e test for A → Tắt fails if it is dropped).
