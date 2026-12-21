import type { Renderer } from '../core/renderer';
import type { MethodId } from '../utils/settings';
import { createDummy } from './dummy';
import { font } from './font';
import { tooltip } from './tooltip';
import { rubyHanViet } from './ruby-hanviet';
import { rubyPinyin } from './ruby-pinyin';
import { rubyZhuyin } from './ruby-zhuyin';

// Record<...> forces every id in METHOD_OPTIONS to have a renderer: forget one and the build fails.
export const RENDERERS: Record<Exclude<MethodId, 'off'>, Renderer> = {
  font,
  tooltip,
  'ruby-pinyin': rubyPinyin,
  'ruby-zhuyin': rubyZhuyin,
  'ruby-hanviet': rubyHanViet,
  'dummy-a': createDummy('dummy-a', '#2563eb'),
  'dummy-b': createDummy('dummy-b', '#dc2626'),
};
