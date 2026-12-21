// The built manifest may ask for `storage` and nothing else, the only host match is the content script's,
// and the only web-accessible files are the font chunks and the reading core `reading.js` (the OFL license ships
// next to the chunks but is not exposed). The content script must not bundle the reading core: it runs on every
// page, and the core is loaded only when a method needs it (core/reading-loader.ts). Run after `pnpm build`.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';

const OUT = '.output/chrome-mv3';
const FONT_DIR = 'fonts/bpmf-huninn';
const READING_FILE = 'reading.js';
const CONTENT_FILE = 'content-scripts/content.js';
// The content script is about 106 KB without the reading core and about 680 KB with it; the core alone is
// about 580 KB. A content script over this budget has the core (or something as large) bundled back in.
const CONTENT_BUDGET = 150_000;
// Far below the real core; a reading.js under this is not the core.
const READING_MIN = 300_000;
const manifest = JSON.parse(readFileSync(`${OUT}/manifest.json`, 'utf8'));
const errors = [];

const permissions = manifest.permissions ?? [];
if (permissions.length !== 1 || permissions[0] !== 'storage') {
  errors.push(`permissions must be exactly ["storage"], got ${JSON.stringify(permissions)}`);
}
for (const key of ['host_permissions', 'optional_permissions', 'optional_host_permissions', 'externally_connectable', 'background']) {
  if (manifest[key] !== undefined) errors.push(`unexpected manifest key: ${key}`);
}
const scripts = manifest.content_scripts ?? [];
if (scripts.length !== 1) errors.push(`expected exactly 1 content script, got ${scripts.length}`);

const war = manifest.web_accessible_resources ?? [];
const warOk =
  war.length === 1 &&
  JSON.stringify(war[0].resources) === JSON.stringify([`${FONT_DIR}/*.woff2`, READING_FILE]) &&
  JSON.stringify(war[0].matches) === JSON.stringify(['<all_urls>']) &&
  Object.keys(war[0]).every((k) => ['resources', 'matches'].includes(k));
if (!warOk) errors.push(`web_accessible_resources must be exactly the font chunks and ${READING_FILE}, got ${JSON.stringify(war)}`);

const contentBytes = existsSync(`${OUT}/${CONTENT_FILE}`) ? statSync(`${OUT}/${CONTENT_FILE}`).size : 0;
if (contentBytes === 0) errors.push(`${CONTENT_FILE} is missing`);
if (contentBytes > CONTENT_BUDGET) {
  errors.push(`${CONTENT_FILE} is ${contentBytes} bytes, over the ${CONTENT_BUDGET} budget: is the reading core bundled into it? (import it only through core/reading-loader.ts)`);
}
const readingBytes = existsSync(`${OUT}/${READING_FILE}`) ? statSync(`${OUT}/${READING_FILE}`).size : 0;
if (readingBytes < READING_MIN) errors.push(`${READING_FILE} is ${readingBytes} bytes: the reading core is missing from the package`);

const fontFiles = existsSync(`${OUT}/${FONT_DIR}`) ? readdirSync(`${OUT}/${FONT_DIR}`) : [];
const chunks = fontFiles.filter((f) => f.endsWith('.woff2'));
const stray = fontFiles.filter((f) => !f.endsWith('.woff2') && f !== 'LICENSE.txt');
if (chunks.length === 0) errors.push(`no font chunks in ${FONT_DIR}`);
if (stray.length > 0) errors.push(`unexpected files in ${FONT_DIR}: ${stray.join(', ')}`);
if (!fontFiles.includes('LICENSE.txt')) errors.push(`${FONT_DIR}/LICENSE.txt (the OFL text) is missing`);

if (errors.length > 0) {
  console.error(errors.map((e) => `check-manifest: ${e}`).join('\n'));
  process.exit(1);
}
console.log(
  `check-manifest: ok (permissions: storage; 1 content script, ${contentBytes} bytes; ` +
    `web-accessible: ${chunks.length} font chunks + ${READING_FILE}, ${readingBytes} bytes)`,
);
