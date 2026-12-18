// Run with: node --test tests/*.test.js
// src/notes.js: how a highlight is kept and found again after the article changes. Storage runs in memory (no browser).
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/src/anchor.js');
require('../extension/src/notes.js');
const N = globalThis.WF.notes;

const B = (s, ...texts) => texts.map((text) => ({ s, text }));
const doc = () => [...B('', 'Ada was a mathematician.', 'She worked with Babbage.'), ...B('Life', 'Life', 'Born in London in 1815.', 'She died in London.')];
const keep = (blocks, i, quote) => {
  const start = blocks[i].text.indexOf(quote);
  return Object.assign({ host: 'en.wikipedia.org', key: 'Ada', id: 'abcd1', quote: '' }, N.describe(blocks, i, start, start + quote.length));
};

test('a highlight is found at its place in an unchanged article', () => {
  const d = doc();
  const e = keep(d, 3, 'in London');
  assert.deepEqual(N.locate(d, e), { i: 3, start: d[3].text.indexOf('in London') });
});

test('the same words elsewhere do not steal it: the saved surroundings decide', () => {
  const d = doc();
  const e = keep(d, 4, 'London');
  assert.deepEqual(N.locate(d, e), { i: 4, start: d[4].text.indexOf('London') });
  assert.equal(N.findQuote('in London, then London again', 'London', 'then ', ' again'), 'in London, then '.length);
});

test('it survives paragraphs added before it and edits around it', () => {
  const e = keep(doc(), 3, 'Born in London');
  const edited = [...B('', 'A new lead.', 'Ada was a mathematician.', 'She worked with Babbage.'), ...B('Life', 'Life', 'Early years.', 'Ada Lovelace was Born in London in December 1815.')];
  const at = N.locate(edited, e);
  assert.equal(edited[at.i].text.slice(at.start, at.start + e.quote.length), 'Born in London');
});

test('a highlight whose words are gone is reported as lost', () => {
  const e = keep(doc(), 1, 'worked with Babbage');
  assert.equal(N.locate([...B('', 'Rewritten completely.')], e), null);
});

test('stored data is cleaned: colour, lengths, id and host', () => {
  assert.equal(N.toEntry({ host: 'en.wikipedia.org', key: 'A', id: 'abcd1', quote: '   ' }), null, 'no text, no highlight');
  assert.equal(N.toEntry({ host: 'en.wikipedia.org', key: 'A', id: '<x>', quote: 'q' }), null, 'odd ids are refused');
  assert.equal(N.toEntry({ host: 'evil.example', key: 'A', id: 'abcd1', quote: 'q' }, true), null);
  const e = N.toEntry({ host: 'en.wikipedia.org', key: 'A b', id: 'abcd1', quote: 'x'.repeat(5000), note: ' y '.repeat(2000), color: 'red', created: 9e15 });
  assert.equal(e.key, 'A_b');
  assert.equal(e.color, 'yellow');
  assert.equal(e.quote.length, 600);
  assert.ok(e.note.length <= N.MAX_NOTE);
  assert.ok(e.created <= Date.now(), 'no dates in the future');
});

test('saved, listed per article, changed and removed', async () => {
  const a = await N.save({ host: 'en.wikipedia.org', key: 'Ada', title: 'Ada', quote: 'mathematician', color: 'blue' });
  await N.save({ host: 'en.wikipedia.org', key: 'Other', title: 'Other', quote: 'something' });
  assert.equal((await N.listFor('en.wikipedia.org', 'Ada')).length, 1);
  await N.save(Object.assign({}, a, { note: 'remember this' }));
  const [now] = await N.listFor('en.wikipedia.org', 'Ada');
  assert.equal(now.id, a.id);
  assert.equal(now.note, 'remember this');
  await N.remove(now);
  assert.equal((await N.listFor('en.wikipedia.org', 'Ada')).length, 0);
  await N.clear();
});

test('a backup adds what is missing and a newer copy wins', async () => {
  const mine = await N.save({ host: 'en.wikipedia.org', key: 'Ada', title: 'Ada', quote: 'mathematician', note: 'new' });
  const n = await N.merge([Object.assign({}, mine, { note: 'old', updated: 1 }), { host: 'he.wikipedia.org', key: 'עדה', id: 'zzzz9', quote: 'מתמטיקאית', updated: 5 }, { host: 'evil.example', key: 'X', id: 'zzzz8', quote: 'x' }]);
  assert.equal(n, 1);
  const all = await N.list();
  assert.equal(all.length, 2);
  assert.equal(all.find((x) => x.id === mine.id).note, 'new');
  await N.clear();
});

test('Markdown export groups by article and keeps the licence line', () => {
  const md = N.toMarkdown([
    { host: 'en.wikipedia.org', key: 'Ada_(x)', title: 'Ada (x)', quote: 'a *star*', note: 'line 1\nline 2' },
    { host: 'en.wikipedia.org', key: 'Ada_(x)', title: 'Ada (x)', quote: 'second', note: '' },
  ], 'Highlights');
  assert.match(md, /^# Highlights/);
  assert.equal(md.split('## ').length - 1, 1);
  assert.match(md, /\(https:\/\/en\.wikipedia\.org\/wiki\/Ada_%28x%29\)/);
  assert.match(md, /> a \\\*star\\\*/);
  assert.match(md, /line 1 {2}\nline 2/);
  assert.match(md, /CC BY-SA 4\.0/);
});

test('a long selection is cut, and the text after the cut is kept as its suffix', () => {
  const N = globalThis.WF.notes;
  const text = 'a'.repeat(700) + 'TAIL after the end';
  const d = N.describe([{ s: 'x', text }], 0, 0, text.length);
  assert.equal(d.quote.length, 600);
  assert.equal(d.suffix, text.slice(600, 632));
});
