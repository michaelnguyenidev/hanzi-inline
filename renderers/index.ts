import type { Renderer } from '../core/renderer';
import type { MethodId } from '../utils/settings';
import { createDummy } from './dummy';
import { font } from './font';
import { tooltip } from './tooltip';
import { rubyPinyin } from './ruby-pinyin';

// Record<...> forces every id in METHOD_OPTIONS to have a renderer: forget one and the build fails.
export const RENDERERS: Record<Exclude<MethodId, 'off'>, Renderer> = {
  font,
  tooltip,
  'ruby-pinyin': rubyPinyin,
  'dummy-a': createDummy('dummy-a', '#2563eb'),
  'dummy-b': createDummy('dummy-b', '#dc2626'),
};
