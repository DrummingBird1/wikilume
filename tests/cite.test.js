// Run with: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/src/cite.js');
const C = globalThis.WF.cite;

const info = { title: 'Ada Lovelace', host: 'en.wikipedia.org', revid: '1234567', edited: '2026-05-03T22:10:00Z', accessed: new Date(2026, 11, 18, 9) };
const URL_REV = 'https://en.wikipedia.org/w/index.php?title=Ada_Lovelace&oldid=1234567';

test('the five styles, pointing to the revision that was read', () => {
  assert.equal(C.cite(info, 'apa'), 'Ada Lovelace. (2026, May 3). In Wikipedia. ' + URL_REV);
  assert.equal(C.cite(info, 'mla'), '“Ada Lovelace.” Wikipedia, Wikimedia Foundation, 3 May 2026, ' + URL_REV + '. Accessed 18 Dec. 2026.');
  assert.equal(C.cite(info, 'chicago'), '“Ada Lovelace.” Wikipedia. Last modified May 3, 2026. Accessed December 18, 2026. ' + URL_REV + '.');
  assert.equal(C.cite(info, 'harvard'), 'Wikipedia (2026) Ada Lovelace. Available at: ' + URL_REV + ' (Accessed: 18 December 2026).');
  assert.equal(C.cite(info, 'bibtex'), '@misc{wiki:Ada_Lovelace_1234567,\n  author = "{Wikipedia contributors}",\n  title = "Ada Lovelace --- {Wikipedia}{,} The Free Encyclopedia",\n  year = "2026",\n  url = "' + URL_REV + '",\n  note = "[Online; accessed 18 December 2026]"\n}');
});

test('the revision date is read in UTC, so it does not move a day with the time zone', () => {
  assert.match(C.cite(Object.assign({}, info, { edited: '2026-05-03T23:59:00Z' }), 'apa'), /\(2026, May 3\)/);
});

test('without a revision the article address is used, and APA says n.d.', () => {
  const plain = { title: 'Tel Aviv', host: 'he.wikipedia.org', accessed: info.accessed };
  assert.equal(C.urlOf(plain), 'https://he.wikipedia.org/wiki/Tel_Aviv');
  assert.equal(C.cite(plain, 'apa'), 'Tel Aviv. (n.d.). In Wikipedia. https://he.wikipedia.org/wiki/Tel_Aviv');
  assert.doesNotMatch(C.cite(plain, 'bibtex'), /year/);
});

test('titles in other scripts and with special characters are kept and escaped where needed', () => {
  const he = { title: 'תל אביב-יפו', host: 'he.wikipedia.org', revid: '9', accessed: info.accessed };
  assert.match(C.cite(he, 'apa'), /^תל אביב-יפו\. /);
  assert.match(C.urlOf(he), /title=%D7%AA%D7%9C_/);
  const odd = { title: 'C# {and} 100% & more', host: 'en.wikipedia.org', accessed: info.accessed };
  assert.match(C.cite(odd, 'bibtex'), /title = "C\\# \\\{and\\\} 100\\% \\& more --- /);
});

test('an unknown style gives nothing', () => assert.equal(C.cite(info, 'nope'), ''));

test('BibTeX keeps a title with quote marks, tilde and caret parseable', () => {
  const out = C.cite(Object.assign({}, info, { title: '"Weird Al" Yankovic ~ x^2' }), 'bibtex');
  const line = out.split('\n').find((l) => l.trim().startsWith('title'));
  assert.ok(line.includes('{"}Weird Al{"} Yankovic {\\textasciitilde} x{\\textasciicircum}2'), line);
  const inner = line.slice(line.indexOf('"') + 1, line.lastIndexOf('"'));
  assert.ok(!/(^|[^{])"/.test(inner), 'no bare quote mark inside the field: ' + inner);
});

test('the address uses the page name, the text the title on screen (script variants, display titles)', () => {
  const sr = { title: 'Beograd', key: 'Београд', host: 'sr.wikipedia.org', revid: '31974277', edited: '2026-12-12T00:00:00Z', accessed: new Date(2026, 11, 18) };
  const apa = C.cite(sr, 'apa');
  assert.ok(apa.startsWith('Beograd. '), apa);
  assert.ok(apa.endsWith('title=' + encodeURIComponent('Београд') + '&oldid=31974277'), apa);
});
