// Run with: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/src/wide.js');
const W = globalThis.WF.wide;

test('plan: scroll only what does not fit, offer the window to wide and to many-column tables', () => {
  assert.deepEqual(W.plan({ table: 500, box: 740, columns: 3, rows: 10 }), { scroll: false, expand: false });
  assert.deepEqual(W.plan({ table: 1188, box: 740, columns: 5, rows: 10 }), { scroll: true, expand: true });
  assert.deepEqual(W.plan({ table: 740, box: 740, columns: 14, rows: 118 }), { scroll: false, expand: true });
  assert.deepEqual(W.plan({ table: 740.6, box: 740, columns: 2, rows: 2 }), { scroll: false, expand: false }); // rounding
});

test('pinnable: a row-spanning cell anywhere rules out a fixed first column', () => {
  const row = (over) => ({ first: true, rowspan: false, cells: 4, ...over });
  assert.equal(W.pinnable([row(), row(), row()]), true);
  assert.equal(W.pinnable([row(), row({ rowspan: true }), row()]), false);
  assert.equal(W.pinnable([row(), row({ first: null }), row()]), false);
  assert.equal(W.pinnable([row(), row()]), false);
  assert.equal(W.pinnable([row({ cells: 1 }), row({ cells: 1 }), row()]), false);
});

test('latexOf unwraps the displaystyle group', () => {
  const math = (tex, alt) => ({ querySelector: () => (tex === null ? null : { textContent: tex }), getAttribute: () => alt });
  assert.equal(W.latexOf(math('{\\displaystyle x^{2}+1}')), 'x^{2}+1');
  assert.equal(W.latexOf(math(null, '{\\textstyle a}')), '{\\textstyle a}');
  assert.equal(W.latexOf(math(null, null)), '');
});
