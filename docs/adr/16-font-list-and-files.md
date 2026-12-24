# 16 — one list of fonts, chunk lists read on demand, some fonts downloaded by the build

## Context

The owner wants many fonts to compare on real pages, and will drop most of them later (#16). There are 25, about 145 MB. A font from
Fontsource comes in about a hundred files; the list of which file has which characters is about 85 KB. The one font there was had its
list built into the content script, which runs on every page and has a budget of 150,000 bytes. Five fonts (about 72 MB) are not on npm.

## Options

- Chunk lists in the content script: over 1 MB for all of them.
- Chunk lists in the package, one JSON per font, read when the font is chosen: one small read more before the font shows, and one more kind of
  web-accessible file.
- The five fonts committed: the build needs no network, but git keeps 72 MB for good, for fonts that are likely to go.
- The five fonts downloaded by the build and checked by SHA-256.

## Choice

One list, `fonts/registry.ts`, read by the settings, the popup, the build and the checks. One `chunks.json` per font in the package. The five fonts
are downloaded into `.cache/fonts/`, which git ignores. It is TypeScript without imports, because Node runs it as it is and strict `tsc` refuses
an `.mjs` file.

## Consequences

- Dropping a font is one entry deleted; settings that name it fall back to the default.
- The first build on a clean clone needs the network and gets 72 MB. If an address stops working the build stops: put the file (the hash says which)
  in `.cache/fonts/`, or drop the font.
- `ci.yml` does not build any more: it only calls the handbook's workflow, which has no place for a cache step. `extension-checks.yml` builds, on every branch.
- `pnpm compile` and `pnpm test` must pass without `.cache/fonts/`: nothing may read it when `wxt.config.ts` is loaded.
- A page can read the font files and lists of the extension, as it could before for the first font (see ADR 11).

## Since #22

The list was cut to the fonts the owner chose, and no font is downloaded any more. One of the five, Taiwan Pinyin Kai, stayed: its source
repository was gone, so its release file and license are now in `assets/fonts/taiwan-pinyin-kai/` (about 6 MB in git), and a clean clone builds
without fetching a font. One list and one `chunks.json` per font stay as decided. The build can still download a source with an https address;
CI no longer caches `.cache/fonts/`.
