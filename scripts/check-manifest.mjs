// The built manifest may ask for `storage` and nothing else, the only host match is the content script's,
// and the only web-accessible files are the font chunks (the OFL license ships next to them but is not exposed).
// Run after `pnpm build`.
import { existsSync, readFileSync, readdirSync } from 'node:fs';

const OUT = '.output/chrome-mv3';
const FONT_DIR = 'fonts/bpmf-huninn';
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
  JSON.stringify(war[0].resources) === JSON.stringify([`${FONT_DIR}/*.woff2`]) &&
  JSON.stringify(war[0].matches) === JSON.stringify(['<all_urls>']) &&
  Object.keys(war[0]).every((k) => ['resources', 'matches'].includes(k));
if (!warOk) errors.push(`web_accessible_resources must be exactly the font chunks, got ${JSON.stringify(war)}`);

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
console.log(`check-manifest: ok (permissions: storage; 1 content script; web-accessible: ${chunks.length} font chunks)`);
