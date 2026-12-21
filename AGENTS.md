# hanzi-inline

Chrome extension (Manifest V3, WXT + TypeScript) that shows pinyin, zhuyin and Hán Việt inline next to
Chinese characters on any web page. Several display methods live in one extension so they can be
compared on the same test pages; the winner is kept. Plan and status: epic #1.

## Commands

None yet — the extension scaffold lands with issue #2. Once it exists, list the install, dev, build and
test commands here.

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
