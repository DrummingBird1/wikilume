// Run with: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/src/i18n.js');
const WF = globalThis.WF;
for (const [code] of WF.UI_LANGS) require('../extension/src/strings/' + code + '.js');

test('every interface language defines exactly the same keys, none of them empty', () => {
  const en = Object.keys(WF.STRINGS.en).sort();
  for (const [code] of WF.UI_LANGS) {
    assert.deepEqual(Object.keys(WF.STRINGS[code]).sort(), en, code);
    for (const k of en) assert.ok(WF.STRINGS[code][k].trim(), `${code}.${k}`);
  }
});

test('placeholders such as {n} or {date} match in every language', () => {
  const vars = (s) => (s.match(/\{[a-zA-Z]+\}/g) || []).sort().join(',');
  for (const [code] of WF.UI_LANGS) for (const k of Object.keys(WF.STRINGS.en)) assert.equal(vars(WF.STRINGS[code][k]), vars(WF.STRINGS.en[k]), `${code}.${k}`);
});

test('the interface languages and the store languages are the same eight', () => {
  const fs = require('node:fs');
  const store = fs.readdirSync(__dirname + '/../extension/_locales').map((d) => d.replace('_', '-')).sort();
  assert.deepEqual(WF.UI_LANGS.map((l) => l[0]).sort(), store);
});

test('makeT substitutes variables and falls back to English, then to the key', () => {
  const he = WF.makeT('he');
  assert.equal(he('readingTime', { n: 7 }), WF.STRINGS.he.readingTime.replace('{n}', '7'));
  assert.equal(WF.makeT('xx')('save'), WF.STRINGS.en.save);
  assert.equal(WF.makeT('en')('no-such-key'), 'no-such-key');
});

test('resolveLang: an explicit choice, then the browser, then the page, then English', () => {
  const nav = (language) => Object.defineProperty(globalThis, 'navigator', { value: { language }, configurable: true });
  nav('en-US');
  assert.equal(WF.resolveLang('he', 'en'), 'he');
  assert.equal(WF.resolveLang('en', 'he'), 'en');
  assert.equal(WF.resolveLang('auto', 'he'), 'he');
  assert.equal(WF.resolveLang('auto', 'fr'), 'en');
  nav('pt-PT');
  assert.equal(WF.resolveLang('auto', 'en'), 'pt-BR');
  nav('iw');
  assert.equal(WF.resolveLang('auto', 'en'), 'he');
  nav('nl-NL');
  assert.equal(WF.resolveLang('auto', 'de'), 'de');
  assert.equal(WF.resolveLang('auto', 'nl'), 'en');
  assert.equal(WF.resolveLang('xx', 'ja'), 'ja');
});

test('search languages are valid, unique wiki codes', () => {
  const codes = WF.SEARCH_LANGS.map((l) => l[0]);
  assert.equal(new Set(codes).size, codes.length, 'duplicate code');
  for (const [code, name] of WF.SEARCH_LANGS) {
    assert.match(code, /^[a-z0-9-]{2,30}$/, code);
    assert.ok(name && name.length < 40);
  }
  assert.ok(codes.includes('en') && codes.includes('he'));
});

test('defaults cover the new settings', () => {
  assert.equal(WF.DEFAULTS.cover, true);
  assert.deepEqual(WF.DEFAULTS.searchLangs, []);
  assert.equal(WF.DEFAULTS.enabled, true);
});
