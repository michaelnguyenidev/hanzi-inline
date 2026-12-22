# 14 — zhuyin follows the Taiwan standard, as a layer after the Mainland lookup

## Context

The reading core answered in the Mainland standard for everything, and zhuyin was the pinyin written in other letters. Zhuyin is
read in Taiwan, where many common words differ (垃圾, 星期, 企業, 研究). The owner chose Taiwan for the zhuyin and Mainland for the pinyin (2026-12-22, #14).

## Options

- Taiwan pinyin rows in `customPinyin`: small, but it changes the pinyin too, and through it the Hán Việt, which is looked up by character plus pinyin.
- Zhuyin from a Taiwan dictionary alone, by longest match: loses the context the core sees (他很好學 came out as ㄏㄠˇ).
- A layer after the lookup that replaces the core's zhuyin only where no Taiwan phrase allows it.

## Choice

The layer (`core/reading/zhuyin-tw.ts`), with data cut from the McBopomofo dictionary (MIT). Text with any simplified-only character is left Mainland.
The rule and the data are described in [reading-core.md](../reference/reading-core.md) § Taiwan zhuyin.

## Consequences

- D can show Mainland pinyin beside Taiwan zhuyin (垃圾: lā jī / ㄌㄜˋ ㄙㄜˋ). The owner accepted this as a real regional difference.
- Hong Kong text that uses 着 for 著 counts as simplified and keeps the Mainland zhuyin.
- `reading.js` grew by about 130 KB gzipped; the content script did not. `pnpm check:manifest` holds `reading.js` to 150,000 bytes over its size before #14.
