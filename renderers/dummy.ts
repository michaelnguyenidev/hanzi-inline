import type { Settings } from '../utils/settings';
import { MARKER_ATTR, type Renderer } from '../core/renderer';

export function createDummy(id: Renderer['id'], color: string): Renderer {
  let added: HTMLElement[] = [];

  return {
    id,
    enable(settings: Settings) {
      const style = document.createElement('style');
      style.setAttribute(MARKER_ATTR, id);
      style.textContent = `html { outline: 4px solid ${color} !important; outline-offset: -4px; }`;

      const types = [
        settings.showPinyin && 'pinyin',
        settings.showZhuyin && 'zhuyin',
        settings.showHanViet && 'Hán Việt',
      ].filter(Boolean);

      const badge = document.createElement('div');
      badge.setAttribute(MARKER_ATTR, id);
      badge.textContent = `${id}: ${types.join(', ') || 'không có phiên âm'}`;
      badge.style.cssText =
        'position:fixed;right:12px;bottom:12px;z-index:2147483647;' +
        `padding:4px 8px;font:12px sans-serif;color:#fff;background:${color};border-radius:4px;`;

      document.documentElement.append(style, badge);
      added = [style, badge];
    },
    disable() {
      added.forEach((el) => el.remove());
      added = [];
    },
  };
}
