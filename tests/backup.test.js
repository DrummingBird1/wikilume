// Run with: node --test tests/*.test.js
// Backups and the data written by version 1.x, against an in-memory localStorage.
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
for (const f of ['i18n', 'bookmarks', 'anchor', 'history', 'notes', 'stats', 'backup']) require('../extension/src/' + f + '.js');
const { bookmarks: BM, history: HI, notes: NO, stats: ST, backup: BK } = globalThis.WF;
const clear = () => globalThis.localStorage.m.clear();
const V1 = { host: 'en.wikipedia.org', key: 'Ada_Example', title: 'Ada Example', desc: 'Writer', thumb: 'https://upload.wikimedia.org/a.jpg', added: 1000 };

test('a bookmark from version 1 reads and writes back unchanged', () => {
  assert.deepEqual(BM.toEntry(V1), V1);
});

test('a history record from version 1 keeps its percentage; a new one carries its place', () => {
  const old = { host: 'en.wikipedia.org', key: 'Moon', title: 'Moon', ts: 5, pct: 40 };
  assert.deepEqual(HI.toEntry(old), old);
  const a = { s: 'Orbit', n: 3, h: 'abc', f: 0.5 };
  assert.deepEqual(HI.toEntry({ ...old, anchor: a }), { ...old, anchor: a });
  assert.deepEqual(HI.toEntry({ ...old, anchor: { s: 1 } }), old);
});

test('lists: read later is added and removed without touching the rest', async () => {
  clear();
  await BM.add(V1);
  const id = BM.idOf(V1);
  await BM.setList(id, 'later', true);
  assert.deepEqual((await BM.list())[0], { ...V1, lists: ['later'], order: 1 }); // its place in the queue
  await BM.setList(id, 'later', false);
  assert.deepEqual((await BM.list())[0], V1);
  await BM.setList('bm:nope|X', 'later', true); // not saved: nothing happens
  assert.equal((await BM.list()).length, 1);
});

test('everything survives export and import into an empty browser', async () => {
  clear();
  await BM.add({ ...V1, lists: ['later'] });
  await HI.record({ host: 'he.wikipedia.org', key: 'ירח', title: 'ירח', pct: 12, anchor: { s: '', n: 2, h: 'zz', f: 0 } });
  await globalThis.WF.saveSettings({ theme: 'sepia', size: 21 });
  await NO.save({ host: 'en.wikipedia.org', key: 'Ada_Example', title: 'Ada Example', quote: 'a fine sentence', note: 'mine', color: 'green' });
  await ST.add(120000, 'en.wikipedia.org|Ada_Example');
  const file = await BK.exportAll();
  const before = [await BM.list(), await HI.list(), await NO.list(), await ST.all()];
  clear();
  assert.deepEqual(await BK.importAll(file, true), { added: 1, skipped: 0, updated: 0, history: 1, notes: 1 });
  assert.deepEqual([await BM.list(), await HI.list(), await NO.list(), await ST.all()], before);
  const s = await globalThis.WF.loadSettings();
  assert.equal(s.theme + s.size, 'sepia21');
  assert.deepEqual(await BK.importAll(file, false), { added: 0, skipped: 1, updated: 0, history: 0, notes: 0 }); // again: nothing new
});

test('a restore leaves history and stats out while the reader has them switched off', async () => {
  clear();
  await BM.add(V1);
  await HI.record({ host: 'en.wikipedia.org', key: 'Moon', title: 'Moon', pct: 40 });
  await ST.add(120000, 'en.wikipedia.org|Moon');
  const file = await BK.exportAll();
  clear();
  await ST.clear(); // stats live in memory in these tests, not in localStorage
  await globalThis.WF.saveSettings({ history: false, stats: false });
  const r = await BK.importAll(file, false);
  assert.equal(r.history, 0);
  assert.deepEqual([(await HI.list()).length, Object.keys(await ST.all()).length, (await BM.list()).length], [0, 0, 1]);
});

test('a highlight that is twice in a file comes back as its newest copy', async () => {
  clear();
  const h = { host: 'en.wikipedia.org', key: 'Moon', id: 'abcd1234', title: 'Moon', quote: 'the Moon', color: 'yellow' };
  const file = JSON.stringify({ app: 'WikiLume', version: 2, bookmarks: [], notes: [{ ...h, note: 'new', updated: 2000 }, { ...h, note: 'old', updated: 1000 }] });
  await BK.importAll(file, false);
  assert.equal((await NO.list())[0].note, 'new');
});

test('a version 1 export still imports, rubbish does not', async () => {
  clear();
  assert.deepEqual(await BK.importAll(JSON.stringify({ app: 'WikiLume', version: 1, bookmarks: [V1, { host: 'evil.com', key: 'x' }] })), { added: 1, skipped: 1, updated: 0, history: 0, notes: 0 });
  await assert.rejects(BK.importAll('nope'), /invalid/);
  await assert.rejects(BK.importAll('{"a":1}'), /invalid/);
});

test('settings from a file are checked', () => {
  const C = globalThis.WF.cleanSettings;
  assert.deepEqual(C({ theme: 'dark', size: 900, evil: 1, previews: 'yes', searchLangs: ['he', 'xx-evil'], rate: 99 }), { theme: 'dark', size: 28, searchLangs: ['he'], rate: 2 });
  assert.deepEqual(C({ font: 'comic', width: 'huge', line: 'normal', theme: '<b>' }), { line: 'normal' });
  assert.deepEqual(C(null), {});
});

test('visits from the future cannot push out real ones', async () => {
  clear();
  await HI.record({ host: 'en.wikipedia.org', key: 'Real', title: 'Real', pct: 10 });
  const fake = Array.from({ length: HI.MAX }, (_, i) => ({ host: 'en.wikipedia.org', key: 'F' + i, ts: 9e15 }));
  await HI.merge(fake);
  assert.ok((await HI.list()).every((e) => e.ts <= Date.now()));
});

test('Markdown escapes titles and names the licence', () => {
  const md = BK.toMarkdown([{ ...V1, key: 'Set_(maths)', title: 'Set [x] *y*' }], 'Later');
  assert.match(md, /- \[Set \\\[x\\\] \\\*y\\\*\]\(https:\/\/en\.wikipedia\.org\/wiki\/Set_%28maths%29\) \(en\): Writer/);
  assert.match(md, /CC BY-SA 4\.0/);
});
