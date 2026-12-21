import type { MethodId, Settings } from '../utils/settings';

// Every element, attribute or style a renderer adds to the page
// MUST carry this attribute, so a clean page can be verified.
export const MARKER_ATTR = 'data-phien-am';

export interface Renderer {
  id: Exclude<MethodId, 'off'>;
  enable(settings: Settings): void | Promise<void>;
  // Must restore the page to its state before enable(), even if enable() stopped half-way.
  disable(): void | Promise<void>;
}

export function countLeftovers(): number {
  return document.querySelectorAll(`[${MARKER_ATTR}]`).length;
}
