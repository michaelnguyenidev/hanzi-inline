import { loadFace, type FontFile } from '../core/extension-font';
import { MARKER_ATTR } from '../core/renderer';
import { createRubyRenderer, PAGE_FONT_VAR, RUBY_ID, type Annotate, type Annotation, type Look } from '../core/ruby-renderer';
import { zhuyinParts } from '../core/zhuyin-parts';
import { rubyShowsSomething, type RubyReading, type RubySettings } from '../utils/settings';

// Method Ruby: for each Han character a reading (zhuyin to the right of it as in Taiwan's books, or zhuyin or pinyin above
// it), its Hán Việt below it, or both; the characters in the page's own font or in the Ministry of Education's clerical
// script (隸書). The walking of the page is in core/ruby-renderer.ts; this file is what is drawn for a character:
//   reading or Hán Việt alone     <ruby>字<rt></ruby>
//   reading above + Hán Việt      <ruby><ruby hv>字<rt hv></ruby><rt></ruby>
//   zhuyin at the side + Hán Việt <ruby><span box><ruby hv>字<rt hv></ruby></span><rt></ruby>
// Every <rt> is empty and carries what CSS draws: `data-rt` (and `data-tone`) for the reading, `data-hv` for the Hán Việt.

const HV_ID = 'ruby-hv';
const BOX_ID = 'ruby-box';
const FONT_ID = 'ruby-font';
const marked = (tag: string, id: string) => `${tag}[${MARKER_ATTR}="${id}"]`;
const RUBY = marked('ruby', RUBY_ID);
const HV = marked('ruby', HV_ID);
const BOX = marked('span', BOX_ID);
const FONT = marked('span', FONT_ID);

// The annotations are drawn, not text: they stay out of copies, of the selection highlight and of clicks.
const BASE_CSS = `
${RUBY} > rt::before { content: attr(data-rt); }
${RUBY} rt { user-select: none; pointer-events: none; }`;

// Chromium has no `ruby-position: inter-character`, so <rt> becomes a small box after the character: the symbols in a
// column (::before, one per line), the tone mark to their right (::after). <ruby> itself must stay `inline`: as an
// inline-flex box it lets a 。 or ， after it start a line. A ： or ； would still start one, because Chromium may break
// between any box and those two; the unseen ideograph at the end of <ruby> makes the line break as after plain text.
const SIDE_CSS = `
${RUBY} { display: inline; white-space: nowrap; }
${RUBY}::after { content: "\\4E00" / ""; font-size: 0; line-height: 0; }
${RUBY} > rt[data-rt] { display: inline-flex; align-items: center; vertical-align: middle; min-width: 1.75em; margin-left: .1em;
  font-size: .3em; font-weight: 700; line-height: 1.02; letter-spacing: 0; text-indent: 0; }
${RUBY} > rt[data-rt]::before { white-space: pre; text-align: center; }
${RUBY} > rt[data-rt]::after { content: attr(data-tone); font-size: 1.5em; line-height: .6; }`;

// Hán Việt is small, with room on both sides: the syllables of two neighbours (床窗, 長說) must not touch.
const HAN_VIET_CSS = `
${RUBY} { ruby-position: over; }
${HV}, ${RUBY} rt[data-hv] { ruby-position: under; }
${RUBY} rt[data-hv] { font-size: .34em; padding-inline: .25em; letter-spacing: 0; text-indent: 0; }
${RUBY} rt[data-hv]::before { content: attr(data-hv); }`;
// With no reading, the outermost <ruby> is the one that holds the Hán Việt.
const HAN_VIET_ALONE_CSS = `
${RUBY} { ruby-position: under; }`;
// With zhuyin at the side, a <ruby> right inside the other takes away the line breaks between characters; in a box of its own
// it does not. The box must not repeat the paragraph's indent.
const BOX_CSS = `
${BOX} { display: inline-block; text-indent: 0; }`;

// The unmodified file of the Ministry (CC BY-ND: no subset, no woff2). It has about 4,800 characters; the others, and the
// annotations, use the page's font.
export const LISHU: FontFile = { family: 'Phien Am Lishu', path: '/fonts/tw-moe-li/TW-MOE-Li.ttf', format: 'truetype' };
const LISHU_CSS = `
${RUBY}, ${HV}, ${BOX}, ${FONT} { font-family: "${LISHU.family}", var(${PAGE_FONT_VAR}) !important; }
${RUBY} rt { font-family: var(${PAGE_FONT_VAR}) !important; }`;

// The loaded face is kept, off the page, between uses: in "hold Alt" mode a press must not read 5 MB again.
let lishuFace: Promise<FontFace> | null = null;
function loadLishu(): Promise<FontFace> {
  lishuFace ??= loadFace(LISHU).then(
    ({ face }) => face,
    (error: unknown) => {
      lishuFace = null; // retried next time
      throw error;
    },
  );
  return lishuFace;
}

function element(tag: string, id: string, ...children: (string | Node)[]): HTMLElement {
  const el = document.createElement(tag);
  el.setAttribute(MARKER_ATTR, id);
  el.append(...children);
  return el;
}

function rt(attributes: Record<string, string>): HTMLElement {
  const el = document.createElement('rt');
  for (const [name, value] of Object.entries(attributes)) el.setAttribute(name, value);
  return el;
}

function readingRt(reading: string, side: boolean): HTMLElement {
  if (!side) return rt({ 'data-rt': reading });
  const { base, tone } = zhuyinParts(reading);
  return rt({ 'data-rt': base, 'data-tone': tone });
}

function drawer(side: boolean) {
  return (char: string, { reading, hanViet }: Annotation): HTMLElement => {
    if (hanViet === null) return element('ruby', RUBY_ID, char, readingRt(reading!, side));
    const hvRt = rt({ 'data-hv': hanViet });
    if (reading === null) return element('ruby', RUBY_ID, char, hvRt);
    const inner = element('ruby', HV_ID, char, hvRt);
    return element('ruby', RUBY_ID, side ? element('span', BOX_ID, inner) : inner, readingRt(reading, side));
  };
}

const HAN_RUN = /(\p{Script=Han}+)/u;

// Characters with no annotation still get the chosen font, so that a page does not mix two. Odd pieces are the Han runs.
const drawInFont = (text: string): Node[] =>
  text.split(HAN_RUN).flatMap((piece, i) => (piece === '' ? [] : [i % 2 === 1 ? element('span', FONT_ID, piece) : document.createTextNode(piece)]));

const READ: Record<RubyReading, (r: Parameters<Annotate>[0]) => string | null> = {
  'zhuyin-side': (r) => r.zhuyin,
  'zhuyin-top': (r) => r.zhuyin,
  pinyin: (r) => r.pinyin,
  none: () => null,
};

/** What the chosen options draw for a character: its reading, its first (default) Hán Việt reading, or both. */
export function annotateFor({ reading, hanViet }: Pick<RubySettings, 'reading' | 'hanViet'>): Annotate {
  return (r) => {
    const annotation: Annotation = { reading: READ[reading](r), hanViet: hanViet ? (r.hanViet[0] ?? null) : null };
    return annotation.reading === null && annotation.hanViet === null ? null : annotation;
  };
}

function lookFor(options: RubySettings): Look | null {
  if (!rubyShowsSomething(options)) return null;
  const { reading, hanViet } = options;
  const side = reading === 'zhuyin-side';
  const lishu = options.font === 'lishu';
  let face: FontFace | null = null;
  return {
    annotate: reading === 'none' && !hanViet ? null : annotateFor(options),
    draw: drawer(side),
    drawPlain: lishu ? drawInFont : undefined,
    css: [
      BASE_CSS,
      side ? SIDE_CSS : '',
      hanViet ? HAN_VIET_CSS : '',
      hanViet && reading === 'none' ? HAN_VIET_ALONE_CSS : '',
      hanViet && side ? BOX_CSS : '',
      lishu ? LISHU_CSS : '',
    ].join(''),
    pageFont: lishu,
    async load() {
      if (!lishu) return; // 5 MB: never read unless it is the chosen font
      face = await loadLishu();
    },
    attach() {
      if (face) document.fonts.add(face);
    },
    detach() {
      if (face) document.fonts.delete(face);
    },
  };
}

export const ruby = createRubyRenderer((settings) => lookFor(settings.ruby));
