# Reading core (`core/reading/`)

A pure function for methods B, C, D: `lookup(text)` returns one entry per code point of `text`, in order:
`{ char, isHan, pinyin, zhuyin, hanViet }`. Non-Han characters (Latin, digits, punctuation) pass through with `pinyin` and
`zhuyin` set to `null` and `hanViet` empty. Joining the `char` fields gives the input back. It reads no DOM, no storage, and makes no
network request. Standard: Mainland.

## Steps

1. **`simplify.ts`**: traditional to simplified, code point by code point (`opencc-js/t2cn`, locale `tw`; the `full` build
   is not used, it is much bigger). The text is converted as a whole so OpenCC can use context. If the length changes,
   it is converted character by character instead; a character that still cannot keep the length stays as it is.
   The simplified text is only used to look the reading up; `char` is always the original.
2. **`pinyin-pro`** reads the simplified text (`toneType: 'symbol'`, tone marks; neutral tone has no mark). It matches
   words by itself, no segmenter needed. Before the lookup, `index.ts` loads the override layers with `customPinyin`.
3. **`overrides.ts`** (Mainland) and **`taiwan.ts`** (Taiwan, empty on purpose): simplified phrase to pinyin, one
   syllable per character. The Taiwan layer is merged last so it wins; it is the place to hang a Taiwan standard later.
   Each row in `overrides.ts` needs a sentence in `tests/fixtures/polyphones.json` that contains it
   (a unit test checks that).
4. **`zhuyin.ts`**: pinyin syllable to zhuyin by table. First tone has no mark, neutral tone is `˙` before the syllable.
5. **`hanviet.ts`**: `hanViet: string[]` (the default reading first), looked up by the **original character plus its pinyin**,
   so 長 zhǎng is `trưởng` and 長 cháng is `trường`. The pinyin is turned into the data's key first (`zhǎng` to `zhang3`, `lǜ` to `lu:4`,
   neutral tone to `5`). A character the data reads one way whatever the pinyin (key `*`) answers for any pinyin. No match: empty list.
   The data is `hanviet-data.ts`, **generated** by `node scripts/build-hanviet.mjs <hanviet.csv> <source commit sha>` from
   [ph0ngp/hanviet-pinyin-wordlist](https://github.com/ph0ngp/hanviet-pinyin-wordlist) (MIT, notice in `THIRD_PARTY_NOTICES.md`) and committed;
   do not edit it by hand. The source has traditional characters only, so the script adds each simplified form as an alias key
   (`opencc-js/t2cn`, merged when several traditional characters share one: 干 from 幹 乾 干). There is no Hán Việt override table yet.

If `pinyin-pro` ever returns a different number of items than code points, the lookup falls back to one call per
character, so a position can never shift.

## Accuracy

`tests/fixtures/polyphones.json` holds 42 sentences, 56 polyphone answers (Mainland standard, approved by the owner).
Do not change an answer to fit the library. The unit test prints the score and fails under 84%.

| Lookup | Correct / 50 |
|---|---|
| `pinyin-pro` on traditional text | 26 |
| `opencc-js` tw to cn, then `pinyin-pro` | 42 (84%) |
| the same plus the rows in `overrides.ts` | 50 |

The table above was measured on the first 41 sentences (50 answers). Sentence 42 (`銀行的行長說：…`, added by B1 for 看著/銀行 on a real page) made `pinyin-pro` answer 行 as `xíng` in 銀行 followed by 行長 in a longer sentence; with the `银行` row all 56 answers are right (55/56 without it).

The fixture is a floor, not proof of 100% on real pages: the override rows were written to fit it.

Hán Việt: `tests/unit/hanviet.test.ts` checks 26 hand-checked character + pinyin pairs and the share of Han characters in the
fixture sentences that get a reading, as written and after `toSimplified` (both 100% of 270, the test fails under 95%).
Neutral-tone characters are why the pinyin key maps no tone to 5; the spike found them as the only gaps.

## Size

The core is not in the content script. It is built as its own file, `reading.js` (581,470 bytes, 269,851 gzipped; the Hán Việt
data `hanviet-data.ts` is about 210 KB of it), and B1/B2/B3 and D import it through `core/reading-loader.ts` when they are
turned on; Tắt and A never load it. Why and how: [ADR 11](../adr/11-lazy-reading-core.md).

| content script | bytes | gzipped |
|---|---|---|
| with the core bundled (before #11, at `53bd786`) | 686,435 | 313,640 |
| without it (#11) | 105,715 | 42,644 |

`pnpm check:manifest` fails if the content script grows past 150,000 bytes, so a value import of `core/reading` from code
the content script reaches (which bundles the core back in) does not go unnoticed. Code there imports types only.
