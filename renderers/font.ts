import { browser } from 'wxt/browser';
import { Anchor } from '../core/anchor';
import { MARKER_ATTR, type Hold, type Renderer } from '../core/renderer';
import { onScreen, paragraphAt, sameParagraph, watchScope, type Paragraph } from '../core/scope';
import { collectTextNodes, isEligibleText } from '../core/text-nodes';
import { buildChunkIndex, chunksForText } from '../core/unicode-range';
import type { HoldScope } from '../utils/settings';

// Method A: force the page's text into Bpmf Huninn, a font that draws the zhuyin inside each Han character.
// While Alt is held (`hold`), only the elements holding text in scope are forced, each by a marker attribute.
// The page's text is never touched; only a <style> and FontFace objects are added (all removed by disable()).

export interface FontChunk {
  file: string; // woff2 file name under FONT_DIR
  range: string; // CSS unicode-range of the chunk
}

// Filled in at build time by wxt.config.ts (see there); empty in unit tests.
declare const __BPMF_CHUNKS__: readonly FontChunk[];

export const FAMILY = 'Bpmf Huninn';
const FONT_DIR = 'fonts/bpmf-huninn';
// Elements (and their descendants) that keep the page's own font.
const KEEP_ROOTS = 'input, textarea, [contenteditable], pre, code';
const FORCED = `*:not(${KEEP_ROOTS}, [contenteditable] *, pre *, code *)`;
const LOG = '[phien-am] font:';

// While Alt is held: an element whose own text is in scope. Its kept descendants get their font back like in enable().
const TEXT_MARK = 'font-text';
const HOLD_CSS = `[${MARKER_ATTR}="${TEXT_MARK}"] { font-family: "${FAMILY}" !important; }`;
const HOLD_SKIP = `script, style, noscript, template, title, ${KEEP_ROOTS}`;

type LoadMode = 'url' | 'buffer';

export function createFont(chunks: readonly FontChunk[]): Renderer {
  const index = buildChunkIndex(chunks.map((c) => c.range));
  let style: HTMLStyleElement | null = null;
  let kept: Element[] = [];
  let faces: (FontFace | null)[] = []; // one slot per chunk; replaced when a chunk is loaded from bytes
  let held: { hold: Hold; scope: HoldScope; anchor: Anchor } | null = null;
  let paragraph: Paragraph | null = null; // the one shown, in paragraph scope
  let marked: Element[] = []; // elements carrying TEXT_MARK
  // Loaded faces kept between presses of Alt, not registered on the page while Alt is up.
  const ready = new Map<number, Promise<FontFace>>();
  const chunkUrl = (c: FontChunk) => browser.runtime.getURL(`/${FONT_DIR}/${c.file}` as never);

  function makeFace(slot: number, source: string | ArrayBuffer): FontFace {
    return new FontFace(FAMILY, typeof source === 'string' ? `url(${source}) format('woff2')` : source, {
      unicodeRange: chunks[slot]!.range,
      display: 'swap',
    });
  }

  async function readChunk(slot: number): Promise<ArrayBuffer> {
    const chunk = chunks[slot]!;
    const response = await fetch(chunkUrl(chunk));
    if (!response.ok) throw new Error(`${chunk.file}: HTTP ${response.status}`);
    return response.arrayBuffer();
  }

  function addFace(slot: number, source: string | ArrayBuffer): FontFace {
    const face = makeFace(slot, source);
    document.fonts.add(face);
    faces[slot] = face;
    return face;
  }

  // The loaded chunk is either fetched by the browser from the extension URL, or, if the page's CSP
  // refuses that, read here in the content script and handed over as bytes (CSP does not apply to bytes).
  async function loadChunk(slot: number): Promise<LoadMode> {
    try {
      await faces[slot]!.load();
      return 'url';
    } catch {
      document.fonts.delete(faces[slot]!);
      await addFace(slot, await readChunk(slot)).load();
      return 'buffer';
    }
  }

  async function loadNeeded(): Promise<void> {
    const needed = chunksForText(document.body?.textContent ?? '', index);
    const modes = await Promise.all([...needed].map((slot) => loadChunk(slot)));
    const count = (m: LoadMode) => modes.filter((x) => x === m).length;
    console.info(`${LOG} ${modes.length} chunk(s) needed; ${count('url')} by url, ${count('buffer')} by bytes`);
  }

  // The same two ways of loading, for a face that is not on the page yet. A failed load is retried next time.
  function readyFace(slot: number): Promise<FontFace> {
    let face = ready.get(slot);
    if (!face) {
      face = makeFace(slot, chunkUrl(chunks[slot]!))
        .load()
        .catch(async () => makeFace(slot, await readChunk(slot)).load());
      face.catch(() => ready.delete(slot));
      ready.set(slot, face);
    }
    return face;
  }

  const readyFaces = (text: string) => Promise.all([...chunksForText(text, index)].map(async (slot) => ({ slot, face: await readyFace(slot) })));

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
    if (style) style.textContent = HOLD_CSS;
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
    const loaded = await readyFaces(nodes.map((n) => n.data).join(''));
    if (held !== now || now.hold.signal.aborted) return;
    if (next && !sameParagraph(paragraphAt(now.hold.pointer()), next)) return; // the pointer moved on; that look has its own call

    now.anchor.take();
    if (next && !sameParagraph(paragraph, next)) {
      unmark();
      paragraph = next;
    }
    for (const { slot, face } of loaded) {
      if (faces[slot]) continue;
      document.fonts.add(face);
      faces[slot] = face;
    }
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
    // The chunks of the whole page, so that scrolling with Alt held shows the font at once too.
    async prepare() {
      await readyFaces(document.body?.textContent ?? '');
    },
    async enable(settings, hold) {
      if (hold) {
        held = { hold, scope: settings.holdScope, anchor: new Anchor(settings.holdScope, hold) };
        style = document.createElement('style');
        style.setAttribute(MARKER_ATTR, 'font');
        unmark(); // writes the base rules
        document.documentElement.append(style);
        faces = chunks.map(() => null);
        const look = () => void showScope().catch((error) => console.error(`${LOG} lỗi khi xử lý trang:`, error));
        watchScope(settings.holdScope, hold, look);
        look(); // not awaited: releasing Alt must not wait for a font to load
        return;
      }

      // Read the original fonts of the keep-roots BEFORE the forced rule exists: a contenteditable area
      // would otherwise inherit the forced font from <body>, and a rule on the roots restores it.
      const roots = [...document.querySelectorAll(KEEP_ROOTS)].filter((el) => el.parentElement?.closest(KEEP_ROOTS) == null);
      const restore = roots.map((el, i) => ({ el, i, family: getComputedStyle(el).fontFamily }));

      style = document.createElement('style');
      style.setAttribute(MARKER_ATTR, 'font');
      style.textContent =
        `${FORCED} { font-family: "${FAMILY}" !important; }\n` +
        restore
          .filter((r) => !/[{}<>\\]/.test(r.family))
          .map((r) => `[${MARKER_ATTR}="font-keep-${r.i}"] { font-family: ${r.family} !important; }`)
          .join('\n');
      document.documentElement.append(style);
      for (const r of restore) {
        r.el.setAttribute(MARKER_ATTR, `font-keep-${r.i}`);
        kept.push(r.el);
      }

      faces = chunks.map(() => null);
      chunks.forEach((c, slot) => addFace(slot, chunkUrl(c)));
      await loadNeeded();
    },
    disable() {
      held?.anchor.take();
      for (const face of faces) if (face) document.fonts.delete(face);
      faces = [];
      for (const el of kept) el.removeAttribute(MARKER_ATTR);
      kept = [];
      for (const el of marked) el.removeAttribute(MARKER_ATTR);
      marked = [];
      held?.anchor.keep();
      held = null;
      paragraph = null;
      style?.remove();
      style = null;
    },
  };
}

export const font = createFont(typeof __BPMF_CHUNKS__ === 'undefined' ? [] : __BPMF_CHUNKS__);
