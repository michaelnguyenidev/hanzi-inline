import type { Settings } from '../utils/settings';
import { RENDERERS } from '../renderers';
import { countLeftovers, type Hold, type Renderer } from './renderer';

export type RendererMap = Partial<Record<Settings['method'], Renderer>>;

export interface ControllerOptions {
  renderers?: RendererMap;
  countLeftovers?: () => number;
  logger?: Pick<Console, 'warn' | 'error'>;
}

export class Controller {
  private active: Renderer | null = null;
  private queue: Promise<void> = Promise.resolve();
  private settings: Settings | null = null; // the last settings applied by the queue
  private holding: AbortController | null = null; // set while Alt is held
  private readonly renderers: RendererMap;
  private readonly leftovers: () => number;
  private readonly logger: Pick<Console, 'warn' | 'error'>;

  constructor(options: ControllerOptions = {}) {
    this.renderers = options.renderers ?? RENDERERS;
    this.leftovers = options.countLeftovers ?? countLeftovers;
    this.logger = options.logger ?? console;
  }

  // Queue every switch request so they run one after another, never overlapping.
  apply(settings: Settings): Promise<void> {
    this.endHold(); // a change made while Alt is held ends the hold; the next press uses the new settings
    return this.enqueue(async () => {
      this.settings = settings;
      await this.turnOff();
      if (settings.holdAlt) this.prepare(settings);
      else await this.turnOn(settings);
    });
  }

  // Alt is held ("hold Alt" mode): show the chosen method until release().
  press(pointer: Hold['pointer']): Promise<void> {
    this.endHold();
    const holding = (this.holding = new AbortController());
    return this.enqueue(async () => {
      await this.turnOff();
      // Released while waiting in the queue: nothing to show any more.
      if (!this.settings?.holdAlt || holding.signal.aborted) return;
      await this.turnOn(this.settings, { signal: holding.signal, pointer });
    });
  }

  release(): Promise<void> {
    this.endHold();
    return this.enqueue(async () => {
      // A settings change queued before this may have turned a method on for good: only a hold is ended here.
      if (this.settings?.holdAlt) await this.turnOff();
    });
  }

  // At once, not through the queue: an enable() that is still loading must stop before it touches the page.
  private endHold(): void {
    this.holding?.abort();
    this.holding = null;
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    this.queue = this.queue
      .then(task)
      .catch((error) => this.logger.error('[phien-am] Lỗi khi chuyển phương pháp:', error));
    return this.queue;
  }

  // Not awaited by the queue: a press during the load runs enable(), which waits for the same load.
  private prepare(settings: Settings): void {
    const renderer = settings.method === 'off' ? undefined : this.renderers[settings.method];
    Promise.resolve()
      .then(() => renderer?.prepare?.(settings))
      .catch((error) => this.logger.warn('[phien-am] Chưa nạp sẵn được phương pháp:', error));
  }

  private async turnOff(): Promise<void> {
    if (this.active) {
      const previous = this.active;
      this.active = null;
      await previous.disable();
      const leftovers = this.leftovers();
      if (leftovers > 0) {
        this.logger.warn(`[phien-am] Tắt chưa sạch: còn ${leftovers} phần tử đánh dấu.`);
      }
    }
  }

  private async turnOn(settings: Settings, hold?: Hold): Promise<void> {
    if (settings.method === 'off') return;

    // A stored id with no renderer behind it means "off" (AC9), never an error.
    const renderer = this.renderers[settings.method];
    if (!renderer) return;

    try {
      await renderer.enable(settings, hold);
      this.active = renderer;
    } catch (error) {
      await renderer.disable(); // clean up the half-done work
      throw error;
    }
  }
}
