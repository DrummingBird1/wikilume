// Run with: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/src/anchor.js');
const A = globalThis.WF.anchor;

const B = (s, ...texts) => texts.map((text) => ({ s, text }));
const doc = () => [...B('', 'Lead one.', 'Lead two.'), ...B('Life', 'Life', 'Born in London.', 'Moved to Paris.', 'Died.'), ...B('Work', 'Work', 'Wrote a lot.', 'Died.')];

test('a place is found again in an unchanged article', () => {
  const d = doc();
  d.forEach((b, i) => assert.deepEqual(A.locate(d, A.describe(d, i, 0.4)), { i, f: 0.4, exact: true }));
});

test('paragraphs added or removed before it do not matter', () => {
  const d = doc();
  const a = A.describe(d, 4, 0.25); // "Moved to Paris."
  const edited = [...B('', 'New intro.', 'Lead two.'), ...B('Life', 'Life', 'A new first paragraph.', 'Born in London.', 'And another one.', 'Moved to Paris.', 'Died.')];
  assert.equal(edited[A.locate(edited, a).i].text, 'Moved to Paris.');
});

test('a rewritten paragraph falls back to its number in the same section', () => {
  const d = doc();
  const a = A.describe(d, 4, 0.9);
  d[4].text = 'Settled in France.';
  assert.deepEqual(A.locate(d, a), { i: 4, f: 0, exact: false });
  assert.equal(A.locate(d.filter((b, i) => i < 4), a).i, 3); // a shorter section: its last block
});

test('the same words in two sections: the saved section wins', () => {
  const d = doc();
  assert.equal(A.locate(d, A.describe(d, 8, 0)).i, 8);
  assert.equal(A.locate(d, A.describe(d, 5, 0)).i, 5);
});

test('a renamed section still finds the paragraph by its words; a deleted one gives up', () => {
  const d = doc();
  const a = A.describe(d, 7, 0);
  const renamed = d.map((b) => (b.s === 'Work' ? { ...b, s: 'Career' } : b));
  assert.equal(A.locate(renamed, a).i, 7);
  assert.equal(A.locate(d.filter((b) => b.s !== 'Work'), a), null);
  assert.equal(A.locate(d, null), null);
});

test('citation numbers do not change the hash', () => {
  assert.equal(A.hash('Born in London.[12] Later'), A.hash('Born in London.[3] Later'));
  assert.equal(A.hash('  '), '');
});

test('clean rejects damaged data', () => {
  assert.deepEqual(A.clean({ s: 'Life', n: 2, h: 'abc12', f: 0.5, extra: 1 }), { s: 'Life', n: 2, h: 'abc12', f: 0.5 });
  for (const bad of [null, 'x', {}, { s: 'a', n: -1 }, { s: 'a', n: 1.5 }, { s: 5, n: 1 }]) assert.equal(A.clean(bad), null);
  assert.deepEqual(A.clean({ s: '', n: 0, h: '<b>', f: 9 }), { s: '', n: 0, h: '', f: 0 });
});

test('firstBelow finds the block under the line, hidden blocks or not', () => {
  const N = 200;
  const bottoms = Array.from({ length: N }, (_, i) => (i + 1) * 50 - 5000); // the line (78) runs through block 101
  const plain = (b) => b.findIndex((x) => x !== null && x > 78);
  assert.equal(A.firstBelow(N, (i) => bottoms[i], 78), plain(bottoms));
  for (const hidden of [[99], [101], [100, 101, 102], [0, 1, 2], [197, 198, 199], Array.from({ length: 60 }, (_, i) => i + 70), Array.from({ length: 98 }, (_, i) => i + 102)]) {
    const b = bottoms.map((x, i) => (hidden.includes(i) ? null : x));
    assert.equal(A.firstBelow(N, (i) => b[i], 78), plain(b), 'hidden ' + hidden[0] + '…');
  }
  assert.equal(A.firstBelow(3, () => null, 78), -1);
  assert.equal(A.firstBelow(3, () => 10, 78), -1);
  assert.equal(A.firstBelow(0, () => 0, 78), -1);
});
