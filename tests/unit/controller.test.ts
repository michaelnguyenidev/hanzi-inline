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
      'dummy-a': slowRenderer('dummy-a', page, state),
      'dummy-b': slowRenderer('dummy-b', page, state),
    };
    const logger = silentLogger();
    const controller = new Controller({ renderers, logger, countLeftovers: () => page.size });

    const sequence: MethodId[] = [
      'dummy-a', 'dummy-b', 'off', 'dummy-a', 'dummy-b',
      'dummy-a', 'off', 'dummy-b', 'dummy-a', 'dummy-b',
    ];
    // Fire all 10 without awaiting between them, like a fast double-click.
    await Promise.all(sequence.map((m) => controller.apply(settings(m))));

    expect(state.maxRunning).toBe(1);
    expect([...page]).toEqual(['dummy-b']);
    expect(logger.warn).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('switching to off leaves nothing behind', async () => {
    const page = new Set<string>();
    const state = { running: 0, maxRunning: 0 };
    const controller = new Controller({
      renderers: { 'dummy-a': slowRenderer('dummy-a', page, state) },
      logger: silentLogger(),
    });
    await controller.apply(settings('dummy-a'));
    expect(page.size).toBe(1);
    await controller.apply(settings('off'));
    expect(page.size).toBe(0);
  });

  it('warns when disable() leaves marked elements behind', async () => {
    const logger = silentLogger();
    const leaky: Renderer = { id: 'dummy-a', enable: () => {}, disable: () => {} };
    const controller = new Controller({
      renderers: { 'dummy-a': leaky },
      logger,
      countLeftovers: () => 2,
    });
    await controller.apply(settings('dummy-a'));
    await controller.apply(settings('off'));
    expect(logger.warn).toHaveBeenCalledOnce();
  });

  it('AC10: enable() throwing calls disable(), keeps the page clean and later switches still run', async () => {
    const page = new Set<string>();
    const state = { running: 0, maxRunning: 0 };
    const broken: Renderer = {
      id: 'dummy-a',
      enable() {
        page.add('dummy-a'); // half-done work
        throw new Error('boom');
      },
      disable: vi.fn(() => {
        page.delete('dummy-a');
      }),
    };
    const logger = silentLogger();
    const controller = new Controller({
      renderers: { 'dummy-a': broken, 'dummy-b': slowRenderer('dummy-b', page, state) },
      logger,
    });

    await controller.apply(settings('dummy-a'));
    expect(broken.disable).toHaveBeenCalledOnce();
    expect(page.size).toBe(0);
    expect(logger.error).toHaveBeenCalledOnce();

    await controller.apply(settings('dummy-b'));
    expect([...page]).toEqual(['dummy-b']);
  });

  it('AC9: an id with no renderer is treated as off, without error', async () => {
    const logger = silentLogger();
    const controller = new Controller({ renderers: {}, logger });
    await controller.apply(settings('dummy-a'));
    expect(logger.error).not.toHaveBeenCalled();
  });
});
