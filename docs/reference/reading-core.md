# Reading core (`core/reading/`)

A pure function for Ruby and Tooltip: `lookup(text)` returns one entry per code point of `text`, in order:
`{ char, isHan, pinyin, zhuyin, hanViet }`. Non-Han characters (Latin, digits, punctuation) pass through with `pinyin` and
`zhuyin` set to `null` and `hanViet` empty. Joining the `char` fields gives the input back. It reads no DOM, no storage, and makes no
network request. Standard: Mainland for the pinyin and the Hán Việt, Taiwan for the zhuyin of traditional text ([ADR 14](../adr/14-taiwan-zhuyin.md)).
So one entry can hold `lā` and `ㄌㄜˋ` (垃): a regional difference, not a mistake.

## Steps

1. **`simplify.ts`**: traditional to simplified, code point by code point (`opencc-js/t2cn`, locale `tw`; the `full` build
   is not used, it is much bigger). The text is converted as a whole so OpenCC can use context. If the length changes,
   it is converted character by character instead; a character that still cannot keep the length stays as it is.
   The simplified text is only used to look the reading up; `char` is always the original.
2. **`pinyin-pro`** reads the simplified text (`toneType: 'symbol'`, tone marks; neutral tone has no mark). It matches
   words by itself, no segmenter needed. Before the lookup, `index.ts` loads the override layers with `customPinyin`.
3. **`MAINLAND_OVERRIDES`** in `overrides.ts`: simplified phrase to pinyin, one syllable per character.
   Each row needs a sentence in `tests/fixtures/polyphones.json` that contains it (a unit test checks that).
   After the lookup, `fixHairPinyin` in the same file turns `fā` into `fà` for hair (#18, #19, #20, #21). It is a rule, not a row,
   because simplified writes hair 髮 and "send" 發 both as 发, and a row 理发 also took 管理发展 and 清洗发动机:
   - 髮 as written is always hair;
   - a written 发 is hair in a word of `HAIR_WORDS` (染发, 护发, 发质 …) when no `Intl.Segmenter` word reaches into it
     from the left (污染发生) and none runs past it on the right, unless that word starts where the hair word does
     (金发女郎). `LOOKS_LIKE_HAIR` lists what the segmenter cuts too finely to tell (本金发还, 群发量, 收发量), and 发色团
     and 发色剂, where 发色 is "produce a colour". 订单发量 and 快递发量 are whole rows because 单发量 and 递发量 start
     inside 订单 and 快递. 发带货 ("sell goods by live stream") applies only where 货 ends a word (发带货源 is hair);
   - a written 发 is hair after 理, 洗, 染, 剪 or 烫, also split (理个发, 染了发), when a word starts at the verb and 发 is in
     that word or alone. Not 按理发 or 照理发 ("by rights") unless a barber's word follows (按理发店). After the other four
     verbs, not before what a thing turns into, 白 黄 旧 硬 皱 亮 黑 (洗发白, "washed until it fades"); after 染, 剪, 烫,
     not before 给 到 往 货 (剪了发给我 and 染了发货 are "send"); and 洗 or 剪 + 完 or 好 + 发 stays `fā` (often
     "wash, then send").

   The same function turns `pinyin-pro`'s `fà` back into `fā`: it reads any 发 after 剪 as hair (剪发). `CUT_AND_SEND`
   lists the phrases where a word starts at that 发 (剪发票, 裁剪发布, 修剪发布). 剪发布 alone stays `fà` (a haircut cape).

   Not covered: other words after 剪 or 烫 that `pinyin-pro` reads `fà` (裁剪发货 and 裁剪发给 read `fà`). 盘发 (updo) and
   发圈 (hair tie) stay `fā`, because they also mean other things (大盘发力; 发圈 is also "post to Moments"). The
   boundaries are ICU's and the rule reads no meaning, so a rare sentence can still go wrong
   (理了发消息, 剪了发邮件 and 发带图的消息 read `fà`).
4. **`zhuyin.ts`**: pinyin syllable to zhuyin by table. First tone has no mark, neutral tone is `˙` before the syllable.
   This is the Mainland zhuyin; step 6 lays the Taiwan one over it.
5. **`hanviet.ts`**: `hanViet: string[]` (the default reading first), looked up by the **original character plus its pinyin**,
   so 長 zhǎng is `trưởng` and 長 cháng is `trường`. The pinyin is turned into the data's key first (`zhǎng` to `zhang3`, `lǜ` to `lu:4`,
   neutral tone to `5`). 不 is in the data as `bu4` only, so its changed tones (`bú` in 不是, neutral `bu` in 好不好) are looked up as
   `bu4`; likewise the neutral `fa` of 頭髮 and 头发 is looked up as `fa4`. The pinyin shown stays. A character the data reads
   one way whatever the pinyin (key `*`) answers for any pinyin. No match: empty list.
   The data is `hanviet-data.ts`, **generated** by `node scripts/build-hanviet.mjs <hanviet.csv> <source commit sha>` from
   [ph0ngp/hanviet-pinyin-wordlist](https://github.com/ph0ngp/hanviet-pinyin-wordlist) (MIT, notice in `THIRD_PARTY_NOTICES.md`) and committed;
   do not edit it by hand. The source has traditional characters only, so the script adds each simplified form as an alias key
   (`opencc-js/t2cn`, merged when several traditional characters share one: 干 from 幹 乾 干). There is no Hán Việt override table yet.
6. **`zhuyin-tw.ts`**: the Taiwan layer, below. It changes `zhuyin` only.

If `pinyin-pro` ever returns a different number of items than code points, the lookup falls back to one call per
character, so a position can never shift.

## Taiwan zhuyin

`zhuyin-tw-rule.ts` holds the rule, `zhuyin-tw-data.ts` the data, `zhuyin-tw.ts` joins them. For each character:

1. If the text (what one `lookup` call gets: a text node for Ruby, a window around the pointer for Tooltip) has any character that only
   simplified writing uses (国, 这), all of it keeps the core's zhuyin. A text with none counts as traditional, so 星期 alone is read the Taiwan way on a simplified page too.
2. 一 and 不 keep the core's reading: the source mixes their tone changes into its phrases.
3. If any phrase of 2 to 8 characters over the character allows the core's reading, that reading stays, because the core knows the
   context. Taking the longest phrase alone fails: in 他很好學, 很好 would hide 好學 (ㄏㄠˋ).
4. Otherwise the longest phrase decides (its first reading), then the character table, then the core.

`TAIWAN_ZHUYIN_OVERRIDES` in `overrides.ts` (traditional phrase to zhuyin) replaces the dictionary's readings of a phrase. Each row
needs a sentence in `tests/fixtures/zhuyin-taiwan.json`.

The data is **generated** by `node scripts/build-zhuyin-tw.mjs <McBopomofo Source/Data dir> <source commit sha>` from
[openvanilla/McBopomofo](https://github.com/openvanilla/McBopomofo) (MIT) and committed; do not edit it by hand. It keeps
2,434 characters whose Mainland reading Taiwan does not use, 11,891 phrases of the dictionary's 148,399 rows, and 3,199
simplified-only characters. A phrase is kept when the layer would get it wrong without it, when it lies inside such a phrase, or when
it is a two-character word that 20 or more kept phrases can cut into (教的 would take 宗教的 apart). The script runs the same rule file as the extension,
so a change to the rule, to `MAINLAND_OVERRIDES`, to `fixHairPinyin` or to `pinyin-pro` means running it again.

Measured on 137,168 Han characters of Chinese Wikipedia (Taiwan variant): the layer changes 2,743 of them (2%), and 55 answers differ from the same
rule run on the whole dictionary. The dictionary belongs to an input method, not to Taiwan's Ministry of Education, so a few of its readings
are debatable (從而 ㄗㄨㄥˋ).

## Accuracy

`tests/fixtures/polyphones.json` holds 42 sentences, 56 polyphone answers (Mainland standard, approved by the owner).
Do not change an answer to fit the library. The unit test prints the score and fails under 84%.

| Lookup | Correct / 50 |
|---|---|
| `pinyin-pro` on traditional text | 26 |
| `opencc-js` tw to cn, then `pinyin-pro` | 42 (84%) |
| the same plus the rows in `overrides.ts` | 50 |

The table above was measured on the first 41 sentences (50 answers). Sentence 42 (`銀行的行長說：…`, added by #7 for 看著/銀行 on a real page) made `pinyin-pro` answer 行 as `xíng` in 銀行 followed by 行長 in a longer sentence; with the `银行` row all 56 answers are right (55/56 without it).

The fixture is a floor, not proof of 100% on real pages: the override rows were written to fit it.

Hán Việt: `tests/unit/hanviet.test.ts` checks 26 hand-checked character + pinyin pairs and the share of Han characters in the
fixture sentences that get a reading, as written and after `toSimplified` (both 100% of 294, the test fails under 95%).
Neutral-tone characters are why the pinyin key maps no tone to 5; the spike found them as the only gaps.

## Size

The core is not in the content script. It is built as its own file, `reading.js` (1,002,776 bytes, 400,458 with `gzip -9`; before the
Taiwan zhuyin data of #14 it was 581,470 and 269,851), and Ruby and Tooltip import it through `core/reading-loader.ts` when they are
turned on; Tắt, Đổi font, and Ruby with no reading and no Hán Việt never load it. Why and how: [ADR 11](../adr/11-lazy-reading-core.md).

| content script | bytes | gzipped |
|---|---|---|
| with the core bundled (before #11, at `53bd786`) | 686,435 | 313,640 |
| without it (#11) | 105,715 | 42,644 |

`pnpm check:manifest` fails if the content script grows past 150,000 bytes, so a value import of `core/reading` from code
the content script reaches (which bundles the core back in) does not go unnoticed. Code there imports types only.
It also fails if `reading.js` gzipped passes 419,851 bytes (150,000 over its size before #14).
