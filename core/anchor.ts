import { MARKER_ATTR, type Hold, type Point } from './renderer';
import { caretAt } from './scope';
import type { HoldScope } from '../utils/settings';

// "Hold Alt" mode: readings make lines taller, so text would jump when they appear and again when they go. The
// anchor is one character on the line being read: the one under the pointer, or the first one of the line at the
// middle of the screen. After each change of the page the scroll position is corrected so that this character is back
// where it was. (Readings can be wider than their characters, so the end of the line may wrap to the next one.)

const STEP = 6; // px between two looks for a line, up and down from the wanted one
const REACH = 240; // how far from the wanted line to look

// The character is named by an element of the page and an offset in its text, not by a Text node: the ruby methods
// swap the Text nodes, but never change the text itself.
interface Spot {
  host: Element;
  offset: number;
  y: number; // where the character has to stay, in viewport coordinates
}

interface Candidate extends Spot {
  away: number; // px between its box and the wanted height
}

function charRect(node: Text, offset: number): DOMRect {
  const range = document.createRange();
  range.setStart(node, offset);
  range.setEnd(node, offset + 1);
  return range.getBoundingClientRect();
}

const middle = (r: DOMRect) => (r.top + r.bottom) / 2;

function textWalker(host: Element): TreeWalker {
  return document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
}

// `wanted` is the height the search is for; `x`, `y` is the point looked at.
function spotAt(x: number, y: number, wanted: number): Candidate | null {
  const caret = caretAt(x, y);
  if (!caret || !(caret.node instanceof Text)) return null;
  const node = caret.node;
  for (const at of [caret.offset, caret.offset - 1]) {
    if (at < 0 || at >= node.data.length || /\s/.test(node.data[at]!)) continue;
    const rect = charRect(node, at);
    // Lines are taller than their characters: a point between two lines belongs to the one the caret chose. Further
    // away, the caret snapped to text that is not at this height at all.
    const slack = rect.height / 2;
    if (rect.height === 0 || y < rect.top - slack || y > rect.bottom + slack) continue;
    let host = node.parentElement;
    while (host?.hasAttribute(MARKER_ATTR)) host = host.parentElement;
    if (!host) return null;
    let offset = at;
    const walker = textWalker(host);
    for (let n = walker.nextNode(); n && n !== node; n = walker.nextNode()) offset += (n as Text).data.length;
    return { host, offset, y: middle(rect), away: Math.max(0, rect.top - wanted, wanted - rect.bottom) };
  }
  return null;
}

// The first character of the line `spot` is on.
function lineStart(spot: Spot): Spot {
  const walker = textWalker(spot.host);
  let node = walker.nextNode() as Text | null;
  let at = spot.offset;
  while (node && at >= node.data.length) {
    at -= node.data.length;
    node = walker.nextNode() as Text | null;
  }
  let { offset, y } = spot;
  for (let o = spot.offset - 1; node; o--) {
    if (--at < 0) {
      node = walker.previousNode() as Text | null;
      at = node ? node.data.length : 0;
      o++; // moving to the previous node is not a character
      continue;
    }
    const rect = charRect(node, at);
    if (rect.height === 0) continue; // collapsed white space
    if (rect.bottom <= spot.y || rect.top >= spot.y) break; // another line
    if (/\S/.test(node.data[at]!)) {
      offset = o;
      y = middle(rect);
    }
  }
  return { host: spot.host, offset, y };
}

function currentY(spot: Spot): number | null {
  if (!spot.host.isConnected) return null;
  let left = spot.offset;
  const walker = textWalker(spot.host);
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    if (left < n.data.length) {
      const rect = charRect(n, left);
      return rect.height === 0 ? null : middle(rect);
    }
    left -= n.data.length;
  }
  return null;
}

// What can move `host` on screen, innermost first.
function scrollers(host: Element): Element[] {
  const out: Element[] = [];
  for (let el: Element | null = host; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    const { overflowY, position } = getComputedStyle(el);
    if (/auto|scroll/.test(overflowY) && el.scrollHeight > el.clientHeight) out.push(el);
    if (position === 'fixed') return out; // scrolling the page does not move it
  }
  if (document.scrollingElement) out.push(document.scrollingElement);
  return out;
}

export class Anchor {
  private spot: Spot | null = null;

  constructor(
    private readonly scope: HoldScope,
    private readonly hold: Hold,
  ) {}

  /** Call right before changing the page. */
  take(): void {
    // Still where the last correction left it: the user has not scrolled, so keep it. Taking a new one each time
    // would let small differences add up over many presses.
    if (this.spot) {
      const y = currentY(this.spot);
      if (y !== null && Math.abs(y - this.spot.y) < 1 && !this.pointerMoved()) return;
    }
    this.spot = this.find();
    this.takenAt = this.hold.pointer();
  }

  /** Call right after changing the page, in the same task, so the jump is never painted. */
  keep(): void {
    const spot = this.spot;
    if (!spot) return;
    for (const scroller of scrollers(spot.host)) {
      const now = currentY(spot);
      if (now === null) return;
      const off = now - spot.y;
      if (Math.abs(off) < 0.5) return;
      const before = scroller.scrollTop;
      scroller.scrollTo({ top: before + off, behavior: 'instant' });
      const after = currentY(spot);
      // Scrolling this one did not help (a sticky element): put it back.
      if (after === null || Math.abs(after - spot.y) >= Math.abs(off)) scroller.scrollTo({ top: before, behavior: 'instant' });
    }
  }

  private takenAt: Point | null = null;

  // In paragraph scope the line that matters is the one under the pointer.
  private pointerMoved(): boolean {
    if (this.scope !== 'paragraph') return false;
    const now = this.hold.pointer();
    return now?.x !== this.takenAt?.x || now?.y !== this.takenAt?.y;
  }

  private find(): Spot | null {
    const vw = document.documentElement.clientWidth;
    const vh = window.innerHeight;
    const pointer = this.scope === 'paragraph' ? this.hold.pointer() : null;
    const from = pointer ?? { x: vw / 2, y: vh / 2 };
    const xs = [from.x, vw / 2, vw / 4, vw / 10, (vw * 3) / 4];
    let best: Candidate | null = null;
    let last = REACH;
    for (let d = 0; d <= last && best?.away !== 0; d += STEP) {
      for (const y of d === 0 ? [from.y] : [from.y - d, from.y + d]) {
        if (y < 0 || y >= vh) continue;
        let spot: Candidate | null = null;
        for (const x of xs) if ((spot = spotAt(x, y, from.y))) break;
        if (!spot || (best && best.away <= spot.away)) continue;
        // Between two lines the first one met is not always the nearest: look a little further on both sides.
        if (!best) last = Math.min(REACH, d + 3 * STEP);
        best = spot;
      }
    }
    return best && !pointer ? lineStart(best) : best;
  }
}
