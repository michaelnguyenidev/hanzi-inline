// The built manifest may ask for `storage` and nothing else, the only host match is the content script's,
// and the only web-accessible files are the fonts, their chunk lists and the reading core `reading.js`. The fonts in the
// package are exactly those of `fonts/registry.ts`, each with its license next to it (not exposed) and a row in the table of
// THIRD_PARTY_NOTICES.md; a font or license file with a SHA-256 in the registry is that file, byte for byte. The content script must not
// bundle the reading core or a chunk list: it runs on every page, and those are loaded only when a method needs them
// (core/reading-loader.ts, core/font-set.ts), and none of the popup's words (entrypoints/popup/text.ts). The manifest has
// the four icons, each a PNG of its size in the package; its name, description and toolbar title are Chrome's messages,
// in Vietnamese and English (English for any other language), with the former name in no file of the package.
// Run after `pnpm build`.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { TEXT } from '../entrypoints/popup/text.ts';
import { FONTS } from '../fonts/registry.ts';

const OUT = '.output/chrome-mv3';
const NOTICES = 'THIRD_PARTY_NOTICES.md';
// What the manifest says, and Chrome reads from `_locales/<language>/messages.json`.
const NAME = '__MSG_extName__';
const DESCRIPTION = '__MSG_extDescription__';
const LOCALES = ['vi', 'en'];
const DEFAULT_LOCALE = 'en';
const DESCRIPTION_LIMIT = 132; // the Web Store's
// Popup words this long are no label that the content script could hold by itself ("Hán Việt" in the tooltip box).
const WORDS_MIN = 12;
const FORMER_NAME = 'Phiên âm chữ Hán';
const ICON_SIZES = [16, 32, 48, 128];
const PNG_SIGNATURE = '89504e470d0a1a0a';
// 教育部隸書 may be passed along only as it is, with credit to the Ministry, under its own license.
const LISHU_CREDIT = ['中華民國教育部', 'BY-ND 3.0'];
const READING_FILE = 'reading.js';
const CONTENT_FILE = 'content-scripts/content.js';
// The content script is about 36 KB. The reading core would add about 1 MB, and the chunk list of one font about 85 KB:
// a content script over this budget has one of them (or something as large) bundled in.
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
  JSON.stringify(war[0].resources) === JSON.stringify(['fonts/*.woff2', 'fonts/*.ttf', 'fonts/*.json', READING_FILE]) &&
  JSON.stringify(war[0].matches) === JSON.stringify(['<all_urls>']) &&
  Object.keys(war[0]).every((k) => ['resources', 'matches'].includes(k));
if (!warOk) errors.push(`web_accessible_resources must be exactly the fonts, their chunk lists and ${READING_FILE}, got ${JSON.stringify(war)}`);

const contentBytes = existsSync(`${OUT}/${CONTENT_FILE}`) ? statSync(`${OUT}/${CONTENT_FILE}`).size : 0;
if (contentBytes === 0) errors.push(`${CONTENT_FILE} is missing`);
if (contentBytes > CONTENT_BUDGET) {
  errors.push(`${CONTENT_FILE} is ${contentBytes} bytes, over the ${CONTENT_BUDGET} budget: is the reading core or a font's chunk list bundled into it? (core/reading-loader.ts, core/font-set.ts)`);
}
const readingBytes = existsSync(`${OUT}/${READING_FILE}`) ? statSync(`${OUT}/${READING_FILE}`).size : 0;
if (readingBytes < READING_MIN) errors.push(`${READING_FILE} is ${readingBytes} bytes: the reading core is missing from the package`);
const readingGzip = readingBytes > 0 ? gzipSync(readFileSync(`${OUT}/${READING_FILE}`)).length : 0;
if (readingGzip > READING_GZIP_BUDGET) {
  errors.push(`${READING_FILE} is ${readingGzip} bytes gzipped, over the ${READING_GZIP_BUDGET} budget: did the generated reading data grow?`);
}

const list = (dir) => (existsSync(dir) ? readdirSync(dir).sort() : []);
const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const notices = readFileSync(NOTICES, 'utf8');
const packaged = list(`${OUT}/fonts`);
if (!same(packaged, FONTS.map(({ id }) => id))) {
  const extra = packaged.filter((id) => !FONTS.some((f) => f.id === id));
  const missing = FONTS.map(({ id }) => id).filter((id) => !packaged.includes(id));
  errors.push(`the package does not have the fonts of fonts/registry.ts: extra [${extra}], missing [${missing}]`);
}
let fontFiles = 0;
for (const { id, label, source } of FONTS.filter((f) => packaged.includes(f.id))) {
  const dir = `${OUT}/fonts/${id}`;
  const files = list(dir);
  // What the content script will ask for is what is there, and nothing more is.
  const chunks = files.includes('chunks.json') ? JSON.parse(readFileSync(`${dir}/chunks.json`, 'utf8')) : [];
  if (chunks.length === 0) errors.push(`${label}: no font file listed in fonts/${id}/chunks.json`);
  if (!same(files, [...chunks.map(({ file }) => file), 'LICENSE.txt', 'chunks.json'])) {
    errors.push(`${label}: fonts/${id} must hold the files in its chunks.json, that list and LICENSE.txt, got ${files.length} files`);
  }
  fontFiles += chunks.length;
  const license = files.includes('LICENSE.txt') ? readFileSync(`${dir}/LICENSE.txt`, 'utf8') : '';
  if (!/license/i.test(license)) errors.push(`${label}: fonts/${id}/LICENSE.txt is missing, or is no license`);
  if (!notices.includes(`\n| ${label} |`)) errors.push(`${label}: no row for it in the table of fonts in ${NOTICES}`);
  const sha256 = 'file' in source ? source.file.sha256 : undefined;
  if (sha256) {
    const file = path.posix.basename(source.file.from);
    const got = files.includes(file) ? createHash('sha256').update(readFileSync(`${dir}/${file}`)).digest('hex') : 'none';
    if (got !== sha256) errors.push(`${label}: fonts/${id}/${file} is not the file named in fonts/registry.ts: SHA-256 ${got}`);
  }
  const licenseSha256 = 'file' in source ? source.license.sha256 : undefined;
  if (licenseSha256 && createHash('sha256').update(license).digest('hex') !== licenseSha256) {
    errors.push(`${label}: fonts/${id}/LICENSE.txt is not the license named in fonts/registry.ts`);
  }
  if (id === 'lishu') {
    for (const words of LISHU_CREDIT) {
      if (!license.includes(words)) errors.push(`${label}: its LICENSE.txt must say ${words}`);
      if (!notices.includes(words)) errors.push(`${label}: ${NOTICES} must say ${words}`);
    }
  }
}

for (const size of ICON_SIZES) {
  const file = manifest.icons?.[size];
  if (!file || !existsSync(`${OUT}/${file}`)) {
    errors.push(`icons["${size}"] must name a file in the package, got ${JSON.stringify(file)}`);
    continue;
  }
  // A PNG opens with its signature, then the IHDR chunk: width at byte 16, height at byte 20.
  const png = readFileSync(`${OUT}/${file}`);
  if (png.length < 24 || png.toString('hex', 0, 8) !== PNG_SIGNATURE) errors.push(`${file} is not a PNG`);
  else if (png.readUInt32BE(16) !== size || png.readUInt32BE(20) !== size) {
    errors.push(`${file} must be ${size}x${size}, is ${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`);
  }
}

const says = { name: [manifest.name, NAME], description: [manifest.description, DESCRIPTION], default_locale: [manifest.default_locale, DEFAULT_LOCALE] };
says['action.default_title'] = [manifest.action?.default_title, NAME];
for (const [key, [got, wanted]] of Object.entries(says)) {
  if (got !== wanted) errors.push(`${key} must be "${wanted}", got ${JSON.stringify(got)}`);
}
const locales = list(`${OUT}/_locales`);
if (!same(locales, LOCALES)) errors.push(`_locales must hold exactly [${LOCALES}], got [${locales}]`);
for (const language of LOCALES.filter((l) => locales.includes(l))) {
  const file = `_locales/${language}/messages.json`;
  const { extName, extDescription } = JSON.parse(readFileSync(`${OUT}/${file}`, 'utf8'));
  if (extName?.message !== TEXT[language].name) {
    errors.push(`${file}: extName must be the popup's name "${TEXT[language].name}", got ${JSON.stringify(extName?.message)}`);
  }
  const length = extDescription?.message?.length ?? 0;
  if (length === 0 || length > DESCRIPTION_LIMIT) errors.push(`${file}: extDescription must have 1 to ${DESCRIPTION_LIMIT} characters, has ${length}`);
}

// The content script runs on every page: the popup's table must not be in it. The popup's own bundle must hold the same
// words as written, else this check would not see them in the content script either (a build that escapes them).
const strings = (value) => (typeof value === 'string' ? [value] : Object.values(value).flatMap(strings));
const popupScript = list(`${OUT}/chunks`)
  .filter((file) => file.startsWith('popup-') && file.endsWith('.js'))
  .map((file) => readFileSync(`${OUT}/chunks/${file}`, 'utf8'))
  .join('');
const content = contentBytes > 0 ? readFileSync(`${OUT}/${CONTENT_FILE}`, 'utf8') : '';
const popupWords = [...new Set(strings(TEXT).filter((words) => words.length >= WORDS_MIN))];
const unseen = popupWords.filter((words) => !popupScript.includes(words));
if (unseen.length > 0) errors.push(`the popup's script does not hold "${unseen[0]}" as written (${unseen.length} such): the check of ${CONTENT_FILE} cannot work`);
const leaked = popupWords.filter((words) => content.includes(words));
if (leaked.length > 0) errors.push(`${CONTENT_FILE} holds the popup's words ("${leaked[0]}", ${leaked.length} such): does it import entrypoints/popup/text.ts?`);
for (const file of readdirSync(OUT, { recursive: true })) {
  const full = path.join(OUT, file);
  if (statSync(full).isFile() && readFileSync(full).includes(FORMER_NAME)) errors.push(`${file} still says "${FORMER_NAME}"`);
}

if (errors.length > 0) {
  console.error(errors.map((e) => `check-manifest: ${e}`).join('\n'));
  process.exit(1);
}
console.log(
  `check-manifest: ok (permissions: storage; 1 content script, ${contentBytes} bytes; ` +
    `web-accessible: ${FONTS.length} fonts in ${fontFiles} files + ${READING_FILE}, ${readingBytes} bytes, ${readingGzip} gzipped)`,
);
