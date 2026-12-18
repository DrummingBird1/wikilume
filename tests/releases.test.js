// Run with: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
require('../extension/src/i18n.js');
require('../extension/src/strings/en.js');
require('../extension/src/releases.js');
const R = globalThis.WF.releases;
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'extension', 'manifest.json'), 'utf8'));

test('every update opens the what is new page, a patch too; an install opens the welcome page', () => {
  assert.deepEqual(R.onInstalled({ reason: 'update', previousVersion: '1.1.1' }, '2.0.0'), { page: 'update', version: '2.0.0', from: '1.1.1' });
  assert.deepEqual(R.onInstalled({ reason: 'update', previousVersion: '2.0.0' }, '2.0.1'), { page: 'update', version: '2.0.1', from: '2.0.0' });
  assert.deepEqual(R.onInstalled({ reason: 'install' }, '2.0.0'), { page: 'welcome', version: '2.0.0', from: '' });
});

test('a reload in development (same version) and browser updates open nothing', () => {
  assert.equal(R.onInstalled({ reason: 'update', previousVersion: '2.0.0' }, '2.0.0'), null);
  assert.equal(R.onInstalled({ reason: 'chrome_update', previousVersion: '1.0.0' }, '2.0.0'), null);
  assert.equal(R.onInstalled({ reason: 'update' }, '2.0.0'), null);
  assert.equal(R.onInstalled(null, '2.0.0'), null);
  assert.equal(R.onInstalled({ reason: 'update', previousVersion: '2.1.0' }, '2.0.0'), null); // a downgrade
});

test('versions compare by number, not as text', () => {
  assert.equal(R.compare('2.0.10', '2.0.9'), 1);
  assert.equal(R.compare('1.1.1', '2.0.0'), -1);
  assert.equal(R.compare('2.0.0', '2.0.0'), 0);
  assert.equal(R.compare('nonsense', '0.0.1'), -1);
});

test('the version in the manifest has its own notes, and a later patch falls back to them', () => {
  assert.equal(R.forVersion(manifest.version).version, manifest.version);
  assert.equal(R.forVersion('2.0.3').version, '2.0.0');
});

test('every note line exists in English, and the popup summary has 3 to 5 lines', () => {
  for (const r of R.RELEASES) {
    assert.ok(r.summary.length >= 3 && r.summary.length <= 5, r.version);
    for (const k of [...r.summary, ...r.added, ...r.changed, ...r.fixed]) assert.ok(WF.STRINGS.en[k], k);
  }
});

test('the Solvaris page and the three donation pages are plain https links without tracking', () => {
  assert.equal(R.siteFor('en'), 'https://solvaris-website.pages.dev/projects/wikilume/');
  assert.equal(R.siteFor('he'), 'https://solvaris-website.pages.dev/he/projects/wikilume/');
  assert.deepEqual(R.DONATE.map(([n]) => n), ['Ko-fi', 'Buy Me a Coffee', 'Patreon']);
  for (const [, url] of R.DONATE) assert.match(url, /^https:\/\/[^?#]+$/);
});
