import { browser } from 'wxt/browser';
import type { FontId } from '../fonts/registry';
import { loadFace, urlFace, type FontFile, type LoadMode } from './extension-font';
import { buildChunkIndex, chunksForText, CJK_RANGE, type ChunkIndex, type FontChunk } from './unicode-range';

// One font of the list (`fonts/registry.ts`) for the page, shared by methods Đổi font and Ruby. Its folder in the package
// has the font in one file or in about a hundred, and `chunks.json` saying which file has which characters. That list is
// about 85 KB a font, so it is read when the font is chosen and never bundled. Only files with characters of the page are read.
//
// `load()` never touches the page; `attach()` and `detach()` do, and are synchronous.

export class FontSet {
  /** The `font-family` to use. A name of our own, so it is never a font of the page or of the computer. */
  readonly family: string;
  private readonly dir: string;
  private index: Promise<ChunkIndex> | null = null;
  private files: FontFile[] = []; // set together with `index`
  private readonly loading = new Map<number, Promise<LoadMode>>(); // by place in `files`; a failed load is retried next time
  private readonly loaded = new Map<number, FontFace>();
  private readonly onPage = new Map<number, FontFace>();

  constructor(readonly id: FontId) {
    this.family = `Phien Am ${id}`;
    this.dir = `/fonts/${id}`;
  }

  /** Loads the files that `text` needs, and says how each of them was loaded. */
  async load(text: string): Promise<LoadMode[]> {
    const index = await this.readChunks();
    return Promise.all([...chunksForText(text, index)].map((slot) => this.loadFile(slot)));
  }

  /**
   * Puts the loaded files on the page. With `rest` the others too, by address: the browser then reads one by itself when
   * the page gets text that needs it.
   */
  attach({ rest }: { rest: boolean }): void {
    this.files.forEach((file, slot) => {
      if (this.onPage.has(slot)) return;
      const face = this.loaded.get(slot) ?? (rest ? urlFace(file) : null);
      if (!face) return;
      document.fonts.add(face);
      this.onPage.set(slot, face);
    });
  }

  /** Takes everything off the page. What was loaded is kept, so that the next `attach()` needs no wait. */
  detach(): void {
    for (const face of this.onPage.values()) document.fonts.delete(face);
    this.onPage.clear();
  }

  private readChunks(): Promise<ChunkIndex> {
    this.index ??= this.fetchChunks().catch((error: unknown) => {
      this.index = null; // retried next time
      throw error;
    });
    return this.index;
  }

  private async fetchChunks(): Promise<ChunkIndex> {
    const path = `${this.dir}/chunks.json`;
    const response = await fetch(browser.runtime.getURL(path as never));
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    const chunks = (await response.json()) as FontChunk[];
    this.files = chunks.map(({ file, range = CJK_RANGE }) => ({
      family: this.family,
      path: `${this.dir}/${file}`,
      format: file.endsWith('.ttf') ? 'truetype' : 'woff2',
      descriptors: { unicodeRange: range, display: 'swap' },
    }));
    return buildChunkIndex(chunks);
  }

  private loadFile(slot: number): Promise<LoadMode> {
    let mode = this.loading.get(slot);
    if (!mode) {
      mode = loadFace(this.files[slot]!).then(({ face, mode }) => {
        this.loaded.set(slot, face);
        return mode;
      });
      mode.catch(() => this.loading.delete(slot));
      this.loading.set(slot, mode);
    }
    return mode;
  }
}

/**
 * Gives a method the set of its chosen font. It remembers the last one, with what was loaded of it (a press of Alt must not
 * read megabytes again), and lets go of it when another font is chosen.
 */
export function rememberFontSet(): (id: FontId) => FontSet {
  let last: FontSet | null = null;
  return (id) => (last?.id === id ? last : (last = new FontSet(id)));
}
