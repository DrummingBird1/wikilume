// Run with: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/src/stats.js');
const S = globalThis.WF.stats;

const min = (n) => n * 60000;
const D = (y, m, d) => new Date(y, m - 1, d, 15);

test('day keys are the reader’s own calendar days', () => {
  assert.equal(S.dayKey(new Date(2026, 0, 5, 0, 1)), '2026-01-05');
  assert.equal(S.dayKey(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});

test('a day adds time and counts each article once', () => {
  let d = S.addTo(undefined, 5000, 'en|A');
  d = S.addTo(d, 5000, 'en|A');
  d = S.addTo(d, 5000, 'en|B');
  assert.deepEqual(d, { ms: 15000, a: ['en|A', 'en|B'] });
  assert.deepEqual(S.addTo({ ms: 'x', a: 'nope' }, -5, ''), { ms: 0, a: [] }, 'stored data is cleaned');
});

test('the week starts on Monday', () => {
  assert.equal(S.dayKey(S.weekStart(D(2026, 12, 18))), '2026-12-14'); // a Friday
  assert.equal(S.dayKey(S.weekStart(D(2026, 12, 14))), '2026-12-14');
  assert.equal(S.dayKey(S.weekStart(D(2026, 12, 20))), '2026-12-14'); // Sunday
});

test('summary: today, this week, streaks, the year and the goal', () => {
  const days = {
    '2026-12-18': { ms: min(12), a: ['en|A', 'en|B'] },
    '2026-12-17': { ms: min(30), a: ['en|A'] },
    '2026-12-16': { ms: min(5), a: ['en|C'] },
    '2026-12-14': { ms: min(1), a: [] }, // the 15th is missing: the streak stops there
    '2026-12-01': { ms: min(20), a: ['en|D'] }, '2026-12-02': { ms: min(20), a: [] }, '2026-12-03': { ms: min(20), a: [] }, '2026-12-04': { ms: min(20), a: [] },
    '2025-06-01': { ms: min(90), a: ['en|OLD'] },
    '2026-12-10': { ms: 20000, a: [] }, // under a minute: does not count as a reading day
  };
  const s = S.summarize(days, D(2026, 12, 18), 20);
  assert.deepEqual(s.today, { ms: min(12), articles: 2 });
  assert.deepEqual(s.goal, { min: 20, pct: 60 });
  assert.deepEqual(s.week, { ms: min(48), articles: 3 });
  assert.equal(s.weeks.length, 8);
  assert.equal(s.weeks[7].start, '2026-12-14');
  assert.equal(s.streak, 3);
  assert.equal(s.best, 4);
  assert.deepEqual(s.year, { ms: min(12 + 30 + 5 + 1 + 80) + 20000, articles: 4, days: 8 });
});

test('the streak holds until the end of a day without reading yet', () => {
  const days = { '2026-12-17': { ms: min(5), a: [] }, '2026-12-16': { ms: min(5), a: [] } };
  assert.equal(S.summarize(days, D(2026, 12, 18), 0).streak, 2);
  assert.equal(S.summarize(days, D(2026, 12, 19), 0).streak, 0);
  assert.equal(S.summarize(days, D(2026, 12, 18), 0).goal, null);
  assert.equal(S.summarize(days, D(2026, 12, 18), 7).goal, null, 'only the offered goals');
});

test('streaks are counted over a change to summer time', () => {
  const days = { '2026-03-28': { ms: min(5), a: [] }, '2026-03-29': { ms: min(5), a: [] }, '2026-03-30': { ms: min(5), a: [] } };
  assert.equal(S.summarize(days, D(2026, 3, 30), 0).streak, 3);
  assert.equal(S.summarize(days, D(2026, 3, 30), 0).best, 3);
});

test('days older than the limit are dropped', () => {
  assert.deepEqual(S.tooOld(['stat:2025-01-01', 'stat:2026-12-01'], D(2026, 12, 18)), ['stat:2025-01-01']);
});

test('reading time is stored per day and merged from a backup', async () => {
  await S.add(min(2), 'en|A', D(2026, 12, 18));
  await S.add(min(1), 'en|A', D(2026, 12, 18));
  await S.merge({ '2026-12-18': { ms: min(1), a: [] }, '2026-12-17': { ms: min(9), a: ['en|B'] }, 'nonsense': { ms: 5 }, '2999-01-01': { ms: min(5) } });
  const all = await S.all();
  assert.deepEqual(Object.keys(all).sort(), ['2026-12-17', '2026-12-18']);
  assert.equal(all['2026-12-18'].ms, min(3), 'the longer time wins');
  await S.clear();
  assert.deepEqual(await S.all(), {});
});
