import { createRubyRenderer } from '../core/ruby-renderer';

// Method B3: the first (default) Han Viet reading over each Han character; characters with no reading stay plain.
export const rubyHanViet = createRubyRenderer('ruby-hanviet', (r) => r.hanViet[0] ?? null);
