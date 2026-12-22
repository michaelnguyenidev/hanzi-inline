import type { Hold, Point } from './renderer';
import { throttle } from './throttle';
import type { HoldScope } from '../utils/settings';

// "Hold Alt" mode: which text of the page is in scope right now, and when to look again.

const RESCAN_MS = 100; // scroll and resize
const POINTER_MS = 50;

/** The caret (a position between two characters) nearest to a point of the viewport. */
export function caretAt(x: number, y: number): { node: Node; offset: number } | null {
  const doc = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  if (doc.caretPositionFromPoint) {
    const p = doc.caretPositionFromPoint(x, y);
    return p ? { node: p.offsetNode, offset: p.offset } : null;
  }
  const r = doc.caretRangeFromPoint?.(x, y);
  return r ? { node: r.startContainer, offset: r.startOffset } : null;
}

/** Of `nodes`, those with at least one line on screen. */
export function onScreen(nodes: Text[]): Text[] {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const range = document.createRange();
  return nodes.filter((node) => {
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
  });
}

const isInline = (el: Element) => /^(inline|ruby|contents)/.test(getComputedStyle(el).display);

function blockOf(node: Node): Element | null {
  let el = node instanceof Element ? node : node.parentElement;
  while (el && isInline(el)) el = el.parentElement;
  return el;
}

/**
 * A paragraph: a run of inline content of one block. It ends at a nested block or at an empty line made of <br><br>,
 * so an article written as bare text between line breaks is not one huge paragraph.
 */
export interface Paragraph {
  block: Element;
  part: number; // which run of the block
  nodes: Text[];
}

export const sameParagraph = (a: Paragraph | null, b: Paragraph | null) =>
  a !== null && b !== null && a.block === b.block && a.part === b.part;

/** The paragraph under the pointer; `null` when the pointer is between paragraphs or not over text. */
export function paragraphAt(point: Point | null): Paragraph | null {
  if (!point) return null;
  const hit = document.elementFromPoint(point.x, point.y);
  const block = hit && blockOf(hit);
  const text = caretAt(point.x, point.y)?.node;
  // Between two paragraphs the nearest caret is in one of them, but the element there is their container.
  if (!block || text?.nodeType !== Node.TEXT_NODE || blockOf(text) !== block) return null;

  let part = 0;
  let breaks = 0;
  let found = -1;
  const parts: Text[][] = [[]];
  const cut = () => (parts[++part] = []);
  const visit = (parent: Node) => {
    for (const child of parent.childNodes) {
      if (child instanceof Text) {
        if (child.data.trim() !== '') breaks = 0;
        parts[part]!.push(child);
        if (child === text) found = part;
      } else if (child instanceof HTMLBRElement) {
        if (++breaks === 2) cut();
      } else if (child instanceof Element) {
        if (isInline(child)) visit(child);
        else if (getComputedStyle(child).display !== 'none') {
          breaks = 0;
          cut();
        }
      }
    }
  };
  visit(block);
  return found < 0 ? null : { block, part: found, nodes: parts[found]! };
}

/**
 * Calls `onChange` when the scope may have moved, until Alt is released. Returns the same call, rate limited, for a
 * method that has its own reason to look again (the page changed).
 */
export function watchScope(scope: HoldScope, { signal }: Hold, onChange: () => void): () => void {
  const limit = (waitMs: number) => {
    const limited = throttle(() => !signal.aborted && onChange(), waitMs);
    signal.addEventListener('abort', () => limited.cancel(), { once: true });
    return () => limited();
  };
  const listener = { capture: true, passive: true, signal } as const;
  const rescan = limit(RESCAN_MS);
  window.addEventListener('scroll', rescan, listener); // captured: scrolling areas inside the page too
  window.addEventListener('resize', rescan, listener);
  if (scope === 'paragraph') window.addEventListener('mousemove', limit(POINTER_MS), listener);
  return rescan;
}
