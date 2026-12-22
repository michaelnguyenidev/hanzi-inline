import type { MethodId, Settings } from '../utils/settings';

// Every element, attribute or style a renderer adds to the page
// MUST carry this attribute, so a clean page can be verified.
export const MARKER_ATTR = 'data-phien-am';

export interface Point {
  x: number;
  y: number;
}

/** Passed to enable() when the method is on only while Alt is held (`settings.holdAlt`). */
export interface Hold {
  /** Aborted the moment Alt is released, before disable() is called: stop loading, stop working, touch nothing more. */
  signal: AbortSignal;
  /** Where the mouse is now, in viewport coordinates; `null` when it is not over the page. */
  pointer: () => Point | null;
}

export interface Renderer {
  id: Exclude<MethodId, 'off'>;
  // With `hold`, only the text in `settings.holdScope` may be changed, and the page follows scroll and pointer until disable().
  enable(settings: Settings, hold?: Hold): void | Promise<void>;
  // Must restore the page to its state before enable(), even if enable() stopped half-way.
  disable(): void | Promise<void>;
  // Load what enable() will need without touching the page, so that holding Alt shows readings at once.
  prepare?(settings: Settings): void | Promise<void>;
}

export function countLeftovers(): number {
  return document.querySelectorAll(`[${MARKER_ATTR}]`).length;
}
