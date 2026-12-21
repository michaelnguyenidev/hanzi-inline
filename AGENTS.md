# hanzi-inline

Chrome extension (Manifest V3, WXT + TypeScript, vanilla popup) that shows pinyin, zhuyin and Hán Việt inline on pages
with Chinese characters. Phase 1 is the skeleton: a popup, a method switcher and two dummy renderers. Phase 2 adds the first real method,
A (`font`): the Bpmf Huninn font, zhuyin only. Plan and status: epic #1. Read `docs/README.md` first, then `docs/architecture.md`. Third-party files and licenses: `THIRD_PARTY_NOTICES.md`.

## Commands

Node 24 and pnpm, pinned by `packageManager` / `engines`. `devbox.json` is for the owner's own machine only.

| Command | What it does |
|---|---|
| `pnpm install` | install; `esbuild` build script is allowed by `pnpm.onlyBuiltDependencies` |
| `pnpm compile` | typecheck, strict |
| `pnpm test` | Vitest unit tests (`tests/unit/`) |
| `pnpm build` | build to `.output/chrome-mv3/`; must print no warnings |
| `pnpm check:manifest` | fail if the built manifest asks for anything beyond `storage` and the font chunks as web-accessible files |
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
  attribute without it.
- Renderers never read storage or listen for settings; only `Controller` does, and it queues switches. A renderer
  that is slow must still never run two `enable()` at once. Renderers never call each other: shared code goes in `core/`.
- Adding a method: an entry in `METHOD_OPTIONS` (`utils/settings.ts`), a file in `renderers/`, an entry in `RENDERERS`
  (`renderers/index.ts`). TypeScript fails the build if the last is forgotten.
- Permissions stay at `storage` only, and the extension makes no network request (the font is read from the package
  itself). The only `web_accessible_resources` are the font chunks. CI enforces all of it (`pnpm check:manifest`, e2e).
- CI: `ci.yml` is the handbook gate (typecheck, Vitest, build); `extension-checks.yml` adds the zero-warning build,
  the manifest check and the e2e. Both run on every branch.
- `core/reading/` is a pure lookup (`lookup(text)`): no DOM, no storage, no network. Pronunciation fixes go in `core/reading/overrides.ts`, and each row needs a sentence in `tests/fixtures/polyphones.json`. See `docs/reference/reading-core.md`.
- One commit per method, so dropping a method is one clean revert.
- Popup design and wording are out of scope until the pre-Store phase (they go to Gwen and Wren).
