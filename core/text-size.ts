import { MARKER_ATTR } from './renderer';
import { RUBY_ID } from './ruby-renderer';
import { throttle } from './throttle';

// "Cỡ chữ": only the text of the page grows. Each element that holds text is marked with its own size as the page set it
// ("<font-size>-<line-height>"), and one <style> has a rule per pair giving that size times the level. The sizes are
// absolute, so an element inside another is not scaled twice, and another level only rewrites the <style>.
// The attribute is not MARKER_ATTR: disable() of the methods and countLeftovers() go by that one.
// At 100% nothing is on the page and nothing watches it.

export const SIZE_ATTR = 'data-phien-am-size';

// A Ruby wrapper stands in for a text node of the page: it counts as its parent's text and inherits its size.
const WRAPPER = `span[${MARKER_ATTR}="${RUBY_ID}"]`;
const SKIP = `script, style, noscript, template, svg, math, datalist, optgroup, option, ${WRAPPER}`;
const NO_TEXT_INPUTS = ['hidden', 'checkbox', 'radio', 'range', 'color', 'image'];
const RESCAN_MS = 200; // for a page that keeps changing
// While the sizes are read back, and put on again: a page transition would give a size half way between the two.
const STILL = `[${SIZE_ATTR}]:not(#_), [${SIZE_ATTR}] *:not(#_) { transition: none !important; }`;

// A page rule for every span reaches the wrappers too: what is in one has the size of the text it stands in for.
const IN_WRAPPER = `[${SIZE_ATTR}] > ${WRAPPER}:not(#_):not(#__), [${SIZE_ATTR}] > ${WRAPPER} span:not(#_):not(#__)`;
const INHERIT = `${IN_WRAPPER} { font-size: inherit !important; line-height: inherit !important; }`;

const round = (n: number) => Math.round(n * 1000) / 1000;

/** The mark of an element from its computed `font-size` and `line-height` ("normal" or px). */
export const sizePair = (fontSize: string, lineHeight: string) =>
  `${round(parseFloat(fontSize))}-${lineHeight === 'normal' ? lineHeight : round(parseFloat(lineHeight))}`;

/** The rule for the elements marked `pair`. The two :not() outweigh a page's own !important rule with an id. */
export function sizeRule(pair: string, percent: number): string {
  const [size, line] = pair.split('-') as [string, string];
  const times = (px: string) => `${round((Number(px) * percent) / 100)}px !important`;
  const lineHeight = line === 'normal' ? '' : ` line-height: ${times(line)};`;
  return `[${SIZE_ATTR}="${pair}"]:not(#_):not(#__) { font-size: ${times(size)};${lineHeight} }`;
}

function holdsText(el: HTMLElement): boolean {
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) return true;
  if (el instanceof HTMLInputElement) return !NO_TEXT_INPUTS.includes(el.type); // its value or placeholder
  return [...el.childNodes].some((n) => (n instanceof Text ? n.data.trim() !== '' : n instanceof Element && n.matches(WRAPPER)));
}

/** Adds to `out` the elements of `root` (inclusive) that hold text and have no mark yet. */
function collect(root: Element, out: Set<HTMLElement>): void {
  if (!(root instanceof HTMLElement) || !document.body?.contains(root) || root.closest(SKIP)) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => (n instanceof HTMLElement && !n.matches(SKIP) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  for (let n: Node | null = root; n; n = walker.nextNode()) {
    const el = n as HTMLElement;
    if (!el.hasAttribute(SIZE_ATTR) && holdsText(el)) out.add(el);
  }
}

export function createTextSize(): { set(percent: number): void } {
  let percent = 100;
  let style: HTMLStyleElement | null = null;
  let observer: MutationObserver | null = null;
  const pairs = new Set<string>();
  // Weak, so what the page throws away is freed. Also the ones it only took out for a while are cleared at 100%.
  const marked = new Set<WeakRef<Element>>();
  const pending = new Set<Element>();

  const rules = () => [...[...pairs].map((pair) => sizeRule(pair, percent)), INHERIT].join('\n');

  function mark(roots: Iterable<Element>): void {
    const found = new Set<HTMLElement>();
    for (const root of roots) collect(root, found);
    if (found.size === 0) return;
    const elements = [...found];
    // Under a marked element the computed size is the scaled one: take our rules off while reading, all before writing.
    const scaled = elements.some((el) => el.closest(`[${SIZE_ATTR}]`));
    if (scaled) style!.textContent = STILL;
    const read = elements.map((el) => {
      const { fontSize, lineHeight } = getComputedStyle(el);
      return sizePair(fontSize, lineHeight);
    });
    elements.forEach((el, i) => {
      el.setAttribute(SIZE_ATTR, read[i]!);
      marked.add(new WeakRef(el));
      pairs.add(read[i]!);
    });
    if (scaled) {
      style!.textContent = `${rules()}\n${STILL}`;
      void getComputedStyle(elements[0]!).fontSize; // the sizes are back before the transitions are
    }
    style!.textContent = rules();
  }

  const markPending = throttle(() => {
    const roots = [...pending];
    pending.clear();
    mark(roots);
  }, RESCAN_MS);

  function onMutations(records: MutationRecord[]): void {
    for (const r of records) {
      if (r.type === 'characterData') {
        if (r.target.parentElement) pending.add(r.target.parentElement);
        continue;
      }
      for (const n of r.addedNodes) {
        if (n instanceof Element) pending.add(n);
        else if (n instanceof Text && r.target instanceof Element) pending.add(r.target);
      }
    }
    if (pending.size > 0) markPending();
  }

  function start(): void {
    style = document.createElement('style');
    style.setAttribute(SIZE_ATTR, 'style');
    document.documentElement.append(style);
    mark(document.body ? [document.body] : []);
    observer = new MutationObserver(onMutations);
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  }

  function stop(): void {
    observer?.disconnect();
    observer = null;
    markPending.cancel();
    pending.clear();
    style?.remove();
    style = null;
    for (const ref of marked) ref.deref()?.removeAttribute(SIZE_ATTR);
    // And the copies the page made of marked elements.
    document.querySelectorAll(`[${SIZE_ATTR}]`).forEach((el) => el.removeAttribute(SIZE_ATTR));
    marked.clear();
    pairs.clear();
  }

  return {
    set(next) {
      if (next === percent) return;
      percent = next;
      if (percent === 100) stop();
      else if (style) style.textContent = rules();
      else start();
    },
  };
}
