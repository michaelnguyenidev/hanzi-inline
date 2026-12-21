// Pinyin -> zhuyin by table. Input is one syllable with tone marks, as pinyin-pro prints it
// (`zhǎng`, `lüè`); tone 1 has a macron, the neutral tone has no mark at all.

const INITIALS: Record<string, string> = {
  b: 'ㄅ', p: 'ㄆ', m: 'ㄇ', f: 'ㄈ', d: 'ㄉ', t: 'ㄊ', n: 'ㄋ', l: 'ㄌ',
  g: 'ㄍ', k: 'ㄎ', h: 'ㄏ', j: 'ㄐ', q: 'ㄑ', x: 'ㄒ',
  zh: 'ㄓ', ch: 'ㄔ', sh: 'ㄕ', r: 'ㄖ', z: 'ㄗ', c: 'ㄘ', s: 'ㄙ',
};

// ü is written `v`, ê stays `ê`.
const FINALS: Record<string, string> = {
  a: 'ㄚ', o: 'ㄛ', e: 'ㄜ', ê: 'ㄝ', ai: 'ㄞ', ei: 'ㄟ', ao: 'ㄠ', ou: 'ㄡ',
  an: 'ㄢ', en: 'ㄣ', ang: 'ㄤ', eng: 'ㄥ', er: 'ㄦ',
  i: 'ㄧ', ia: 'ㄧㄚ', io: 'ㄧㄛ', ie: 'ㄧㄝ', iao: 'ㄧㄠ', iou: 'ㄧㄡ', iu: 'ㄧㄡ',
  ian: 'ㄧㄢ', in: 'ㄧㄣ', iang: 'ㄧㄤ', ing: 'ㄧㄥ',
  u: 'ㄨ', ua: 'ㄨㄚ', uo: 'ㄨㄛ', uai: 'ㄨㄞ', uei: 'ㄨㄟ', ui: 'ㄨㄟ',
  uan: 'ㄨㄢ', uen: 'ㄨㄣ', un: 'ㄨㄣ', uang: 'ㄨㄤ', ueng: 'ㄨㄥ', ong: 'ㄨㄥ',
  v: 'ㄩ', ve: 'ㄩㄝ', van: 'ㄩㄢ', vn: 'ㄩㄣ', iong: 'ㄩㄥ',
};

// Syllables with no vowel.
const WHOLE: Record<string, string> = { m: 'ㄇ', n: 'ㄋ', ng: 'ㄫ', hm: 'ㄏㄇ', hng: 'ㄏㄫ' };

// After these initials a bare `i` is not written: zhi chi shi ri zi ci si.
const APICAL = new Set(['zh', 'ch', 'sh', 'r', 'z', 'c', 's']);

const TONE_MARKS: Record<string, number> = { '\u0304': 1, '\u0301': 2, '\u030c': 3, '\u0300': 4 };
const TONE_SYMBOL = ['˙', '', 'ˊ', 'ˇ', 'ˋ'];

/** Neutral tone: a dot BEFORE the syllable; tone 1 has no mark; the others follow it. */
function withTone(syllable: string, tone: number): string {
  return tone === 0 ? TONE_SYMBOL[0] + syllable : syllable + TONE_SYMBOL[tone];
}

/** Split tone marks off: `lüè` -> { base: 'lve', tone: 4 }. */
function normalise(syllable: string): { base: string; tone: number } {
  let tone = 0;
  let base = '';
  for (const ch of syllable.toLowerCase().normalize('NFD')) {
    const t = TONE_MARKS[ch];
    if (t !== undefined) tone = t;
    else if (ch === '\u0308' && base.endsWith('u')) base = base.slice(0, -1) + 'v'; // u + diaeresis = ü
    else if (ch === '\u0302' && base.endsWith('e')) base = base.slice(0, -1) + 'ê'; // e + circumflex = ê
    else base += ch;
  }
  return { base, tone };
}

/** One pinyin syllable (with tone marks) -> zhuyin; `null` if it is not a syllable we know. */
export function pinyinToZhuyin(syllable: string): string | null {
  const { base, tone } = normalise(syllable);
  if (!/^[a-zê]+$/.test(base)) return null;

  const whole = WHOLE[base];
  if (whole !== undefined) return withTone(whole, tone);

  let initial = '';
  let final = base;
  if (base.startsWith('y')) {
    // yi yin ying keep their i; yu yue yuan yun are ü; the rest gain an i (ya -> ia, you -> iou)
    const rest = base.slice(1);
    final = rest.startsWith('u') ? 'v' + rest.slice(1) : rest.startsWith('i') ? rest : 'i' + rest;
  } else if (base.startsWith('w')) {
    const rest = base.slice(1);
    final = rest === 'u' ? 'u' : 'u' + rest; // wu -> u, wa -> ua, wei -> uei
  } else {
    const two = base.slice(0, 2);
    initial = INITIALS[two] ? two : INITIALS[base[0]!] ? base[0]! : '';
    final = base.slice(initial.length);
    if (initial !== '' && 'jqx'.includes(initial) && final.startsWith('u')) final = 'v' + final.slice(1); // ju -> jü
  }

  let body: string;
  if (final === 'i' && APICAL.has(initial)) body = '';
  else {
    const f = FINALS[final];
    if (f === undefined) return null;
    body = f;
  }
  const head = initial ? INITIALS[initial]! : '';
  if (head === '' && body === '') return null;
  return withTone(head + body, tone);
}
