import type { Renderer } from '../core/renderer';
import type { MethodId } from '../utils/settings';
import { font } from './font';
import { ruby } from './ruby';
import { tooltip } from './tooltip';

// Record<...> forces every id in METHOD_OPTIONS to have a renderer: forget one and the build fails.
export const RENDERERS: Record<Exclude<MethodId, 'off'>, Renderer> = { font, ruby, tooltip };
