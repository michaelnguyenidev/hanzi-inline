import { createRubyRenderer, segments as walkerSegments, type Annotate, type Segment } from '../core/ruby-renderer';

// Method B1: pinyin over each Han character. All the work is in core/ruby-renderer.ts.
export const pinyinOf: Annotate = (r) => r.pinyin;

/** Plain runs and Han characters with their pinyin (`annotation`). */
export function segments(text: string): Segment[] {
  return walkerSegments(text, pinyinOf);
}

export const rubyPinyin = createRubyRenderer('ruby-pinyin', pinyinOf);
