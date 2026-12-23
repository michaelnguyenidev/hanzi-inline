import { Anchor } from './anchor';
import { defaultPause, runInBatches } from './batch';
import type { ReadingChar } from './reading';
import { loadReading, warmReading, type Lookup, type ReadingApi } from './reading-loader';
import { MARKER_ATTR, type Hold, type Renderer } from './renderer';
import { onScreen, paragraphAt, sameParagraph, watchScope, type Paragraph } from './scope';
import { collectTextNodes, hasHan, isEligibleText } from './text-nodes';
import type { HoldScope, Settings } from '../utils/settings';

// The page walker of method Ruby. Every page text node with Han characters is swapped for a marked <span> holding, for each
// character, what `Look.draw` makes of it: a <ruby> whose <rt> elements are empty. The annotations are drawn by CSS from
// attributes, so the DOM text (copy, textContent) is exactly the page's own. disable() puts the original Text objects back.
// What a choice of settings draws, and how, is a `Look` (renderers/ruby.ts); this file knows only text nodes.
// While Alt is held (`hold`), only the text in scope is swapped, and the line being read is kept in place (core/anchor.ts).
// enable() first loads the reading core (core/reading-loader.ts), if the look reads anything; it is not in the content script's bundle.

const BUDGET_MS = 8; // per batch; well under the 50 ms long-task line
const HOLD_BUDGET_MS = 40; // little text, wanted at once: fewer, longer batches cost fewer layouts

/**
 * The marker value of the wrappers, and of the one outermost <ruby> of a character. Whatever a look adds inside that
 * <ruby> has another value (`ruby-…`): disable() finds the wrappers by this one.
 */
export const RUBY_ID = 'ruby';

/** What is drawn for one Han character; a part that is `null` is not drawn. */
export interface Annotation {
  reading: string | null;
  hanViet: string | null;
}

export type Segment = { text: string; annotation: Annotation | null };

/** What to draw for one Han character; `null` draws nothing. */
export type Annotate = (reading: ReadingChar) => Annotation | null;

/** What one choice of settings draws, and how. */
export interface Look {
  /** `null`: no reading at all, only the font; the reading core is then not loaded. */
  annotate: Annotate | null;
  /** The element for an annotated character. Its marker is RUBY_ID, and its textContent is `char`. */
  draw: (char: string, annotation: Annotation) => HTMLElement;
  /** The nodes for text with no annotation; their joined text is `text`. Without it, one plain text node. */
  drawPlain?: (text: string) => Node[];
  css: string;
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

/** `lookFor` gives `null` for settings that show nothing: the page is then not touched at all. */
export function createRubyRenderer(lookFor: (settings: Settings) => Look | null, load: () => Promise<ReadingApi> = loadReading): Renderer {
  const LOG = `[phien-am] ${RUBY_ID}:`;

  let lookup: Lookup | null = null; // set by enable() once the reading core is loaded
  let look: Look | null = null;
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
    const { annotate, draw, drawPlain } = look!;
    const parts = annotate ? segments(text, annotate, lookup!) : [{ text, annotation: null }];
    wrapper.replaceChildren(
      ...parts.flatMap((s) => (s.annotation ? [draw(s.text, s.annotation)] : (drawPlain?.(s.text) ?? [document.createTextNode(s.text)]))),
    );
  }

  function readPageFont({ parentElement }: Text) {
    if (parentElement && !pageFonts.has(parentElement)) pageFonts.set(parentElement, getComputedStyle(parentElement).fontFamily);
  }

  function wrap(node: Text) {
    if (!running || wrapperOf.has(node) || !isEligibleText(node)) return;
    const wrapper = document.createElement('span');
    wrapper.setAttribute(MARKER_ATTR, RUBY_ID);
    // A CSSOM call, not a style attribute string: a page CSP without 'unsafe-inline' does not block it.
    if (look?.pageFont) {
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
    document.querySelectorAll<HTMLElement>(`span[${MARKER_ATTR}="${RUBY_ID}"]`).forEach(restore);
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
        if (look?.pageFont) {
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
    id: RUBY_ID,
    prepare: async (settings) => {
      const next = lookFor(settings);
      await Promise.all([next?.annotate && warmReading(load), next?.load?.()]);
    },
    async enable(settings, hold) {
      look = lookFor(settings);
      if (!look) return;
      // Load the core (and what the look needs) before touching the page: a failed load leaves nothing behind.
      if (look.annotate) lookup = (await load()).lookup;
      await look.load?.();
      if (hold?.signal.aborted) return; // Alt was released during the load
      look.attach?.();
      held = hold ? { hold, scope: settings.holdScope, anchor: new Anchor(settings.holdScope, hold) } : null;
      style = document.createElement('style');
      style.setAttribute(MARKER_ATTR, RUBY_ID);
      style.textContent = look.css;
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
      look?.detach?.();
      look = null;
    },
  };
}
