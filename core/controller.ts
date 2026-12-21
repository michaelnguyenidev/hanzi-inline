import type { Settings } from '../utils/settings';
import { RENDERERS } from '../renderers';
import { countLeftovers, type Renderer } from './renderer';

export type RendererMap = Partial<Record<Settings['method'], Renderer>>;

export interface ControllerOptions {
  renderers?: RendererMap;
  countLeftovers?: () => number;
  logger?: Pick<Console, 'warn' | 'error'>;
}

export class Controller {
  private active: Renderer | null = null;
  private queue: Promise<void> = Promise.resolve();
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
    this.queue = this.queue
      .then(() => this.switchTo(settings))
      .catch((error) => this.logger.error('[phien-am] Lỗi khi chuyển phương pháp:', error));
    return this.queue;
  }

  private async switchTo(settings: Settings): Promise<void> {
    if (this.active) {
      const previous = this.active;
      this.active = null;
      await previous.disable();
      const leftovers = this.leftovers();
      if (leftovers > 0) {
        this.logger.warn(`[phien-am] Tắt chưa sạch: còn ${leftovers} phần tử đánh dấu.`);
      }
    }

    if (settings.method === 'off') return;

    // A stored id with no renderer behind it means "off" (AC9), never an error.
    const renderer = this.renderers[settings.method];
    if (!renderer) return;

    try {
      await renderer.enable(settings);
      this.active = renderer;
    } catch (error) {
      await renderer.disable(); // clean up the half-done work
      throw error;
    }
  }
}
