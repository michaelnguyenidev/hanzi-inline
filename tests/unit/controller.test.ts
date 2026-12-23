import { describe, expect, it, vi } from 'vitest';
import { Controller, type RendererMap } from '../../core/controller';
import type { Renderer } from '../../core/renderer';
import { DEFAULT_SETTINGS, type MethodId, type Settings } from '../../utils/settings';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const settings = (method: MethodId): Settings => ({ ...DEFAULT_SETTINGS, method });

function silentLogger() {
  return { warn: vi.fn(), error: vi.fn() };
}

// A fake renderer with slow enable/disable that records overlap and leaves a "page" state.
function slowRenderer(id: Renderer['id'], page: Set<string>, state: { running: number; maxRunning: number }) {
  const track = async (fn: () => void) => {
    state.running++;
    state.maxRunning = Math.max(state.maxRunning, state.running);
    await sleep(5);
    fn();
    state.running--;
  };
  const renderer: Renderer = {
    id,
    enable: () => track(() => page.add(id)),
    disable: () => track(() => page.delete(id)),
  };
  return renderer;
}

describe('Controller', () => {
  it('AC5: rapid switching never overlaps and ends on the last choice with one renderer', async () => {
    const page = new Set<string>();
    const state = { running: 0, maxRunning: 0 };
    const renderers: RendererMap = {
      ruby: slowRenderer('ruby', page, state),
      tooltip: slowRenderer('tooltip', page, state),
    };
    const logger = silentLogger();
    const controller = new Controller({ renderers, logger, countLeftovers: () => page.size });

    const sequence: MethodId[] = [
      'ruby', 'tooltip', 'off', 'ruby', 'tooltip',
      'ruby', 'off', 'tooltip', 'ruby', 'tooltip',
    ];
    // Fire all 10 without awaiting between them, like a fast double-click.
    await Promise.all(sequence.map((m) => controller.apply(settings(m))));

    expect(state.maxRunning).toBe(1);
    expect([...page]).toEqual(['tooltip']);
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('switching to off leaves nothing behind', async () => {
    const page = new Set<string>();
    const state = { running: 0, maxRunning: 0 };
    const controller = new Controller({
      renderers: { ruby: slowRenderer('ruby', page, state) },
      logger: silentLogger(),
    });
    await controller.apply(settings('ruby'));
    expect(page.size).toBe(1);
    await controller.apply(settings('off'));
    expect(page.size).toBe(0);
  });

  it('warns when disable() leaves marked elements behind', async () => {
    const logger = silentLogger();
    const leaky: Renderer = { id: 'ruby', enable: () => {}, disable: () => {} };
    const controller = new Controller({
      renderers: { ruby: leaky },
      logger,
      countLeftovers: () => 2,
    });
    await controller.apply(settings('ruby'));
    await controller.apply(settings('off'));
    expect(logger.warn).toHaveBeenCalledOnce();
  });

  it('AC10: enable() throwing calls disable(), keeps the page clean and later switches still run', async () => {
    const page = new Set<string>();
    const state = { running: 0, maxRunning: 0 };
    const broken: Renderer = {
      id: 'ruby',
      enable() {
        page.add('ruby'); // half-done work
        throw new Error('boom');
      },
      disable: vi.fn(() => {
        page.delete('ruby');
      }),
    };
    const logger = silentLogger();
    const controller = new Controller({
      renderers: { ruby: broken, tooltip: slowRenderer('tooltip', page, state) },
      logger,
    });

    await controller.apply(settings('ruby'));
    expect(broken.disable).toHaveBeenCalledOnce();
    expect(page.size).toBe(0);
    expect(logger.error).toHaveBeenCalledOnce();

    await controller.apply(settings('tooltip'));
    expect([...page]).toEqual(['tooltip']);
  });

  it('AC9: an id with no renderer is treated as off, without error', async () => {
    const logger = silentLogger();
    const controller = new Controller({ renderers: {}, logger });
    await controller.apply(settings('ruby'));
    expect(logger.error).not.toHaveBeenCalled();
  });

  describe('hold Alt (#12)', () => {
    const held = (method: MethodId): Settings => ({ ...settings(method), holdAlt: true });
    const pointer = () => null;

    function setUp(renderer?: Partial<Renderer>) {
      const page = new Set<string>();
      const state = { running: 0, maxRunning: 0 };
      const logger = silentLogger();
      const controller = new Controller({
        renderers: { ruby: { ...slowRenderer('ruby', page, state), ...renderer } },
        logger,
        countLeftovers: () => page.size,
      });
      return { page, state, logger, controller };
    }

    it('AC3-AC5: choosing a method only prepares it; it is on from press to release', async () => {
      const prepare = vi.fn();
      const { page, controller } = setUp({ prepare });
      await controller.apply(held('ruby'));
      expect(prepare).toHaveBeenCalledOnce();
      expect(page.size).toBe(0);
      await controller.press(pointer);
      expect([...page]).toEqual(['ruby']);
      await controller.release();
      expect(page.size).toBe(0);
    });

    it('AC2: with the switch off, enable() gets no hold, and press and release change nothing', async () => {
      const page = new Set<string>();
      const enable = vi.fn(() => void page.add('on'));
      const disable = vi.fn(() => void page.clear());
      const prepare = vi.fn();
      const { controller } = setUp({ enable, disable, prepare });
      await controller.apply(settings('ruby'));
      expect(enable).toHaveBeenCalledWith(settings('ruby'), undefined);
      expect(prepare).not.toHaveBeenCalled();
      await controller.release();
      expect([...page]).toEqual(['on']);
    });

    it('AC9: 10 quick presses never overlap and end clean', async () => {
      const { page, state, logger, controller } = setUp();
      await controller.apply(held('ruby'));
      const all: Promise<void>[] = [];
      for (let i = 0; i < 10; i++) {
        all.push(controller.press(pointer));
        if (i % 3 === 0) await sleep(2); // some releases arrive while enable() runs, some while it is queued
        all.push(controller.release());
      }
      await Promise.all(all);
      expect(state.maxRunning).toBe(1);
      expect(page.size).toBe(0);
      expect(logger.warn).not.toHaveBeenCalled();
      expect(logger.error).not.toHaveBeenCalled();
    });

    it('AC9: a release during enable() aborts its signal at once, before the queued disable()', async () => {
      const seen: string[] = [];
      const { controller } = setUp({
        async enable(_settings, hold) {
          hold!.signal.addEventListener('abort', () => seen.push('abort'));
          await sleep(20);
          seen.push(hold!.signal.aborted ? 'stopped' : 'shown');
        },
        disable: () => void seen.push('disable'),
      });
      await controller.apply(held('ruby'));
      void controller.press(pointer);
      await sleep(5);
      const released = controller.release();
      expect(seen).toEqual(['abort']);
      await released;
      expect(seen).toEqual(['abort', 'stopped', 'disable']);
    });

    it('a press released while still queued never calls enable()', async () => {
      const enable = vi.fn();
      const { controller } = setUp({ enable });
      await controller.apply(held('ruby'));
      void controller.press(pointer);
      await controller.release();
      expect(enable).not.toHaveBeenCalled();
    });

    it('turning the switch off while Alt is held leaves the method on for good', async () => {
      const { page, controller } = setUp();
      await controller.apply(held('ruby'));
      await controller.press(pointer);
      void controller.apply(settings('ruby'));
      await controller.release(); // sent when the key listeners stop
      expect([...page]).toEqual(['ruby']);
    });

    it('a failed prepare() is only a warning; the next press still tries', async () => {
      const { page, logger, controller } = setUp({ prepare: () => Promise.reject(new Error('no network')) });
      await controller.apply(held('ruby'));
      await sleep(1);
      expect(logger.warn).toHaveBeenCalledOnce();
      await controller.press(pointer);
      expect(page.size).toBe(1);
    });
  });
});
