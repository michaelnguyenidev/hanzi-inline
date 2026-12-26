# hanzi-inline

Chrome extension (Manifest V3, WXT + TypeScript, vanilla popup) that shows pinyin, zhuyin and Hán Việt inline on pages
with Chinese characters. Three methods: Đổi font (`font`, a font with zhuyin or pinyin drawn in it), Ruby (`ruby`: a reading, Hán Việt below
and a font, in any combination, drawn by CSS) and Tooltip (`tooltip`). Plan and status: epic #1. Read `docs/README.md` first, then `docs/architecture.md`. Third-party files and licenses: `THIRD_PARTY_NOTICES.md`.

## Commands

Node 24 and pnpm, pinned by `packageManager` / `engines`. `devbox.json` is for the owner's own machine only.

| Command | What it does |
|---|---|
| `pnpm install` | install; `esbuild` build script is allowed by `pnpm.onlyBuiltDependencies` |
| `pnpm compile` | typecheck, strict |
| `pnpm test` | Vitest unit tests (`tests/unit/`) |
| `pnpm build` | build to `.output/chrome-mv3/`; must print no warnings. A font with an https address in `fonts/registry.ts` (none today) is downloaded into `.cache/fonts/` first (`pnpm fetch:fonts`) |
| `pnpm check:manifest` | fail if the built manifest asks for anything beyond `storage`, or exposes more than the fonts, their `chunks.json` and `reading.js`; if the packaged fonts are not those of `fonts/registry.ts`, each with its license, its hash and a row in `THIRD_PARTY_NOTICES.md`; or if the content script bundles the reading core or a chunk list; or if the content script holds the popup's words; or if an icon of `public/icon/`, or the name or description in `public/_locales/`, is wrong |
| `pnpm test:e2e` | build, then Playwright with the unpacked extension in headless Chromium (`tests/e2e/`) |
| `pnpm zip` | package for the Web Store |
| `pnpm dev` | opens Chrome with the extension (human check, not for agents) |

Quick smoke for a change: `pnpm compile && pnpm test`; add `pnpm test:e2e` if content script, popup or renderers changed.
First e2e run on a machine needs `pnpm exec playwright install chromium`.

## How work runs here

- Trunk is `main`. One issue = one branch = one PR (`<type>/<slug>-<N>`). Tier B: no production target,
  no `dev` branch.
- `.github/project.yml` is the repo descriptor; CI in `.github/workflows/` is copy-and-own from the
  colab-handbook (`colab update .` shows drift).
- `autonomy: auto-trunk` — agents may merge their own PR when CI is green and review passed, **but only
  after posting the report below**. A merge without the report is a violation.
- The code agent is Dex (personal project, no secrets).

## Báo cáo sau mỗi lần merge

Epic #1 is the only status board of the project. After every merge into `main`, the ship session posts
**one comment on epic #1, in Vietnamese**, with exactly these lines:

```
Đã merge: #<issue> — <title> — <PR link> — <commit sha>
Đã làm: <1–3 lines>
Tiếp theo: <the next issue to work on, or "chờ anh Michael: …">
```

Do not merge until this comment can be posted. If it cannot be posted (no network, no permission), stop
and leave the PR open.

## Rules that bite

- Everything a renderer adds to a page carries `data-phien-am` (`MARKER_ATTR`). The e2e suite fails on any node or
  attribute without it ("Cỡ chữ", which is no renderer, has its own, below).
- Renderers never read storage or listen for settings; only `Controller` does, and it queues switches. A renderer
  that is slow must still never run two `enable()` at once. Renderers never call each other: shared code goes in `core/`.
- "Hold Alt" mode (`settings.holdAlt`): `enable(settings, hold)` may change only the text in scope, must check `hold.signal.aborted`
  after every wait, and keeps the line being read in place with `core/anchor.ts`. Without `hold`, a method works as before. See `docs/reference/hold-mode.md`.
- Adding a method: an entry in `METHOD_OPTIONS` (`utils/settings.ts`), a file in `renderers/`, an entry in `RENDERERS`
  (`renderers/index.ts`). TypeScript fails the build if the last is forgotten. Its options are a group of their own in `Settings`, read in
  `normalize` and merged in `mergeSettings`, and a `<fieldset data-method="<id>">` in the popup.
- A word the popup shows goes in `entrypoints/popup/text.ts`, in both languages, never in `index.html`, `utils/settings.ts` or
  `fonts/registry.ts` (HTML names it with `data-text` / `data-label`). A new method, option or font needs its words there, else
  `pnpm compile` fails. The content script never imports that file. The name and description of the extension are also in
  `public/_locales/`. The language choice is its own storage key, not a part of `Settings`. See `docs/architecture.md`.
- A new option of Ruby goes in `RubySettings` and `lookFor` (`renderers/ruby.ts`), never in a new method id: options must combine.
- Changing what is stored: `normalize` must still read the old shape, with a unit test per old value.
- Permissions stay at `storage` only, and the extension makes no network request (the fonts are read from the package
  itself). The only `web_accessible_resources` are the font files, their `chunks.json` lists and `reading.js`. CI enforces all of it (`pnpm check:manifest`, e2e).
- "Cỡ chữ" (text size per hostname) is not an option of a method: keep it out of `Settings`, the `Controller` and `renderers/`. It marks page elements with `data-phien-am-size`, never `data-phien-am`. See `docs/architecture.md`.
- Fonts: `fonts/registry.ts` is the one list, for Đổi font and Ruby. To drop a font, delete its entry. To add one: an entry, a row in the table of `THIRD_PARTY_NOTICES.md`, its `fontKind` words in
  `entrypoints/popup/text.ts`, and a `devDependencies` line if it is from npm. Tests go by the list, never by a font's name (`lishu` is the exception). Only `core/font-set.ts` loads them, and only the chosen one; never put a chunk list in the content
  script. `pnpm compile` and `pnpm test` must pass with no `.cache/fonts/`. See `docs/reference/font-method.md` and `docs/adr/16-font-list-and-files.md`.
- `assets/fonts/tw-moe-li/TW-MOE-Li.ttf` is CC BY-ND: never subset, convert or edit it. See `THIRD_PARTY_NOTICES.md`.
- The reading core is not in the content script: Ruby and Tooltip load it in `enable()` (or `prepare()`) through `core/reading-loader.ts`.
  Code the content script reaches imports only types from `core/reading`. See `docs/adr/11-lazy-reading-core.md`.
- CI: `ci.yml` is the handbook gate (typecheck, Vitest); `extension-checks.yml` has the zero-warning build,
  the manifest check, a zip under 35 MB and the e2e. Both run on every branch.
- `core/reading/` is a pure lookup (`lookup(text)`): no DOM, no storage, no network. `core/reading/hanviet-data.ts` is generated by `scripts/build-hanviet.mjs` and `core/reading/zhuyin-tw-data.ts` by `scripts/build-zhuyin-tw.mjs`, never edited by hand. Pinyin is Mainland, zhuyin is Taiwan. Pronunciation fixes go in `core/reading/overrides.ts`: a pinyin row needs a sentence in `tests/fixtures/polyphones.json`, a Taiwan zhuyin row one in `tests/fixtures/zhuyin-taiwan.json`. See `docs/reference/reading-core.md`.
- Ruby is `core/ruby-renderer.ts` (walks the page, knows no option) and `renderers/ruby.ts` (what is drawn, as a `Look`). It finds nodes through `core/text-nodes.ts`, works through `core/batch.ts`, and puts back the page's own `Text` objects on `disable()`. The marker value `ruby` is only for wrappers and the outermost `<ruby>` of a character; parts inside use `ruby-…`. See `docs/reference/ruby-methods.md`.
- One method per file in `renderers/`, and one commit per new method, so dropping it is one clean change.
- Popup design and wording are out of scope until the pre-Store phase (they go to Gwen and Wren).
