import { lookup } from '../core/reading';
import { READING_GLOBAL, type ReadingApi } from '../core/reading-loader';

// The reading core as its own file (`/reading.js`), loaded by core/reading-loader.ts only when a method needs it.
// Listed in web_accessible_resources so the content script may import it; it holds no secret and makes no request.
export default defineUnlistedScript(() => {
  const api: ReadingApi = { lookup };
  (globalThis as Record<string, unknown>)[READING_GLOBAL] = api;
});
