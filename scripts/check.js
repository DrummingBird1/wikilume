// `npm run check`: fast static checks that need no browser and no dependencies.
//  1. every JS file parses
//  2. manifest.json is valid MV3 and every file it (and the popup) references exists
//  3. package.json and manifest.json agree on the version
//  4. no machine-specific paths in tracked-style files (the repo may be public, see AGENTS.md)
//  5-7. icons and strings in use exist, everything that ships is in git, and site/ matches its generator
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const problems = [];
const fail = (msg) => problems.push(msg);
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const exists = (rel) => fs.existsSync(path.join(root, rel));
const EXT = (rel) => 'extension/' + rel; // the extension itself lives in extension/ (rule R-AI-41)

function walk(dir, out = []) {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = dir ? dir + '/' + e.name : e.name;
    if (/^(\.git|\.claude|node_modules|dist|archive)$/.test(e.name)) continue;
    if (e.isDirectory()) walk(rel, out);
    else out.push(rel);
  }
  return out;
}
const all = walk('');

// 1. syntax
const js = all.filter((f) => /\.js$/.test(f));
for (const f of js) {
  const r = spawnSync(process.execPath, ['--check', path.join(root, f)], { encoding: 'utf8' });
  if (r.status !== 0) fail(`syntax error in ${f}\n${(r.stderr || '').split('\n').slice(0, 6).join('\n')}`);
}

// 2. manifest + popup references
let manifest = null;
try {
  manifest = JSON.parse(read(EXT('manifest.json')));
} catch (e) {
  fail('extension/manifest.json is not valid JSON: ' + e.message);
}
if (manifest) {
  if (manifest.manifest_version !== 3) fail('manifest_version must be 3');
  if (!/^\d+\.\d+\.\d+$/.test(manifest.version || '')) fail('manifest version must look like 1.2.3');
  const refs = new Set();
  for (const cs of manifest.content_scripts || []) [...(cs.js || []), ...(cs.css || [])].forEach((f) => refs.add(f));
  Object.values(manifest.icons || {}).forEach((f) => refs.add(f));
  Object.values((manifest.action || {}).default_icon || {}).forEach((f) => refs.add(f));
  if ((manifest.action || {}).default_popup) refs.add(manifest.action.default_popup);
  if ((manifest.background || {}).service_worker) refs.add(manifest.background.service_worker);
  for (const f of refs) if (!exists(EXT(f))) fail(`manifest references a missing file: ${f}`);

  // localized name and description: every _locales/<code>/messages.json must define both, and the default locale must exist
  if (/^__MSG_/.test(manifest.name || '') || /^__MSG_/.test(manifest.description || '')) {
    if (!manifest.default_locale) fail('manifest uses __MSG_ strings but has no default_locale');
    else if (!exists(EXT(`_locales/${manifest.default_locale}/messages.json`))) fail(`default_locale ${manifest.default_locale} has no _locales folder`);
    for (const d of exists(EXT('_locales')) ? fs.readdirSync(path.join(root, EXT('_locales'))) : []) {
      let msgs = {};
      try {
        msgs = JSON.parse(read(EXT(`_locales/${d}/messages.json`)));
      } catch (e) {
        fail(`_locales/${d}/messages.json is not valid JSON`);
        continue;
      }
      for (const k of ['extName', 'extDescription']) if (!msgs[k] || !msgs[k].message) fail(`_locales/${d}/messages.json lacks ${k}`);
    }
  }

  for (const popup of [(manifest.action || {}).default_popup, 'library/library.html', 'whatsnew/whatsnew.html']) {
    if (!popup || !exists(EXT(popup))) { fail(`missing page: ${popup}`); continue; }
    const dir = path.posix.dirname(popup);
    for (const m of read(EXT(popup)).matchAll(/(?:src|href)="([^"#?]+)"/g)) {
      if (/^(https?:|data:|\/\/)/.test(m[1])) fail(`${popup} loads a remote resource: ${m[1]}`);
      else if (!exists(EXT(path.posix.normalize(dir + '/' + m[1])))) fail(`${popup} references a missing file: ${m[1]}`);
    }
  }
  const perms = (manifest.permissions || []).concat(manifest.host_permissions || []);
  console.log(`manifest ${manifest.version}, permissions: ${perms.length ? perms.join(', ') : 'none'}`);
}

// 3. versions agree
try {
  const pkg = JSON.parse(read('package.json'));
  if (manifest && pkg.version !== manifest.version) fail(`package.json version ${pkg.version} differs from manifest.json ${manifest.version}`);
} catch (e) {
  fail('package.json is missing or invalid: ' + e.message);
}

// 4. machine-specific paths (never in shareable files; personal notes belong in *.local.md, which git ignores)
const TEXT = /\.(js|json|md|css|html|yml|yaml|mdc)$/;
for (const f of all.filter((x) => TEXT.test(x) && !/\.local\./.test(x) && !/^scripts\/check\.js$/.test(x))) {
  const m = read(f).match(/[A-Za-z]:\\(Users|AI|Documents and Settings)\\/);
  if (m) fail(`${f} contains a machine-specific path (${m[0]}…). Use a relative path or describe it in words.`);
}

// 5. shipped code: every icon and every string that is asked for exists, and nothing is ever written as HTML
const shipped = js.filter((f) => /^extension\/(src|popup|library|whatsnew)\//.test(f));
const code = new Map(shipped.map((f) => [f, read(f)]));
const iconNames = new Set([...read(EXT('src/content.js')).split('const ICONS = {')[1].split('\n  };')[0].matchAll(/^ {4}(\w+): '/gm)].map((m) => m[1]));
require('../extension/src/i18n.js');
for (const [c] of globalThis.WF.UI_LANGS) require(`../extension/src/strings/${c}.js`);
const used = new Set();
const mentioned = new Set(); // labels that reach t() through a variable
for (const [f, text] of code) {
  if (f.startsWith('extension/src/strings/')) continue;
  if (/\.(innerHTML|outerHTML)\b|insertAdjacentHTML/.test(text)) fail(`${f} writes HTML; build elements instead`);
  if (f === 'extension/src/content.js') for (const m of text.matchAll(/\b(?:icon|menuWithPopover)\('(\w+)'/g)) if (!iconNames.has(m[1])) fail(`${f} uses an icon that does not exist: ${m[1]}`);
  for (const m of text.matchAll(/\bt\('(\w+)'/g)) used.add(m[1]);
  for (const m of text.matchAll(/'(\w+)'/g)) mentioned.add(m[1]);
  for (const m of text.matchAll(/\bt\('(\w+)'/g)) if (globalThis.WF.STRINGS.en[m[1]] == null) fail(`${f} uses a string that does not exist: ${m[1]}`);
}

for (const k of Object.keys(globalThis.WF.STRINGS.en)) if (!used.has(k) && !mentioned.has(k)) fail(`string "${k}" is never used`);

// 6. what ships is in git: an ignored or forgotten file would be missing from every other copy of the repository
const ls = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' });
if (ls.status === 0) {
  const known = new Set(ls.stdout.split('\n'));
  for (const f of all.filter((x) => /^extension\/(src|popup|library|whatsnew|icons|_locales)\//.test(x))) if (!known.has(f)) fail(`${f} ships but git ignores it (see .gitignore)`);
}

// 7. the project site is exactly what its generator makes, and every page names its maker
const site = spawnSync(process.execPath, [path.join(root, 'scripts', 'build-site.js'), '--check'], { encoding: 'utf8' });
if (site.status !== 0) fail(`site/ differs from scripts/build-site.js: change the script, then run "npm run site"\n${site.stderr.trim()}`);
for (const f of all.filter((x) => /^site\/.*\.html$/.test(x))) {
  const link = f.startsWith('site/he/') ? 'https://solvaris-website.pages.dev/he/' : 'https://solvaris-website.pages.dev';
  if (!/<footer>.*Solvaris.*<\/footer>/.test(read(f)) || !read(f).includes(`<a href="${link}">`)) fail(`${f} lacks the "Made by Solvaris" line in its footer`);
}

if (problems.length) {
  console.error(`\ncheck FAILED (${problems.length}):`);
  problems.forEach((p) => console.error(' - ' + p));
  process.exit(1);
}
console.log(`check OK: ${js.length} JS files parse, manifest and popup references resolve, versions match, no machine paths.`);
