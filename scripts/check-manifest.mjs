// The built manifest may ask for `storage` and nothing else, the only host match is the content script's,
// and the only web-accessible files are the font chunks, the clerical-script font and the reading core `reading.js` (each
// font's license ships next to it but is not exposed). The clerical-script font must be the Ministry's file, byte for
// byte. The content script must not bundle the reading core: it runs on every page, and the core is loaded only when a method needs it (core/reading-loader.ts). Run after `pnpm build`.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

const OUT = '.output/chrome-mv3';
const FONT_DIR = 'fonts/bpmf-huninn';
const LISHU_DIR = 'fonts/tw-moe-li';
const LISHU_FILE = `${LISHU_DIR}/TW-MOE-Li.ttf`;
// TW-MOE-Li 3.00 as the Ministry publishes it; its license (CC BY-ND) allows no change, so no subset and no woff2.
const LISHU_SHA256 = 'f0ba5eda31727ad89cc0b1f6b9a7dfda02f061fa101c18548b6f8ea0145c108b';
const LISHU_CREDIT = '中華民國教育部';
const READING_FILE = 'reading.js';
const CONTENT_FILE = 'content-scripts/content.js';
// The content script is about 106 KB without the reading core and about 1.1 MB with it; the core alone is
// about 1 MB. A content script over this budget has the core (or something as large) bundled back in.
const CONTENT_BUDGET = 150_000;
// Far below the real core; a reading.js under this is not the core.
const READING_MIN = 300_000;
// Gzipped: 269,851 bytes before the Taiwan zhuyin data, which may add 150,000 (#14).
const READING_GZIP_BUDGET = 269_851 + 150_000;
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
  JSON.stringify(war[0].resources) === JSON.stringify([`${FONT_DIR}/*.woff2`, LISHU_FILE, READING_FILE]) &&
  JSON.stringify(war[0].matches) === JSON.stringify(['<all_urls>']) &&
  Object.keys(war[0]).every((k) => ['resources', 'matches'].includes(k));
if (!warOk) errors.push(`web_accessible_resources must be exactly the font chunks, ${LISHU_FILE} and ${READING_FILE}, got ${JSON.stringify(war)}`);

const contentBytes = existsSync(`${OUT}/${CONTENT_FILE}`) ? statSync(`${OUT}/${CONTENT_FILE}`).size : 0;
if (contentBytes === 0) errors.push(`${CONTENT_FILE} is missing`);
if (contentBytes > CONTENT_BUDGET) {
  errors.push(`${CONTENT_FILE} is ${contentBytes} bytes, over the ${CONTENT_BUDGET} budget: is the reading core bundled into it? (import it only through core/reading-loader.ts)`);
}
const readingBytes = existsSync(`${OUT}/${READING_FILE}`) ? statSync(`${OUT}/${READING_FILE}`).size : 0;
if (readingBytes < READING_MIN) errors.push(`${READING_FILE} is ${readingBytes} bytes: the reading core is missing from the package`);
const readingGzip = readingBytes > 0 ? gzipSync(readFileSync(`${OUT}/${READING_FILE}`)).length : 0;
if (readingGzip > READING_GZIP_BUDGET) {
  errors.push(`${READING_FILE} is ${readingGzip} bytes gzipped, over the ${READING_GZIP_BUDGET} budget: did the generated reading data grow?`);
}

const fontFiles = existsSync(`${OUT}/${FONT_DIR}`) ? readdirSync(`${OUT}/${FONT_DIR}`) : [];
const chunks = fontFiles.filter((f) => f.endsWith('.woff2'));
const stray = fontFiles.filter((f) => !f.endsWith('.woff2') && f !== 'LICENSE.txt');
if (chunks.length === 0) errors.push(`no font chunks in ${FONT_DIR}`);
if (stray.length > 0) errors.push(`unexpected files in ${FONT_DIR}: ${stray.join(', ')}`);
if (!fontFiles.includes('LICENSE.txt')) errors.push(`${FONT_DIR}/LICENSE.txt (the OFL text) is missing`);

const lishuFiles = existsSync(`${OUT}/${LISHU_DIR}`) ? readdirSync(`${OUT}/${LISHU_DIR}`).sort() : [];
if (JSON.stringify(lishuFiles) !== JSON.stringify(['LICENSE.txt', 'TW-MOE-Li.ttf'])) {
  errors.push(`${LISHU_DIR} must hold exactly TW-MOE-Li.ttf and LICENSE.txt, got ${JSON.stringify(lishuFiles)}`);
} else {
  const sha256 = createHash('sha256').update(readFileSync(`${OUT}/${LISHU_FILE}`)).digest('hex');
  if (sha256 !== LISHU_SHA256) errors.push(`${LISHU_FILE} is not the Ministry's file: SHA-256 ${sha256}`);
  for (const file of [`${OUT}/${LISHU_DIR}/LICENSE.txt`, 'THIRD_PARTY_NOTICES.md']) {
    const text = readFileSync(file, 'utf8');
    if (!text.includes(LISHU_CREDIT) || !text.includes('BY-ND 3.0')) errors.push(`${file} must credit ${LISHU_CREDIT} and name CC BY-ND 3.0`);
  }
}

if (errors.length > 0) {
  console.error(errors.map((e) => `check-manifest: ${e}`).join('\n'));
  process.exit(1);
}
console.log(
  `check-manifest: ok (permissions: storage; 1 content script, ${contentBytes} bytes; ` +
    `web-accessible: ${chunks.length} font chunks + ${LISHU_FILE} + ${READING_FILE}, ${readingBytes} bytes, ${readingGzip} gzipped)`,
);
