import { MARKER_ATTR } from './renderer';

// Finding the page's text nodes that a text-replacing method (Ruby) may touch, and the text Đổi font marks in "hold Alt" mode.

// Elements whose text is never touched, with everything inside them. Form fields and code keep their exact
// text; ruby/rt are already annotated; svg/math cannot hold HTML ruby.
export const SKIP_SELECTOR = [
  'script', 'style', 'noscript', 'template', 'textarea', 'input', 'select', 'option',
  'pre', 'code', 'kbd', 'samp', 'ruby', 'rt', 'rp', 'svg', 'math', 'title',
  `[${MARKER_ATTR}]`, '[contenteditable]:not([contenteditable="false"])',
].join(', ');

const HAN = /\p{Script=Han}/u;

export function hasHan(text: string): boolean {
  return HAN.test(text);
}

function skipped(element: Element, skip: string): boolean {
  return element.matches(skip) || (element instanceof HTMLElement && element.isContentEditable);
}

/** A text node that is in the page, outside every skipped element, and holds at least one Han character. */
export function isEligibleText(node: Node, skip = SKIP_SELECTOR): node is Text {
  if (node.nodeType !== Node.TEXT_NODE || !node.isConnected || !hasHan((node as Text).data)) return false;
  for (let el = node.parentElement; el; el = el.parentElement) if (skipped(el, skip)) return false;
  return true;
}

/**
 * Every eligible text node under `root` (inclusive), in document order. Skipped subtrees are not entered.
 * `skip` replaces SKIP_SELECTOR for a method with other exceptions (Đổi font).
 */
export function collectTextNodes(root: Node, skip = SKIP_SELECTOR): Text[] {
  if (root.nodeType === Node.TEXT_NODE) return isEligibleText(root, skip) ? [root as Text] : [];
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) return [];
  if (root instanceof Element && !isEligibleRoot(root, skip)) return [];

  const out: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        return skipped(node as Element, skip) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
      }
      return hasHan((node as Text).data) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    },
  });
  for (let node = walker.nextNode(); node; node = walker.nextNode()) out.push(node as Text);
  return out;
}

// The root itself and all its ancestors must be outside every skipped element.
function isEligibleRoot(root: Element, skip: string): boolean {
  for (let el: Element | null = root; el; el = el.parentElement) if (skipped(el, skip)) return false;
  return true;
}
