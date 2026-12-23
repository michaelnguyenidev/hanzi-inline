import { Anchor } from '../core/anchor';
import { rememberFontSet, type FontSet } from '../core/font-set';
import { MARKER_ATTR, type Hold, type Renderer } from '../core/renderer';
import { onScreen, paragraphAt, sameParagraph, watchScope, type Paragraph } from '../core/scope';
import { collectTextNodes, isEligibleText } from '../core/text-nodes';
import type { HoldScope } from '../utils/settings';

// Method Đổi font: force the page's text into a font that draws the zhuyin or the pinyin inside each Han character
// (`settings.fontMethod.family`, one of the fonts with `use: 'font'` in fonts/registry.ts).
// While Alt is held (`hold`), only the elements holding text in scope are forced, each by a marker attribute.
// The page's text is never touched; only a <style> and FontFace objects are added (all removed by disable()).

// Elements (and their descendants) that keep the page's own font.
const KEEP_ROOTS = 'input, textarea, [contenteditable], pre, code';
const FORCED = `*:not(${KEEP_ROOTS}, [contenteditable] *, pre *, code *)`;
const LOG = '[phien-am] font:';

// While Alt is held: an element whose own text is in scope. Its kept descendants get their font back like in enable().
const TEXT_MARK = 'font-text';
const holdCss = (family: string) => `[${MARKER_ATTR}="${TEXT_MARK}"] { font-family: "${family}" !important; }`;
const HOLD_SKIP = `script, style, noscript, template, title, ${KEEP_ROOTS}`;

const pageText = () => document.body?.textContent ?? '';

function createFont(): Renderer {
  const fontSetOf = rememberFontSet();
  let fontSet: FontSet | null = null; // the one in use, between enable() and disable()
  let style: HTMLStyleElement | null = null;
  let kept: Element[] = [];
  let held: { hold: Hold; scope: HoldScope; anchor: Anchor } | null = null;
  let paragraph: Paragraph | null = null; // the one shown, in paragraph scope
  let marked: Element[] = []; // elements carrying TEXT_MARK

  function keepFont(el: Element, family: string) {
    if (/[{}<>\\]/.test(family)) return;
    const id = `font-keep-${kept.length}`;
    el.setAttribute(MARKER_ATTR, id);
    style!.append(`\n[${MARKER_ATTR}="${id}"] { font-family: ${family} !important; }`);
    kept.push(el);
  }

  function unmark() {
    for (const el of [...marked, ...kept]) el.removeAttribute(MARKER_ATTR);
    marked = [];
    kept = [];
    if (style) style.textContent = holdCss(fontSet!.family);
  }

  // One look at the scope while Alt is held: force the font on the text that is in scope and not yet forced.
  async function showScope(): Promise<void> {
    const now = held;
    if (!now) return;
    const next = now.scope === 'paragraph' ? paragraphAt(now.hold.pointer()) : null;
    if (now.scope === 'paragraph' && !next) return; // between paragraphs: the last one stays
    const nodes = next
      ? onScreen(next.nodes.filter((n) => isEligibleText(n, HOLD_SKIP)))
      : onScreen(collectTextNodes(document.body, HOLD_SKIP));
    // Load first, change the page after: the font appears once, with its real size.
    await fontSet!.load(nodes.map((n) => n.data).join(''));
    if (held !== now || now.hold.signal.aborted) return;
    if (next && !sameParagraph(paragraphAt(now.hold.pointer()), next)) return; // the pointer moved on; that look has its own call

    now.anchor.take();
    if (next && !sameParagraph(paragraph, next)) {
      unmark();
      paragraph = next;
    }
    fontSet!.attach({ rest: false });
    const targets = new Set(nodes.map((n) => n.parentElement!).filter((el) => !el.hasAttribute(MARKER_ATTR)));
    const keep = [...targets]
      .flatMap((el) => [...el.querySelectorAll(KEEP_ROOTS)])
      .filter((el, i, all) => all.indexOf(el) === i && !el.hasAttribute(MARKER_ATTR) && el.parentElement?.closest(KEEP_ROOTS) == null)
      .map((el) => ({ el, family: getComputedStyle(el).fontFamily }));
    for (const { el, family } of keep) keepFont(el, family);
    for (const el of targets) {
      el.setAttribute(MARKER_ATTR, TEXT_MARK);
      marked.push(el);
    }
    now.anchor.keep();
    // This font can be less tall than the page's: look once more for what came into view.
    if (targets.size > 0) await showScope();
  }

  return {
    id: 'font',
    // What the whole page needs, so that scrolling with Alt held shows the font at once too.
    async prepare(settings) {
      await fontSetOf(settings.fontMethod.family).load(pageText());
    },
    async enable(settings, hold) {
      const chosen = (fontSet = fontSetOf(settings.fontMethod.family));
      if (hold) {
        held = { hold, scope: settings.holdScope, anchor: new Anchor(settings.holdScope, hold) };
        style = document.createElement('style');
        style.setAttribute(MARKER_ATTR, 'font');
        unmark(); // writes the base rules
        document.documentElement.append(style);
        const look = () => void showScope().catch((error) => console.error(`${LOG} lỗi khi xử lý trang:`, error));
        watchScope(settings.holdScope, hold, look);
        look(); // not awaited: releasing Alt must not wait for a font to load
        return;
      }

      // Load first, change the page after: a font can be one file of many megabytes, and a failed load leaves nothing behind.
      const modes = await chosen.load(pageText());
      const count = (mode: string) => modes.filter((m) => m === mode).length;
      console.info(`${LOG} ${chosen.id}, ${modes.length} file(s) needed; ${count('url')} by url, ${count('buffer')} by bytes`);

      // Read the original fonts of the keep-roots BEFORE the forced rule exists: a contenteditable area
      // would otherwise inherit the forced font from <body>, and a rule on the roots restores it.
      const roots = [...document.querySelectorAll(KEEP_ROOTS)].filter((el) => el.parentElement?.closest(KEEP_ROOTS) == null);
      const restore = roots.map((el, i) => ({ el, i, family: getComputedStyle(el).fontFamily }));

      style = document.createElement('style');
      style.setAttribute(MARKER_ATTR, 'font');
      style.textContent =
        `${FORCED} { font-family: "${chosen.family}" !important; }\n` +
        restore
          .filter((r) => !/[{}<>\\]/.test(r.family))
          .map((r) => `[${MARKER_ATTR}="font-keep-${r.i}"] { font-family: ${r.family} !important; }`)
          .join('\n');
      document.documentElement.append(style);
      for (const r of restore) {
        r.el.setAttribute(MARKER_ATTR, `font-keep-${r.i}`);
        kept.push(r.el);
      }
      chosen.attach({ rest: true });
    },
    disable() {
      held?.anchor.take();
      fontSet?.detach();
      for (const el of kept) el.removeAttribute(MARKER_ATTR);
      kept = [];
      for (const el of marked) el.removeAttribute(MARKER_ATTR);
      marked = [];
      held?.anchor.keep();
      held = null;
      paragraph = null;
      style?.remove();
      style = null;
      fontSet = null;
    },
  };
}

export const font = createFont();
