# Reading core (`core/reading/`)

A pure function for methods B, C, D: `lookup(text)` returns one entry per code point of `text`, in order:
`{ char, isHan, pinyin, zhuyin }`. Non-Han characters (Latin, digits, punctuation) pass through with `pinyin` and
`zhuyin` set to `null`. Joining the `char` fields gives the input back. It reads no DOM, no storage, and makes no
network request. Hán Việt is not here (a later phase). Standard: Mainland.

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

If `pinyin-pro` ever returns a different number of items than code points, the lookup falls back to one call per
character, so a position can never shift.

## Accuracy

`tests/fixtures/polyphones.json` holds 41 sentences, 50 polyphone answers (Mainland standard, approved by the owner).
Do not change an answer to fit the library. The unit test prints the score and fails under 84%.

| Lookup | Correct / 50 |
|---|---|
| `pinyin-pro` on traditional text | 26 |
| `opencc-js` tw to cn, then `pinyin-pro` | 42 (84%) |
| the same plus the rows in `overrides.ts` | 50 |

The fixture is a floor, not proof of 100% on real pages: the override rows were written to fit it.

## Size

The reading core bundled into the content script takes it from about 96 KB to about 494 KB (235 KB gzipped). Lazy loading is left for the polish phase.
