# 2 — e2e finds the extension id from the unpacked path

## Context

Playwright needs the extension id to open `chrome-extension://<id>/popup.html`. Phase 1 has no background script, so
the id cannot be read from a service worker.

## Options

- A fixed `key` in the manifest: a stable id, but the tested manifest differs from the shipped one, and a `key` is
  unwanted in a Web Store upload.
- An empty background service worker: gives the id, but adds a surface to the extension only for tests.
- Compute the id: for an unpacked extension without `key`, Chrome derives it from `sha256(absolute path)`, first 32 hex
  digits, each mapped to `a`–`p`.

## Choice

Compute it (`unpackedExtensionId` in `tests/e2e/fixtures.ts`). The tests load the exact built manifest and nothing is
added to the product. If a Chrome release changes the derivation, the popup fixture fails at its first step
(`popup.html` does not load), which points here.

## Consequences

The path must be the real path (`realpath`), which the fixture does.
