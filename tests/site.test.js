// The project site (site/, built by scripts/build-site.js): every page exists in English and Hebrew, every local link resolves,
// the privacy policy and the changelog say what their sources say, and no page loads anything from another server.
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.join(__dirname, '..');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'wikilume-site-'));
execFileSync(process.execPath, [path.join(root, 'scripts', 'build-site.js'), '--out', out]);
fs.copyFileSync(path.join(root, 'site', 'style.css'), path.join(out, 'style.css'));
test.after(() => fs.rmSync(out, { recursive: true, force: true }));

const PAGES = ['index.html', 'privacy.html', 'changelog.html'];
const all = PAGES.flatMap((p) => [p, 'he/' + p]);
const read = (rel) => fs.readFileSync(path.join(out, rel), 'utf8');
const plain = (html) => html.replace(/<\/?(b|code|a)\b[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const unmark = (md) => md.replace(/^#{1,4} |^- /gm, '').replace(/\*\*|`/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

test('every page exists in English and in Hebrew, with the right language and direction', () => {
  for (const p of PAGES) {
    assert.match(read(p), /<html lang="en" dir="ltr">/, p);
    assert.match(read('he/' + p), /<html lang="he" dir="rtl">/, 'he/' + p);
  }
});

test('the pages in git are the ones the generator makes', () => {
  for (const p of all) assert.strictEqual(fs.readFileSync(path.join(root, 'site', p), 'utf8').replace(/\r\n/g, '\n'), read(p), p);
});

test('every local link and picture resolves, and each page links to the other language', () => {
  for (const p of all) {
    const html = read(p);
    for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
      if (/^(https?:|mailto:|#)/.test(url)) continue;
      let target = path.join(out, path.dirname(p), url.split('#')[0]);
      if (url.split('#')[0].endsWith('/') || url.startsWith('./')) target = path.join(target, 'index.html');
      assert.ok(fs.existsSync(target), `${p} links to ${url}, which is missing`);
    }
    assert.match(html, p.startsWith('he/') ? /href="\.\.\/" hreflang="en"/ : /href="he\/" hreflang="he"/, `${p} has no language switch`);
  }
});

test('the store privacy address stays, and the home page links to the stores, the Solvaris page and the donation pages', () => {
  assert.ok(fs.existsSync(path.join(root, 'site', 'privacy.html')), 'site/privacy.html is the privacy URL given to every store');
  const needs = {
    'index.html': 'https://solvaris-website.pages.dev/projects/wikilume/',
    'he/index.html': 'https://solvaris-website.pages.dev/he/projects/wikilume/',
  };
  for (const [p, project] of Object.entries(needs)) {
    const html = read(p);
    for (const url of [project, 'https://chromewebstore.google.com/detail/', 'https://ko-fi.com/solvaris1', 'https://buymeacoffee.com/solvaris', 'https://www.patreon.com/c/Solvaris', 'privacy.html', 'changelog.html']) {
      assert.ok(html.includes(`href="${url}`), `${p} lacks a link to ${url}`);
    }
  }
});

test('the privacy pages say exactly what docs/PRIVACY.md and docs/PRIVACY.he.md say', () => {
  for (const [p, source] of [['privacy.html', 'docs/PRIVACY.md'], ['he/privacy.html', 'docs/PRIVACY.he.md']]) {
    const page = plain(read(p));
    const md = fs.readFileSync(path.join(root, source), 'utf8').replace(/\r\n/g, '\n');
    for (const line of unmark(md).split('\n').filter((l) => l.trim())) assert.ok(page.includes(line.trim()), `${p} lacks: ${line.slice(0, 80)}`);
  }
});

test('the changelog pages hold every version and every entry of CHANGELOG.md', () => {
  const md = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8').replace(/\r\n/g, '\n').replace(/^# .*\n/, '');
  const lines = unmark(md).split('\n').filter((l) => l.trim());
  assert.ok(lines.length > 10);
  for (const p of ['changelog.html', 'he/changelog.html']) {
    const page = plain(read(p));
    for (const line of lines) assert.ok(page.includes(line.trim()), `${p} lacks: ${line.slice(0, 80)}`);
  }
});

test('no page loads anything from another server: no scripts, fonts, CDNs, frames or trackers', () => {
  for (const p of all) {
    const html = read(p);
    assert.doesNotMatch(html, /<script|<iframe|<object|<embed|srcset=/i, p);
    assert.doesNotMatch(html, /\bsrc="(https?:)?\/\//i, `${p} loads a remote file`);
    for (const [tag] of html.matchAll(/<link\b[^>]*>/gi)) assert.doesNotMatch(tag, /href="(https?:)?\/\//i, `${p}: ${tag}`);
  }
  const css = read('style.css');
  assert.doesNotMatch(css, /@import|@font-face|url\(/i, 'style.css loads another file');
});

test('the pictures are build output, not kept in git', () => {
  const tracked = execFileSync('git', ['ls-files', 'site/img'], { cwd: root, encoding: 'utf8' }).trim();
  assert.strictEqual(tracked, '', 'site/img/ should hold only copies made by scripts/build-site.js');
  for (const f of ['img/icon.png', 'img/en-1-reader.png', 'img/he-5-library.png']) assert.ok(fs.existsSync(path.join(out, f)), f);
});
