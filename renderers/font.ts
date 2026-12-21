import { browser } from 'wxt/browser';
import { MARKER_ATTR, type Renderer } from '../core/renderer';
import { buildChunkIndex, chunksForText } from '../core/unicode-range';

// Method A: force the page's text into Bpmf Huninn, a font that draws the zhuyin inside each Han character.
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

type LoadMode = 'url' | 'buffer';

export function createFont(chunks: readonly FontChunk[]): Renderer {
  const index = buildChunkIndex(chunks.map((c) => c.range));
  let style: HTMLStyleElement | null = null;
  let kept: Element[] = [];
  let faces: (FontFace | null)[] = []; // one slot per chunk; replaced when a chunk is loaded from bytes
  const chunkUrl = (c: FontChunk) => browser.runtime.getURL(`/${FONT_DIR}/${c.file}` as never);

  function addFace(slot: number, source: string | ArrayBuffer): FontFace {
    const chunk = chunks[slot]!;
    const face = new FontFace(FAMILY, typeof source === 'string' ? `url(${source}) format('woff2')` : source, {
      unicodeRange: chunk.range,
      display: 'swap',
    });
    document.fonts.add(face);
    faces[slot] = face;
    return face;
  }

  // The loaded chunk is either fetched by the browser from the extension URL, or, if the page's CSP
  // refuses that, read here in the content script and handed over as bytes (CSP does not apply to bytes).
  async function loadChunk(slot: number): Promise<LoadMode> {
    const chunk = chunks[slot]!;
    try {
      await faces[slot]!.load();
      return 'url';
    } catch {
      document.fonts.delete(faces[slot]!);
      const response = await fetch(chunkUrl(chunk));
      if (!response.ok) throw new Error(`${chunk.file}: HTTP ${response.status}`);
      await addFace(slot, await response.arrayBuffer()).load();
      return 'buffer';
    }
  }

  async function loadNeeded(): Promise<void> {
    const needed = chunksForText(document.body?.textContent ?? '', index);
    const modes = await Promise.all([...needed].map((slot) => loadChunk(slot)));
    const count = (m: LoadMode) => modes.filter((x) => x === m).length;
    console.info(`${LOG} ${modes.length} chunk(s) needed; ${count('url')} by url, ${count('buffer')} by bytes`);
  }

  return {
    id: 'font',
    async enable() {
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
      for (const face of faces) if (face) document.fonts.delete(face);
      faces = [];
      for (const el of kept) el.removeAttribute(MARKER_ATTR);
      kept = [];
      style?.remove();
      style = null;
    },
  };
}

export const font = createFont(typeof __BPMF_CHUNKS__ === 'undefined' ? [] : __BPMF_CHUNKS__);
