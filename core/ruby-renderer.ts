import { Anchor } from './anchor';
import { defaultPause, runInBatches } from './batch';
import type { ReadingChar } from './reading';
import { loadReading, warmReading, type Lookup, type ReadingApi } from './reading-loader';
import { MARKER_ATTR, type Hold, type Renderer } from './renderer';
import { onScreen, paragraphAt, sameParagraph, watchScope, type Paragraph } from './scope';
import { collectTextNodes, hasHan, isEligibleText } from './text-nodes';
import type { HoldScope, MethodId, Settings } from '../utils/settings';

// The shared page walker of the ruby methods (B1 pinyin, B2 zhuyin, B3 Han Viet). Every page text node with Han
// characters is swapped for a marked <span> holding <ruby>字<rt data-rt="zì"></rt></ruby>. The <rt> is empty and the
// annotation is drawn by CSS from data-rt, so the DOM text (copy, textContent) is exactly the page's own.
// disable() puts the original Text objects back. A method differs only in its `annotate` function and, for B2, in a `Look`.
// While Alt is held (`hold`), only the text in scope is swapped, and the line being read is kept in place (core/anchor.ts).
// enable() first loads the reading core (core/reading-loader.ts); it is not in the content script's bundle.

const RT_ATTR = 'data-rt';
const BUDGET_MS = 8; // per batch; well under the 50 ms long-task line
const HOLD_BUDGET_MS = 40; // little text, wanted at once: fewer, longer batches cost fewer layouts

export type Segment = { text: string; annotation: string | null };

/** What to draw over one Han character; `null` draws nothing (the character stays plain text). */
export type Annotate = (reading: ReadingChar) => string | null;

/** How a method draws, when that is more than the annotation over the character (B2: position and font). */
export interface Look {
  /** Added after the walker's own rules. */
  css?: string;
  /** The attributes of an <rt>, for the CSS to draw from; without it, `data-rt` holds the annotation. */
  rtAttributes?: (annotation: string) => Record<string, string>;
  /** Give each wrapper the font-family of the text it replaces, as `--phien-am-font`: CSS cannot say "this font, then the inherited list". */
  pageFont?: boolean;
  /** Loads what the look needs without touching the page; also called ahead of time in "hold Alt" mode. */
  load?: () => Promise<void>;
  /** Puts what was loaded on the page; `detach` takes it off, and is called even when `attach` was not. */
  attach?: () => void;
  detach?: () => void;
}

export const PAGE_FONT_VAR = '--phien-am-font';

/** Split text into plain runs and single annotated Han characters. Joining `text` gives the input back. */
export function segments(text: string, annotate: Annotate, lookup: Lookup): Segment[] {
  const out: Segment[] = [];
  for (const r of lookup(text)) {
    const annotation = r.isHan ? annotate(r) : null;
    if (annotation) out.push({ text: r.char, annotation });
    else if (out.length > 0 && out[out.length - 1]!.annotation === null) out[out.length - 1]!.text += r.char;
    else out.push({ text: r.char, annotation: null });
  }
  return out;
}

export function createRubyRenderer(
  ID: Exclude<MethodId, 'off'>,
  annotate: Annotate,
  load: () => Promise<ReadingApi> = loadReading,
  lookFor: (settings: Settings) => Look = () => ({}),
): Renderer {
  const LOG = `[phien-am] ${ID}:`;
  const CSS =
    `ruby[${MARKER_ATTR}="${ID}"] > rt::before { content: attr(${RT_ATTR}); }\n` +
    // The annotation is drawn, not text: keep it out of selection highlight and clicks.
    `ruby[${MARKER_ATTR}="${ID}"] > rt { user-select: none; pointer-events: none; }`;

  let lookup: Lookup | null = null; // set by enable() once the reading core is loaded
  let look: Look = {};
  let style: HTMLStyleElement | null = null;
  let observer: MutationObserver | null = null;
  let running = false;
  // Each wrapper we put in the page and the page's own Text node it stands in for. Weak, so wrappers the page
  // throws away (a re-rendered list, a chat) are freed; disable() finds the live ones by their marker.
  let originals = new WeakMap<HTMLElement, Text>();
  let wrapperOf = new WeakMap<Text, HTMLElement>();
  let pending = new Set<Node>();
  let draining = false;
  let pageFonts = new WeakMap<Element, string>(); // font-family by parent element, read anew for each pass (`look.pageFont`)
  let session = 0; // one per enable(): a batch still paused from the previous one must not go on in the next
  let held: { hold: Hold; scope: HoldScope; anchor: Anchor } | null = null;
  let paragraph: Paragraph | null = null; // the one shown, in paragraph scope
  let lookAgain: (() => void) | null = null; // while held: read the scope again, rate limited

  function fill(wrapper: HTMLElement, text: string) {
    const parts = segments(text, annotate, lookup!).map((s) => {
      if (s.annotation === null) return document.createTextNode(s.text);
      const ruby = document.createElement('ruby');
      ruby.setAttribute(MARKER_ATTR, ID);
      const rt = document.createElement('rt');
      const attributes = look.rtAttributes?.(s.annotation) ?? { [RT_ATTR]: s.annotation };
      for (const [name, value] of Object.entries(attributes)) rt.setAttribute(name, value);
      ruby.append(s.text, rt);
      return ruby;
    });
    wrapper.replaceChildren(...parts);
  }

  function readPageFont({ parentElement }: Text) {
    if (parentElement && !pageFonts.has(parentElement)) pageFonts.set(parentElement, getComputedStyle(parentElement).fontFamily);
  }

  function wrap(node: Text) {
    if (!running || wrapperOf.has(node) || !isEligibleText(node)) return;
    const wrapper = document.createElement('span');
    wrapper.setAttribute(MARKER_ATTR, ID);
    // A CSSOM call, not a style attribute string: a page CSP without 'unsafe-inline' does not block it.
    if (look.pageFont) {
      readPageFont(node); // a no-op, unless the page moved the node since the pass began
      wrapper.style.setProperty(PAGE_FONT_VAR, pageFonts.get(node.parentElement!)!);
    }
    fill(wrapper, node.data);
    node.replaceWith(wrapper);
    originals.set(wrapper, node);
    wrapperOf.set(node, wrapper);
    // A framework keeps writing to the Text it holds; follow those writes while it is out of the page.
    observer?.observe(node, { characterData: true });
  }

  // The page changed one of the originals we took out: draw the new text (or drop the wrapper if no Han is left).
  function refresh(node: Text) {
    const wrapper = wrapperOf.get(node);
    if (!wrapper) return;
    if (hasHan(node.data)) fill(wrapper, node.data);
    else restore(wrapper);
  }

  function restore(wrapper: HTMLElement) {
    const node = originals.get(wrapper);
    // A wrapper we do not know is a copy the page made of one (cloneNode): give back its plain text.
    wrapper.replaceWith(node ?? wrapper.textContent ?? '');
    if (node) wrapperOf.delete(node);
    originals.delete(wrapper);
  }

  function isOurs(node: Node | null): boolean {
    for (let n = node; n; n = n.parentNode) if (n instanceof Element && n.hasAttribute(MARKER_ATTR)) return true;
    return false;
  }

  function onMutations(records: MutationRecord[]) {
    for (const r of records) {
      if (r.type === 'characterData') {
        const node = r.target as Text;
        if (wrapperOf.has(node)) refresh(node);
        else if (!isOurs(node)) pending.add(node);
      } else if (!isOurs(r.target)) {
        // Our own inserts (the wrappers and everything in them) are marked and never queued: no feedback loop.
        r.addedNodes.forEach((n) => !isOurs(n) && pending.add(n));
      }
    }
    // A page that changes all the time must not cost a look at the whole scope each time.
    if (lookAgain) {
      if (pending.size > 0) lookAgain();
    } else void drain();
  }

  function restoreAll() {
    document.querySelectorAll<HTMLElement>(`span[${MARKER_ATTR}="${ID}"]`).forEach(restore);
  }

  // While Alt is held: the text to draw now. In paragraph scope, moving to another paragraph clears the last one.
  function nodesInScope({ hold, scope, anchor }: NonNullable<typeof held>): Text[] {
    if (scope === 'screen') return onScreen(collectTextNodes(document.body));
    const next = paragraphAt(hold.pointer());
    if (!next) return []; // between paragraphs: the last one stays
    if (!sameParagraph(paragraph, next)) {
      anchor.take();
      restoreAll();
      anchor.keep();
      paragraph = next;
    }
    return onScreen(next.nodes.filter((n) => isEligibleText(n))); // one huge block is still cut to the screen
  }

  // Process the queue in batches; only one drain runs at a time, and it picks up what arrives meanwhile.
  async function drain() {
    if (draining) return;
    draining = true;
    try {
      while (running && pending.size > 0) {
        const roots = [...pending];
        pending = new Set();
        const now = held;
        const mine = session;
        const nodes = now
          ? nodesInScope(now)
          : roots.flatMap((n) => (n.isConnected && !isOurs(n) ? collectTextNodes(n) : []));
        const batches = {
          budgetMs: now ? HOLD_BUDGET_MS : BUDGET_MS,
          now: () => performance.now(),
          pause: defaultPause,
          cancelled: () => !running || session !== mine || now?.hold.signal.aborted === true,
        };
        if (look.pageFont) {
          // All reads before the first write: a computed style read between two writes makes the browser redo its styles.
          pageFonts = new WeakMap();
          if (now) nodes.forEach(readPageFont); // little text, and no pause between clearing one paragraph and drawing the next
          else await runInBatches(nodes, readPageFont, batches);
        }
        if (nodes.length > 0) now?.anchor.take();
        const result = await runInBatches(nodes, wrap, {
          ...batches,
          pause: async () => {
            now?.anchor.keep();
            await defaultPause();
            if (running && session === mine) now?.anchor.take(); // the user may have scrolled meanwhile
          },
        });
        // When this scrolls the page, the scroll event brings the next look at the scope.
        if (nodes.length > 0 && !result.cancelled) now?.anchor.keep();
        if (nodes.length > 0) {
          console.info(
            `${LOG} ${result.processed} text node(s) in ${Math.round(result.ms)} ms, ` +
              `${result.batches} batch(es), longest ${Math.round(result.longestBatchMs)} ms`,
          );
        }
      }
    } catch (error) {
      console.error(`${LOG} lỗi khi xử lý trang:`, error);
    } finally {
      draining = false;
    }
  }

  return {
    id: ID,
    prepare: async (settings) => {
      await Promise.all([warmReading(load), lookFor(settings).load?.()]);
    },
    async enable(settings, hold) {
      look = lookFor(settings);
      // Load the core (and what the look needs) before touching the page: a failed load leaves nothing behind.
      lookup = (await load()).lookup;
      await look.load?.();
      if (hold?.signal.aborted) return; // Alt was released during the load
      look.attach?.();
      held = hold ? { hold, scope: settings.holdScope, anchor: new Anchor(settings.holdScope, hold) } : null;
      style = document.createElement('style');
      style.setAttribute(MARKER_ATTR, ID);
      style.textContent = look.css ? `${CSS}\n${look.css}` : CSS;
      document.documentElement.append(style);

      running = true;
      session++;
      observer = new MutationObserver(onMutations);
      const root = document.body ?? document.documentElement;
      observer.observe(root, { childList: true, subtree: true, characterData: true });
      pending.add(root);
      if (held) {
        // With `held`, a queued node only means "look at the scope again".
        lookAgain = watchScope(held.scope, held.hold, () => {
          pending.add(root);
          void drain();
        });
      }
      // Not awaited: a long page is processed in the background, so a switch is never stuck behind it.
      void drain();
    },
    disable() {
      running = false; // the background pass stops before its next node
      observer?.disconnect();
      observer = null;
      pending = new Set();
      held?.anchor.take();
      restoreAll();
      held?.anchor.keep();
      held = null;
      lookAgain = null;
      paragraph = null;
      originals = new WeakMap();
      wrapperOf = new WeakMap();
      style?.remove();
      style = null;
      look.detach?.();
      look = {};
    },
  };
}
