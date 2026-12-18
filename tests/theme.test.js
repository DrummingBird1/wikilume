// Run with: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/src/theme.js');
const TH = globalThis.WF.theme;

test('resolve: every setting against every system and Wikipedia preference', () => {
  for (const pref of ['day', 'night', 'os', null]) {
    for (const sys of [true, false]) {
      assert.equal(TH.resolve('auto', sys, pref), sys ? 'dark' : 'light');
      for (const fixed of ['light', 'sepia', 'dark', 'black']) assert.equal(TH.resolve(fixed, sys, pref), fixed);
    }
  }
  assert.equal(TH.resolve('wiki', false, 'night'), 'dark');
  assert.equal(TH.resolve('wiki', true, 'day'), 'light');
  assert.equal(TH.resolve('wiki', true, 'os'), 'dark');
  assert.equal(TH.resolve('wiki', false, 'os'), 'light');
  assert.equal(TH.resolve('wiki', true, null), 'light'); // a skin without a preference
  assert.equal(TH.resolve('nonsense', false, null), 'light');
});

test('classPatch leaves exactly one preference class, matching the theme', () => {
  for (const theme of ['light', 'sepia', 'dark', 'black']) {
    for (const start of ['day', 'night', 'os', null]) {
      const cls = new Set(['client-js', 'vector-toc-available'].concat(start ? [TH.PREFIX + start] : []));
      const p = TH.classPatch(cls, theme);
      p.remove.forEach((c) => cls.delete(c));
      p.add.forEach((c) => cls.add(c));
      const left = [...cls].filter((c) => c.startsWith(TH.PREFIX));
      assert.deepEqual(left, [TH.PREFIX + (TH.isDark(theme) ? 'night' : 'day')], theme + ' from ' + start);
      assert.ok(cls.has('client-js'));
      const again = TH.classPatch(cls, theme); // a second pass has nothing to do (the observer relies on this)
      assert.deepEqual(again, { remove: [], add: [] });
    }
  }
});

test('prefOf reads the preference and ignores look-alikes', () => {
  assert.equal(TH.prefOf(['a', 'skin-theme-clientpref-os']), 'os');
  assert.equal(TH.prefOf(['skin-theme-clientpref--excluded', 'skin-theme-clientpref-thumb-small']), null);
});

test('isNative: dark base colours mean the skin has a night mode', () => {
  assert.equal(TH.isNative('#101418'), true);
  assert.equal(TH.isNative(' rgb(16, 20, 24)'), true);
  assert.equal(TH.isNative('#fff'), false);
  assert.equal(TH.isNative(''), false); // legacy skins do not define the token
});

test('inkFor keeps readable text and picks the better ink for the rest', () => {
  const L = TH.luminance;
  assert.equal(TH.inkFor(L('#e6e8eb'), L('#121418')), null);
  assert.equal(TH.inkFor(L('#00008b'), L('#121418')), 'light'); // navy on the dark page
  assert.equal(TH.inkFor(L('#e6e8eb'), L('#80ffff')), 'dark'); // light text in a pastel cell
  assert.equal(TH.inkFor(null, L('#fff')), null);
});

test('parseColour reads the forms browsers print', () => {
  assert.deepEqual(TH.parseColour('#fff'), [255, 255, 255, 1]);
  assert.deepEqual(TH.parseColour('rgb(1, 2, 3)'), [1, 2, 3, 1]);
  assert.deepEqual(TH.parseColour('rgba(0, 0, 0, 0.5)'), [0, 0, 0, 0.5]);
  assert.equal(TH.parseColour('color(srgb 1 0 0)'), null);
});
