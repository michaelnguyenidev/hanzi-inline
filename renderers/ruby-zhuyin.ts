import { createRubyRenderer } from '../core/ruby-renderer';

// Method B2: zhuyin over each Han character (the same walker as B1; only the annotation differs).
export const rubyZhuyin = createRubyRenderer('ruby-zhuyin', (r) => r.zhuyin);
