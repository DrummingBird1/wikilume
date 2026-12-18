const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../extension/src/voices.js');
const V = globalThis.WF.voices;

const list = [
  { name: 'Google US English', lang: 'en-US', localService: false, default: true },
  { name: 'David', lang: 'en-US', localService: true },
  { name: 'Zira', lang: 'en_GB', localService: true, default: true },
  { name: 'Google Deutsch', lang: 'de-DE', localService: false },
  { name: 'Asaf', lang: 'iw-IL', localService: true },
];

test('a voice that sends the text to a server is never offered', () => {
  assert.deepEqual(V.forLanguage(list, 'en').map((v) => v.name), ['David', 'Zira']);
  assert.deepEqual(V.forLanguage(list, 'de'), []);
  assert.deepEqual(V.forLanguage(list, 'he').map((v) => v.name), ['Asaf']);
});

test('the chosen voice, then the default, then the first', () => {
  const en = V.forLanguage(list, 'en');
  assert.equal(V.choose(en, 'David').name, 'David');
  assert.equal(V.choose(en, 'Google US English').name, 'Zira');
  assert.equal(V.choose([list[1]], '').name, 'David');
  assert.equal(V.choose([], 'x'), null);
});
