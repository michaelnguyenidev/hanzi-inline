import { loadFace, type FontFile } from '../core/extension-font';
import { MARKER_ATTR } from '../core/renderer';
import { createRubyRenderer, PAGE_FONT_VAR, type Look } from '../core/ruby-renderer';
import { zhuyinParts } from '../core/zhuyin-parts';
import type { Settings } from '../utils/settings';

// Method B2: zhuyin for each Han character (the same walker as B1), to the right of it as in Taiwan's books or above it,
// and the annotated characters in the page's own font or in the Ministry of Education's clerical script (隸書).

const ID = 'ruby-zhuyin';
const RUBY = `ruby[${MARKER_ATTR}="${ID}"]`;

// Chromium has no `ruby-position: inter-character`, so <rt> becomes a small box after the character: the symbols in a
// column (::before, one per line), the tone mark to their right (::after). <ruby> itself must stay `inline`: as an
// inline-flex box it lets a 。 or ， after it start a line. A ： or ； would still start one, because Chromium may break
// between any box and those two; the unseen ideograph at the end of <ruby> makes the line break as after plain text.
const SIDE_CSS = `
${RUBY} { display: inline; white-space: nowrap; }
${RUBY}::after { content: "\\4E00" / ""; font-size: 0; line-height: 0; }
${RUBY} > rt { display: inline-flex; align-items: center; vertical-align: middle; min-width: 1.75em; margin-left: .1em;
  font-size: .3em; font-weight: 700; line-height: 1.02; letter-spacing: 0; text-indent: 0; }
${RUBY} > rt::before { white-space: pre; text-align: center; }
${RUBY} > rt::after { content: attr(data-tone); font-size: 1.5em; line-height: .6; }`;

// The unmodified file of the Ministry (CC BY-ND: no subset, no woff2). It has about 4,800 characters; the others, and the
// zhuyin, use the page's font.
export const LISHU: FontFile = { family: 'Phien Am Lishu', path: '/fonts/tw-moe-li/TW-MOE-Li.ttf', format: 'truetype' };
const LISHU_CSS = `
${RUBY} { font-family: "${LISHU.family}", var(${PAGE_FONT_VAR}) !important; }
${RUBY} > rt { font-family: var(${PAGE_FONT_VAR}) !important; }`;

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

function lookFor({ zhuyinPosition, zhuyinFont }: Settings): Look {
  const side = zhuyinPosition === 'side';
  const lishu = zhuyinFont === 'lishu';
  let face: FontFace | null = null;
  return {
    css: (side ? SIDE_CSS : '') + (lishu ? LISHU_CSS : ''),
    rtAttributes: side
      ? (zhuyin) => {
          const { base, tone } = zhuyinParts(zhuyin);
          return { 'data-rt': base, 'data-tone': tone };
        }
      : undefined,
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

export const rubyZhuyin = createRubyRenderer(ID, (r) => r.zhuyin, undefined, lookFor);
