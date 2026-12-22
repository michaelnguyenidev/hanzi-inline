import type { Point } from './renderer';

// "Hold Alt" mode: decides when Alt counts as held. It only watches; Controller turns the method on and off.
// Rules (issue #12): held for 150 ms before anything shows; other keys pressed meanwhile change nothing; releasing,
// or anything that could hide the release from the page (window blur, hidden tab, leaving the page), ends it at once.

export const HOLD_MS = 150;

type KeyLike = Pick<KeyboardEvent, 'key' | 'repeat' | 'ctrlKey' | 'altKey' | 'getModifierState' | 'composedPath' | 'preventDefault'>;

export interface HoldAltOptions {
  onHold: (pointer: () => Point | null) => void;
  onRelease: () => void;
  isTyping?: (e: KeyLike) => boolean;
}

// Inputs that take no text: Alt still works after clicking one of them.
const NOT_TEXT = new Set(['button', 'checkbox', 'color', 'file', 'image', 'radio', 'range', 'reset', 'submit']);

/** The key went to a place where the user writes. The path sees through open shadow roots; `target` would not. */
export function isTypingEvent(e: Pick<Event, 'composedPath'>): boolean {
  const el = e.composedPath()[0];
  if (el instanceof HTMLInputElement) return !NOT_TEXT.has(el.type);
  return el instanceof HTMLTextAreaElement || (el instanceof HTMLElement && el.isContentEditable);
}

export class HoldAlt {
  private timer: ReturnType<typeof setTimeout> | null = null; // Alt is down, not long enough yet
  private held = false;
  private point: Point | null = null;
  private listeners: AbortController | null = null;
  private readonly isTyping: (e: KeyLike) => boolean;

  constructor(private readonly options: HoldAltOptions) {
    this.isTyping = options.isTyping ?? isTypingEvent;
  }

  keydown(e: KeyLike): void {
    if (e.key !== 'Alt') {
      this.checkStillDown(e);
      return;
    }
    if (this.held || this.timer !== null) {
      if (!this.isTyping(e)) e.preventDefault(); // a repeat of the press we took
      return;
    }
    // A repeat is not a new press: after Alt+Tab and back, Alt has to be pressed again.
    if (e.repeat) return;
    // AltGr reports key "AltGraph", or Ctrl+Alt on some Windows layouts.
    if (e.ctrlKey || e.getModifierState('AltGraph') || this.isTyping(e)) return;
    // On Windows and Linux an Alt press the page does not take moves the focus to Chrome's menu when it is released.
    // Only a press we accept, and its release, are taken; a key in a field never is.
    e.preventDefault();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.held = true;
      this.options.onHold(() => this.point);
    }, HOLD_MS);
  }

  keyup(e: KeyLike): void {
    if (e.key !== 'Alt') return;
    if ((this.held || this.timer !== null) && !this.isTyping(e)) e.preventDefault();
    this.end();
  }

  /** The release was swallowed (a dialog, the system): the next event says Alt is up. */
  checkStillDown(e: { altKey: boolean }): void {
    if (!e.altKey) this.end();
  }

  end(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    if (!this.held) return;
    this.held = false;
    this.options.onRelease();
  }

  start(): void {
    if (this.listeners) return;
    this.listeners = new AbortController();
    const { signal } = this.listeners;
    const capture = { capture: true, signal } as const;
    window.addEventListener('keydown', (e) => this.keydown(e), capture);
    window.addEventListener('keyup', (e) => this.keyup(e), capture);
    window.addEventListener('blur', (e) => e.target === window && this.end(), capture); // not a blur inside the page
    window.addEventListener('pagehide', () => this.end(), capture); // the page may come back from the back/forward cache
    document.addEventListener('visibilitychange', () => document.hidden && this.end(), { signal });
    window.addEventListener('mousemove', (e) => {
      // Chrome may send a move of its own when the page shifts under a resting mouse; its altKey is not reliable.
      const moved = this.point?.x !== e.clientX || this.point.y !== e.clientY;
      this.point = { x: e.clientX, y: e.clientY };
      if (moved) this.checkStillDown(e);
    }, { ...capture, passive: true });
    window.addEventListener('mouseout', (e) => {
      if (e.relatedTarget === null) this.point = null; // left the window
    }, { ...capture, passive: true });
  }

  stop(): void {
    this.listeners?.abort();
    this.listeners = null;
    this.point = null;
    this.end();
  }
}
