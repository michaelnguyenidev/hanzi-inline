// Puts the fonts that are not on npm (`fonts/registry.ts`, sources with an https address) into the git-ignored
// `.cache/fonts/`, each checked by its SHA-256. A file that is already there and right is not fetched again. Runs before
// every build (package.json); on a wrong hash or no network it stops the build.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { FONTS } from '../fonts/registry.ts';
import { isRemote, localPath } from './font-files.ts';

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function fetchFile(file) {
  const target = localPath(file);
  if (existsSync(target) && sha256(readFileSync(target)) === file.sha256) return;
  const response = await fetch(file.from);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  const got = sha256(bytes);
  if (got !== file.sha256) throw new Error(`its SHA-256 is ${got}, and fonts/registry.ts says ${file.sha256}`);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(`${target}.part`, bytes); // a stopped write must not look like a finished file
  renameSync(`${target}.part`, target);
  console.log(`fetch-fonts: ${path.basename(file.from)}, ${(bytes.length / 1e6).toFixed(1)} MB`);
}

const files = FONTS.flatMap(({ source }) => ('npm' in source ? [] : [source.file, source.license])).filter(isRemote);
for (const file of files) {
  try {
    await fetchFile(file);
  } catch (error) {
    console.error(`fetch-fonts: could not get ${file.from}: ${error.cause?.message ?? error.message}`);
    console.error(`To go on without the network, put the right file at ${localPath(file)}, or drop the font from fonts/registry.ts.`);
    process.exit(1);
  }
}
