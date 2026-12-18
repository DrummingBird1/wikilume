// Run with: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/src/wiki-dom.js');
const W = globalThis.WF.wiki;

test('parsePath accepts /wiki/ and language variants, nothing else', () => {
  assert.deepEqual(W.parsePath('/wiki/World_War_II'), { title: 'World_War_II', variant: null });
  assert.deepEqual(W.parsePath('/wiki/AC/DC'), { title: 'AC/DC', variant: null });
  assert.deepEqual(W.parsePath('/zh-cn/%E5%8C%97%E4%BA%AC%E5%B8%82'), { title: '北京市', variant: 'zh-cn' });
  assert.deepEqual(W.parsePath('/sr-el/Beograd'), { title: 'Beograd', variant: 'sr-el' });
  for (const p of ['/', '/wiki/', '/w/index.php', '/w/load.php', '/api/rest_v1/page', '/static/x.png', '/zh-cn', '']) assert.equal(W.parsePath(p), null, p);
  assert.equal(W.parsePath('/wiki/100%').title, '100%'); // a broken escape is kept as it is
});

test('parseStructured reads description, date and item, and survives rubbish', () => {
  const ld = JSON.stringify({ '@type': 'Article', headline: 'Capital of Germany', dateModified: '2026-12-14T20:42:33Z', mainEntity: 'http://www.wikidata.org/entity/Q64' });
  assert.deepEqual(W.parseStructured(ld), { description: 'Capital of Germany', modified: '2026-12-14T20:42:33Z', qid: 'Q64' });
  assert.deepEqual(W.parseStructured('{"dateModified":"soon"}'), { description: '', modified: '', qid: '' });
  assert.equal(W.parseStructured('not json'), null);
  assert.equal(W.parseStructured('null'), null);
});

test('leadImage: landscape photos are covers, flags and charts are not', () => {
  const T = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/';
  assert.deepEqual(W.leadImage(T + '4/4b/Paris.jpg/1280px-Paris.jpg?utm_source=fr.wikipedia.org&utm_campaign=index', '1200', '750'), { src: T + '4/4b/Paris.jpg/960px-Paris.jpg', width: 1200, height: 750, kind: 'cover' });
  assert.equal(W.leadImage(T + '1/17/S.jpg/960px-S.jpg', '879', '1200').kind, 'portrait');
  assert.equal(W.leadImage(T + 'e/ec/Flag_of_Berlin.svg/1280px-Flag_of_Berlin.svg.png', '1200', '720'), null);
  assert.equal(W.leadImage('https://upload.wikimedia.org/wikipedia/commons/3/31/chart.png', '1200', '851'), null);
  assert.equal(W.leadImage('https://example.org/a.jpg', '1200', '700'), null);
  assert.equal(W.leadImage('', '', ''), null);
});
