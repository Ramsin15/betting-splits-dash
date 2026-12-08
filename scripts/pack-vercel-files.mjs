#!/usr/bin/env node
/**
 * Pack the exact production file set for betting-splits-dash.
 *
 * Upload paths MUST be project-root relative: "index.html", "data/splits.json", …
 * Never "src/index.html" or "src/src/index.html".
 *
 * Vercel’s deployment file tree lists uploaded source under a single "src/"
 * prefix, so a correct pack appears as src/index.html. If the tree shows
 * src/src/ or src/src/src/, the pack (or the create_deployment call) added
 * its own src/ prefix and "/" will 404 — roll back and redeploy.
 *
 * Do not copy paths from list_deployment_files; strip a leading "src/" first.
 * Do not reuse stale /tmp pack scripts that map files to src/….
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = [
  'index.html',
  'app.js',
  'style.css',
  'vercel.json',
  'robots.txt',
  'site.webmanifest',
  'data/splits.json',
  'data/stadiums.json',
  'api/schedule.js',
  'favicon.svg',
  'favicon-16.png',
  'favicon-32.png',
  'favicon.png',
  'favicon.ico',
  'apple-touch-icon.png',
];

const BIN_EXT = new Set(['.png', '.ico']);
const forbidden = /(?:^|\/)src(?:\/|$)|^(?:dist|build)\//;

function assertRootPath(file) {
  const norm = file.replace(/\\/g, '/').replace(/^\.\//, '');
  if (path.isAbsolute(norm) || norm.includes('..') || forbidden.test(norm) || norm.startsWith('src/')) {
    throw new Error('Refusing non-root deploy path: ' + file);
  }
  return norm;
}

const out = [];
const uploaded = [];
const inlined = [];
for (const file of FILES) {
  const rel = assertRootPath(file);
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) throw new Error('Missing required file: ' + rel);
  const buf = fs.readFileSync(full);
  const sha = crypto.createHash('sha1').update(buf).digest('hex');
  const size = buf.length;
  const ext = path.extname(rel).toLowerCase();
  const encoding = BIN_EXT.has(ext) ? 'base64' : 'utf-8';
  out.push({ file: rel, sha, size });
  uploaded.push({ file: rel, sha, size });
  inlined.push({
    file: rel,
    encoding,
    data: encoding === 'base64' ? buf.toString('base64') : buf.toString('utf8'),
  });
  console.log(String(size).padStart(8), sha, rel);
}

if (!out.some((f) => f.file === 'index.html')) {
  throw new Error('Pack is missing index.html at the project root');
}
if (out.some((f) => f.file.includes('src/'))) {
  throw new Error('Pack contains a src/ prefix; aborting');
}

const dest = process.argv[2] || '/tmp/vercel-root-files.json';
fs.writeFileSync(dest, JSON.stringify(out, null, 2));
const uploadedDest = dest.replace(/\.json$/, '-uploaded.json');
const inlinedDest = dest.replace(/\.json$/, '-inlined.json');
fs.writeFileSync(uploadedDest, JSON.stringify(uploaded, null, 2));
fs.writeFileSync(inlinedDest, JSON.stringify(inlined));
console.log('packed', out.length, 'files ->', dest);
console.log('uploaded refs ->', uploadedDest);
console.log('inlined payload ->', inlinedDest);
console.log('IMPORTANT: pass these exact paths to create_deployment.');
console.log('Vercel will display them as src/<path>. Do not prepend src/.');
console.log('Do not pass projectSettings (that re-enabled Vercel Authentication).');
