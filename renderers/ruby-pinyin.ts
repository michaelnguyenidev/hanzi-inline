import { createRubyRenderer, type Annotate } from '../core/ruby-renderer';

// Method B1: pinyin over each Han character. All the work is in core/ruby-renderer.ts.
export const pinyinOf: Annotate = (r) => r.pinyin;

export const rubyPinyin = createRubyRenderer('ruby-pinyin', pinyinOf);
