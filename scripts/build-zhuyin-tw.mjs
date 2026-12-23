// Turns the McBopomofo dictionary (openvanilla/McBopomofo, MIT) into core/reading/zhuyin-tw-data.ts.
//
//   node scripts/build-zhuyin-tw.mjs <path to McBopomofo Source/Data> <source commit sha>
//
// Reads BPMFBase.txt (characters), heterophony1.list (default reading of a polyphone) and BPMFMappings.txt
// (phrases). The generated file is committed; nothing at build or run time reads the network. Only what the
// Taiwan layer (core/reading/zhuyin-tw.ts) needs is kept:
//   - characters whose Mainland reading (the reading core, one character alone) is not a Taiwan reading;
//   - phrases the layer would get wrong without them, plus every dictionary phrase contained in one of those
//     (without 覺得, the only answer for 我覺得 is ㄉㄜˊ), plus the two-character words those most often cut into;
//   - the characters that mark a text as simplified.
// Characters the core cannot read are left out: they show no pinyin, so they show no zhuyin either.
// 一 and 不 are left to the core everywhere: the source writes their tone changes into the phrases, not always.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Converter } from 'opencc-js/t2cn';
import { customPinyin, pinyin } from 'pinyin-pro';
import { fixHairPinyin, MAINLAND_OVERRIDES } from '../core/reading/overrides.ts';
import { toSimplified } from '../core/reading/simplify.ts';
import { pinyinToZhuyin } from '../core/reading/zhuyin.ts';
import { applyTaiwan, KEEP_CORE, MAX_PHRASE } from '../core/reading/zhuyin-tw-rule.ts';

const [dir, sha] = process.argv.slice(2);
if (!dir || !/^[0-9a-f]{40}$/.test(sha ?? '')) {
  console.error('usage: node scripts/build-zhuyin-tw.mjs <McBopomofo Source/Data dir> <40-char source commit sha>');
  process.exit(1);
}

const HAN = /^\p{Script=Han}$/u;
const convert = Converter({ from: 'tw', to: 'cn' });
customPinyin(MAINLAND_OVERRIDES);

const readRows = (name) =>
  readFileSync(join(dir, name), 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#')).map((l) => l.split(/\s+/));
/** The source writes the neutral tone last (ㄉㄜ˙), the reading core writes it first (˙ㄉㄜ). */
const dotFirst = (z) => (z.endsWith('˙') ? `˙${z.slice(0, -1)}` : z);

/** The zhuyin `lookup()` has before the Taiwan layer (core/reading/index.ts). */
function coreZhuyin(text) {
  const simplified = toSimplified(text);
  const py = pinyin(simplified.join(''), { type: 'all', toneType: 'symbol' }).map((r) => r.pinyin);
  return fixHairPinyin(Array.from(text), simplified, py).map(pinyinToZhuyin);
}

/** char -> Taiwan readings, in source order */
const base = new Map();
for (const [ch, z] of readRows('BPMFBase.txt')) {
  if (!HAN.test(ch)) continue;
  const have = base.get(ch) ?? [];
  if (!have.includes(dotFirst(z))) have.push(dotFirst(z));
  base.set(ch, have);
}
const defaults = new Map(readRows('heterophony1.list').map(([ch, z]) => [ch, dotFirst(z)]));

/** The core's zhuyin of one character alone, for the characters it can read. */
const alone = new Map();
const chars = new Map();
for (const [ch, readings] of base) {
  const core = coreZhuyin(ch)[0] ?? null;
  if (core === null) continue;
  alone.set(ch, core);
  if (!KEEP_CORE.has(ch) && !readings.includes(core)) chars.set(ch, defaults.get(ch) ?? readings[0]);
}

/** phrase -> readings, each an array with one syllable per character */
const dictionary = new Map();
for (const [phrase, ...syllables] of readRows('BPMFMappings.txt')) {
  const cs = Array.from(phrase);
  if (cs.length < 2 || cs.length > MAX_PHRASE || cs.length !== syllables.length || !cs.every((c) => alone.has(c))) continue;
  const have = dictionary.get(phrase) ?? [];
  have.push(syllables.map(dotFirst));
  dictionary.set(phrase, have);
}

// Shortest first, so a long phrase is kept only when the shorter ones do not already give its reading. Both starting
// points are checked: the core reading the phrase as a whole, and the core reading each character alone, because in a
// longer sentence it may see neither.
const kept = new Map();
const wrong = (cs, core, readings) =>
  applyTaiwan(cs, core, { chars, phrases: kept }).some((z, i) => !KEEP_CORE.has(cs[i]) && !readings.some((r) => r[i] === z));
for (const phrase of [...dictionary.keys()].sort((a, b) => a.length - b.length)) {
  const cs = Array.from(phrase);
  const readings = dictionary.get(phrase);
  if (!wrong(cs, coreZhuyin(phrase), readings) && !wrong(cs, cs.map((c) => alone.get(c)), readings)) continue;
  for (let from = 0; from < cs.length; from++) {
    for (let to = from + 2; to <= cs.length; to++) {
      const part = cs.slice(from, to).join('');
      if (dictionary.has(part)) kept.set(part, dictionary.get(part));
    }
  }
}

// Two-character words the core already reads right were dropped above, but a kept phrase across their edge can still take
// one character away from them (教的 is ㄐㄧㄠ, so 宗教的 would lose ㄐㄧㄠˋ). Keep the words that many kept phrases hit;
// keeping all of them would triple the data for little.
const MIN_CLASHES = 20;
const endings = new Map();
const beginnings = new Map();
for (const [phrase, readings] of kept) {
  const cs = Array.from(phrase);
  for (const [map, at] of [[beginnings, 0], [endings, cs.length - 1]]) {
    map.set(cs[at], [...(map.get(cs[at]) ?? []), new Set(readings.map((r) => r[at]))]);
  }
}
for (const [phrase, readings] of dictionary) {
  const cs = Array.from(phrase);
  if (cs.length !== 2 || kept.has(phrase)) continue;
  const core = coreZhuyin(phrase);
  let clashes = 0;
  for (const [map, at] of [[endings, 0], [beginnings, 1]]) {
    if (KEEP_CORE.has(cs[at]) || !readings.some((r) => r[at] === core[at])) continue;
    clashes += (map.get(cs[at]) ?? []).filter((allowed) => !allowed.has(core[at])).length;
  }
  if (clashes >= MIN_CLASHES) kept.set(phrase, readings);
}

// A simplified form that Big5 level 1 (the common Taiwan characters) does not have: 国 is one, 里 and 后 are not.
const big5 = new TextDecoder('big5');
const common = new Set();
for (let hi = 0xa4; hi <= 0xc6; hi++) {
  for (let lo = 0x40; lo <= 0xfe; lo++) {
    if ((lo > 0x7e && lo < 0xa1) || (hi === 0xc6 && lo > 0x7e)) continue;
    common.add(big5.decode(Uint8Array.of(hi, lo)));
  }
}
const simplifiedOnly = new Set();
for (const [from, to] of [[0x3400, 0x9fff], [0x20000, 0x323af]]) {
  for (let cp = from; cp <= to; cp++) {
    const ch = String.fromCodePoint(cp);
    const simplified = convert(ch);
    if (simplified !== ch && Array.from(simplified).length === 1 && !common.has(simplified)) simplifiedOnly.add(simplified);
  }
}

const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const charRows = [...chars].map(([ch, z]) => ch + z).sort(byCodePoint);
const phraseRows = [...kept.keys()].sort(byCodePoint).map((p) => `${p}\t${kept.get(p).map((r) => r.join(' ')).join('|')}`);
const simplifiedRow = [...simplifiedOnly].sort(byCodePoint).join('');

const out = `// GENERATED by scripts/build-zhuyin-tw.mjs - do not edit by hand.
// Source: https://github.com/openvanilla/McBopomofo (Source/Data), commit ${sha}
// Copyright (c) 2011-2026 Mengjuei Hsieh et al., MIT License. Notice: THIRD_PARTY_NOTICES.md.
// ${charRows.length} characters, ${phraseRows.length} phrases, ${simplifiedOnly.size} simplified-only characters.

/** One character and its Taiwan zhuyin per line. */
export const TW_CHARS = ${JSON.stringify(charRows.join('\n'))};

/** \`<phrase>\\t<reading>|<reading>\` per line, a reading being one syllable per character, space-separated. */
export const TW_PHRASES = ${JSON.stringify(phraseRows.join('\n'))};

/** Characters that only simplified text uses. */
export const SIMPLIFIED_ONLY = ${JSON.stringify(simplifiedRow)};
`;
writeFileSync(new URL('../core/reading/zhuyin-tw-data.ts', import.meta.url), out);
console.log(`${charRows.length} characters, ${phraseRows.length} phrases, ${simplifiedOnly.size} simplified-only, ${out.length} characters written`);
