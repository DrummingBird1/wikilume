// `npm run check-store`: pre-publication gate for the Chrome Web Store. Not part of `npm run verify` (it is expected to fail until the
// owner fills in the placeholders). Checks image sizes, listing limits, the zip contents and leftover [[PLACEHOLDERS]].
'use strict';
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'extension', 'manifest.json'), 'utf8'));
const problems = [];
const ok = [];
const fail = (m) => problems.push(m);

function pngSize(rel) {
  const f = path.join(root, rel);
  if (!fs.existsSync(f)) return null;
  const b = fs.readFileSync(f);
  if (b.readUInt32BE(0) !== 0x89504e47) return null;
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), alpha: (b[25] & 4) !== 0 || b[25] === 3 };
}
function expectSize(rel, w, h) {
  const s = pngSize(rel);
  if (!s) return fail(`${rel}: missing or not a PNG`);
  if (s.w !== w || s.h !== h) return fail(`${rel}: is ${s.w}x${s.h}, must be ${w}x${h}`);
  ok.push(rel);
}

// images
expectSize('extension/icons/icon128.png', 128, 128);
expectSize('store-assets/edge-logo-300x300.png', 300, 300);
const SHOTS = ['1-reader', '2-dark', '3-table', '4-key-points', '5-library'];
const credits = fs.existsSync(path.join(root, 'store-assets/screenshots/CREDITS.md')) ? fs.readFileSync(path.join(root, 'store-assets/screenshots/CREDITS.md'), 'utf8') : '';

// text limits
// name and short description are localized (_locales); the store limits apply to every language
const LISTING_LANGS = [['en', 'en'], ['he', 'he'], ['es', 'es'], ['fr', 'fr'], ['de', 'de'], ['pt-BR', 'pt_BR'], ['ru', 'ru'], ['ja', 'ja']];
for (const [code, folder] of LISTING_LANGS) {
  let msgs = null;
  try {
    msgs = JSON.parse(fs.readFileSync(path.join(root, 'extension', '_locales', folder, 'messages.json'), 'utf8'));
  } catch (e) {
    fail(`_locales/${folder}/messages.json is missing or invalid`);
    continue;
  }
  // R-AI-37: every listing language has its own full set of pictures (screenshots, small tile, marquee)
  expectSize(`store-assets/promo/${code}/promo-small-440x280.png`, 440, 280);
  expectSize(`store-assets/promo/${code}/promo-marquee-1400x560.png`, 1400, 560);
  for (const n of SHOTS) {
    expectSize(`store-assets/screenshots/${code}/${n}.png`, 1280, 800);
    if (!credits.includes(`${code}/${n}.png`)) fail(`store-assets/screenshots/CREDITS.md: no line for ${code}/${n}.png`);
  }
  const name = msgs.extName && msgs.extName.message;
  const desc = msgs.extDescription && msgs.extDescription.message;
  if (!name || name.length > 75) fail(`${folder}: name missing or longer than 75 characters`);
  if (!desc || desc.length > 132) fail(`${folder}: short description missing or longer than 132 characters`);
  // the iron rule (AGENTS.md): one listing per language, in step with the manifest strings and the permission list
  const lf = `store-assets/listing.${code}.md`;
  if (!fs.existsSync(path.join(root, lf))) {
    fail(`${lf} is missing (store listings must exist in all 8 languages)`);
    continue;
  }
  const notes = fs.readFileSync(path.join(root, lf), 'utf8');
  if (desc && !notes.includes(desc)) fail(`${lf}: short description differs from _locales/${folder}/messages.json`);
  ok.push(lf);
  // the detailed description is its own plain-text file, so it can be pasted whole into the dashboard
  const df = `store-assets/descriptions/${code}.txt`;
  if (!fs.existsSync(path.join(root, df))) {
    fail(`${df} is missing (the detailed description of each language lives in its own file)`);
    continue;
  }
  const text = fs.readFileSync(path.join(root, df), 'utf8');
  if (!/storage/.test(text)) fail(`${df}: does not mention the "storage" permission`);
  if (!/CC BY-SA 4\.0/.test(text)) fail(`${df}: lacks the CC BY-SA 4.0 notice`);
  if (/^#|`/.test(text)) fail(`${df}: contains Markdown (headings or backticks); the store shows plain text`);
  if (text.length > 16000) fail(`${df}: longer than the store's 16,000 characters`);
  ok.push(df);
}
if (manifest.default_locale !== 'en') fail('default_locale must be en');
if (JSON.stringify(manifest.permissions) !== '["storage"]') fail('permissions changed: update store-assets/listing.en.md justification and the privacy policy first');
if (manifest.host_permissions && manifest.host_permissions.length) fail('host_permissions present: needs a written justification in store-assets/listing.en.md');
if (manifest.version !== JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version) fail('manifest and package versions differ');

// every interface language in _locales is a listing language with its pictures
for (const folder of fs.readdirSync(path.join(root, 'extension', '_locales'))) {
  if (!LISTING_LANGS.some(([, f]) => f === folder)) fail(`_locales/${folder} has no listing language and no pictures in check-store.js`);
}

// R-AI-38 and R-AI-40: dist/ holds only the current packages, one folder per browser; older ones belong in archive/<version>/
const BROWSERS = ['chrome', 'edge', 'firefox'];
if (fs.existsSync(path.join(root, 'dist'))) {
  for (const e of fs.readdirSync(path.join(root, 'dist'), { withFileTypes: true })) {
    if (!e.isDirectory() || !BROWSERS.includes(e.name)) { fail(`dist/${e.name}: dist/ holds only the folders ${BROWSERS.join(', ')}`); continue; }
    for (const f of fs.readdirSync(path.join(root, 'dist', e.name))) {
      if (f !== `wikilume-${manifest.version}-${e.name}.zip`) fail(`dist/${e.name}/${f} is not the ${manifest.version} package: move it to archive/<version>/`);
    }
  }
}
for (const b of BROWSERS) if (!fs.existsSync(path.join(root, 'dist', b, `wikilume-${manifest.version}-${b}.zip`))) fail(`dist/${b}/wikilume-${manifest.version}-${b}.zip is missing: run npm run pack`);
expectSize('store-assets/icon128.png', 128, 128);
if (fs.existsSync(path.join(root, 'store-assets/icon128.png')) && !fs.readFileSync(path.join(root, 'store-assets/icon128.png')).equals(fs.readFileSync(path.join(root, 'extension/icons/icon128.png')))) fail('store-assets/icon128.png differs from extension/icons/icon128.png: run npm run icons');

// the package
const zip = path.join(root, 'dist', 'chrome', `wikilume-${manifest.version}-chrome.zip`);
if (fs.existsSync(zip)) {
  const names = [];
  const buf = fs.readFileSync(zip);
  for (let i = buf.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])); i >= 0 && i < buf.length - 46; ) {
    if (buf.readUInt32LE(i) !== 0x02014b50) break;
    const n = buf.readUInt16LE(i + 28), m = buf.readUInt16LE(i + 30), k = buf.readUInt16LE(i + 32);
    names.push(buf.toString('utf8', i + 46, i + 46 + n));
    i += 46 + n + m + k;
  }
  if (!names.includes('manifest.json')) fail('zip: manifest.json is not at the root');
  const stray = names.filter((n) => /^(test|tools|docs|store|site|dist|\.git)/.test(n) || /\.(md|local\.md)$/.test(n));
  if (stray.length) fail('zip contains files that should not ship: ' + stray.slice(0, 5).join(', '));
  ok.push(`zip with ${names.length} files`);
}

// placeholders that must be replaced before publishing
function walk(dir, out = []) {
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return out;
  for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
    const rel = dir + '/' + e.name;
    if (e.isDirectory()) walk(rel, out);
    else if (/\.(html|md|txt)$/.test(e.name)) out.push(rel);
  }
  return out;
}
const placeholders = new Map();
for (const f of [...walk('site'), ...walk('store-assets')]) {
  for (const m of fs.readFileSync(path.join(root, f), 'utf8').matchAll(/\[\[([A-Z_]+)\]\]/g)) {
    if (!placeholders.has(m[1])) placeholders.set(m[1], new Set());
    placeholders.get(m[1]).add(f);
  }
}
for (const [name, files] of placeholders) fail(`placeholder [[${name}]] is still in: ${[...files].join(', ')}`);

console.log(`ok: ${ok.length} checks passed`);
if (problems.length) {
  console.error(`\n${problems.length} thing(s) block publishing:`);
  problems.forEach((p) => console.error('  - ' + p));
  process.exitCode = 1;
} else console.log('Ready for the store.');
