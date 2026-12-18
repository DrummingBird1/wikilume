// Run with: node --test tests/
// Exercises src/bookmarks.js against an in-memory localStorage stub (no browser needed).
const test = require('node:test');
const assert = require('node:assert/strict');

class MemStorage {
  constructor() { this.m = new Map(); }
  get length() { return this.m.size; }
  key(i) { return Array.from(this.m.keys())[i] ?? null; }
  getItem(k) { return this.m.has(k) ? this.m.get(k) : null; }
  setItem(k, v) { this.m.set(k, String(v)); }
  removeItem(k) { this.m.delete(k); }
}
Object.defineProperty(globalThis, 'localStorage', { value: new MemStorage(), configurable: true, writable: true });
require('../extension/src/bookmarks.js');
const BM = globalThis.WF.bookmarks;

const clear = () => globalThis.localStorage.m.clear();
const sample = (over = {}) => ({ host: 'en.wikipedia.org', key: 'Ada Example', title: 'Ada Example', desc: 'Fictional mathematician', thumb: 'https://upload.wikimedia.org/a.jpg', added: 1000, ...over });

test('ids normalise spaces to underscores', () => {
  assert.equal(BM.idFor('en.wikipedia.org', 'Ada Example'), 'bm:en.wikipedia.org|Ada_Example');
  assert.equal(BM.idFor('en.wikipedia.org', 'Ada_Example'), BM.idFor('en.wikipedia.org', ' Ada Example '));
});

test('toEntry cleans fields and rejects bad input', () => {
  assert.equal(BM.toEntry(null), null);
  assert.equal(BM.toEntry({ host: 'en.wikipedia.org' }), null, 'needs a key');
  assert.equal(BM.toEntry({ host: 'evil.example.com', key: 'X' }, true), null, 'strict mode only accepts wikipedia hosts');
  assert.ok(BM.toEntry({ host: 'evil.example.com', key: 'X' }, false), 'non-strict (own saves) accepts any host');
  const e = BM.toEntry({ host: 'EN.wikipedia.org', key: 'A B', desc: 'x'.repeat(1000), thumb: 'javascript:alert(1)' }, true);
  assert.equal(e.host, 'en.wikipedia.org');
  assert.equal(e.key, 'A_B');
  assert.equal(e.title, 'A B');
  assert.equal(e.desc.length, 300);
  assert.equal(e.thumb, '', 'non-wikimedia thumbnails are dropped');
  assert.equal(BM.toEntry({ host: 'en.wikipedia.org', key: 'A', thumb: '//upload.wikimedia.org/x.png' }, true).thumb, 'https://upload.wikimedia.org/x.png');
  assert.equal(BM.toEntry({ host: 'en.wikipedia.org', key: 'A', thumb: 'http://upload.wikimedia.org/x.png' }, true).thumb, '', 'http is not accepted');
});

test('urlFor encodes the title', () => {
  assert.equal(BM.urlFor({ host: 'he.wikipedia.org', key: 'עדה' }), 'https://he.wikipedia.org/wiki/' + encodeURIComponent('עדה'));
  assert.equal(BM.urlFor({ host: 'en.wikipedia.org', key: 'AC/DC' }), 'https://en.wikipedia.org/wiki/AC%2FDC');
});

test('add / has / list / remove, newest first, and change notifications', async () => {
  clear();
  let changes = 0;
  const off = BM.onChange(() => changes++);
  await BM.add(sample({ key: 'First', added: 1 }));
  await BM.add(sample({ key: 'Second', added: 2 }));
  assert.equal(await BM.has(BM.idFor('en.wikipedia.org', 'First')), true);
  assert.deepEqual((await BM.list()).map((e) => e.key), ['Second', 'First']);
  await BM.add(sample({ key: 'First', title: 'First (updated)', added: 1 })); // same id → replaced, not duplicated
  assert.equal((await BM.list()).length, 2);
  await BM.remove(BM.idFor('en.wikipedia.org', 'First'));
  assert.equal(await BM.has(BM.idFor('en.wikipedia.org', 'First')), false);
  assert.equal(changes, 4);
  off();
  await BM.remove(BM.idFor('en.wikipedia.org', 'Second'));
  assert.equal(changes, 4, 'unsubscribed listener is not called');
});

test('export then import round-trips and merges without overwriting', async () => {
  clear();
  await BM.add(sample({ key: 'One', added: 10 }));
  await BM.add(sample({ key: 'Two', host: 'he.wikipedia.org', title: 'שניים', added: 20 }));
  const dump = BM.exportJSON(await BM.list());
  assert.equal(JSON.parse(dump).app, 'WikiLume');

  clear();
  await BM.add(sample({ key: 'One', title: 'Local title wins', added: 5 }));
  const res = await BM.importJSON(dump);
  assert.deepEqual(res, { added: 1, skipped: 1, updated: 0 });
  const all = await BM.list();
  assert.equal(all.length, 2);
  assert.equal(all.find((e) => e.key === 'One').title, 'Local title wins');
  assert.equal(all.find((e) => e.host === 'he.wikipedia.org').title, 'שניים');
});

test('import treats the file as untrusted', async () => {
  clear();
  const file = JSON.stringify({ bookmarks: [
    { host: 'en.wikipedia.org', key: 'Good', thumb: 'https://upload.wikimedia.org/ok.jpg' },
    { host: 'evil.example.com', key: 'Bad host' },
    { host: 'en.wikipedia.org.evil.com', key: 'Suffix trick' },
    { host: 'en.wikipedia.org', key: '' },
    { host: 'en.wikipedia.org', key: 'Script thumb', thumb: 'javascript:alert(1)' },
    'not an object',
  ] });
  const res = await BM.importJSON(file);
  assert.deepEqual(res, { added: 2, skipped: 4, updated: 0 });
  const all = await BM.list();
  assert.equal(all.find((e) => e.key === 'Script_thumb').thumb, '');
  await assert.rejects(() => BM.importJSON('{not json'), /invalid/);
  await assert.rejects(() => BM.importJSON('{"hello":1}'), /invalid/);
});

test('matches filters on title, description and wiki host', () => {
  const e = sample();
  assert.ok(BM.matches(e, ''));
  assert.ok(BM.matches(e, 'ada'));
  assert.ok(BM.matches(e, 'MATHEMATICIAN'));
  assert.ok(BM.matches(e, 'en.wiki'));
  assert.ok(!BM.matches(e, 'zzz'));
});

test('collections: set, listed and kept apart from read-later', async () => {
  clear();
  await BM.add(sample());
  await BM.add(sample({ key: 'Second', title: 'Second', added: 2000 }));
  const id = BM.idFor('en.wikipedia.org', 'Ada Example');
  await BM.setList(id, BM.LATER, true);
  await BM.setCollections(id, ['Physics', ' Physics ', 'later', '', 'History']);
  const [e] = (await BM.list()).filter((x) => x.key === 'Ada_Example');
  assert.deepEqual(BM.collectionsOf(e), ['Physics', 'History']);
  assert.ok(BM.onList(e, BM.LATER), 'still on the read-later list');
  assert.deepEqual(BM.allCollections(await BM.list()), ['History', 'Physics']);
  await BM.setCollections(id, []);
  assert.deepEqual(BM.collectionsOf((await BM.list()).find((x) => x.key === 'Ada_Example')), []);
});

test('read marks are set and cleared', async () => {
  clear();
  await BM.add(sample());
  const id = BM.idFor('en.wikipedia.org', 'Ada Example');
  await BM.setDone(id, true);
  assert.ok((await BM.list())[0].done > 0);
  await BM.setDone(id, false);
  assert.equal((await BM.list())[0].done, undefined);
});

test('the read-later queue keeps the order it was given', async () => {
  clear();
  for (const [k, added] of [['A', 3000], ['B', 1000], ['C', 2000]]) await BM.add(sample({ key: k, title: k, added }));
  for (const k of ['A', 'B', 'C']) await BM.setList(BM.idFor('en.wikipedia.org', k), BM.LATER, true);
  const names = async () => BM.queue(await BM.list()).map((e) => e.key);
  assert.deepEqual(await names(), ['A', 'B', 'C'], 'in the order they were added to the queue');
  await BM.move(BM.idFor('en.wikipedia.org', 'C'), -1);
  assert.deepEqual(await names(), ['A', 'C', 'B']);
  await BM.move(BM.idFor('en.wikipedia.org', 'A'), -1);
  assert.deepEqual(await names(), ['A', 'C', 'B'], 'the first cannot move up');
  await BM.setList(BM.idFor('en.wikipedia.org', 'C'), BM.LATER, false);
  await BM.setList(BM.idFor('en.wikipedia.org', 'C'), BM.LATER, true);
  assert.deepEqual(await names(), ['A', 'B', 'C'], 'taken off and put back: at the end');
  assert.equal((await BM.list()).find((e) => e.key === 'C').order > 0, true);
});

test('a bookmark exported with collections, read mark and place comes back the same', async () => {
  clear();
  await BM.add(sample());
  const id = BM.idFor('en.wikipedia.org', 'Ada Example');
  await BM.setList(id, BM.LATER, true);
  await BM.setCollections(id, ['Physics']);
  await BM.setDone(id, true);
  const file = BM.exportJSON(await BM.list());
  clear();
  await BM.importJSON(file);
  const [e] = await BM.list();
  assert.deepEqual([e.lists, e.order, e.done > 0], [['later', 'Physics'], 1, true]);
  assert.equal(BM.toEntry({ host: 'en.wikipedia.org', key: 'X', order: 5 }).order, undefined, 'a place only for queued articles');
});

test('import adds the file\'s collections, queue place and read mark to a bookmark that is already saved', async () => {
  clear();
  await BM.add(sample({ key: 'Queued here' }));
  await BM.setList(BM.idFor('en.wikipedia.org', 'Queued here'), BM.LATER, true);
  await BM.add(sample({ key: 'Ada Example', title: 'Local title' }));
  const id = BM.idFor('en.wikipedia.org', 'Ada Example');
  await BM.setCollections(id, ['Mine']);
  const file = JSON.stringify({ bookmarks: [
    { host: 'en.wikipedia.org', key: 'Ada_Example', title: 'File title', lists: ['later', 'Physics'], order: 1, done: 123 },
    { host: 'en.wikipedia.org', key: 'Queued_here', lists: ['later'], order: 7 },
  ] });
  const res = await BM.importJSON(file);
  assert.deepEqual(res, { added: 0, skipped: 2, updated: 1 });
  const e = (await BM.list()).find((x) => x.key === 'Ada_Example');
  assert.equal(e.title, 'Local title', 'this copy stays');
  assert.deepEqual([e.lists.slice().sort(), e.done], [['Mine', 'Physics', 'later'], 123]);
  assert.deepEqual(BM.queue(await BM.list()).map((x) => x.key), ['Queued_here', 'Ada_Example'], 'joins the end of the queue');
  assert.deepEqual(await BM.importJSON(file), { added: 0, skipped: 2, updated: 0 }, 'a second import changes nothing');
});
