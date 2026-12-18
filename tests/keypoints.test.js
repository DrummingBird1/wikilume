// Run with: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/src/timeline.js');
require('../extension/src/keypoints.js');
const K = globalThis.WF.keypoints;

const en = [
  { section: '', text: 'Ada Example was a fictional mathematician known for her notes on the analytical engine. She lived in London for most of her life and wrote letters.' },
  { section: '', text: 'Her notes contain an algorithm for the engine, often called the first published program.' },
  { section: 'Early life', text: 'Example was born in London in 1815 to a family of writers and engineers. It rained. Her tutors taught her mathematics from an early age.' },
  { section: 'Work', text: 'The notes on the analytical engine describe how an algorithm could compute numbers on the machine. Critics, however, disagreed:' },
  { section: 'Legacy', text: 'The algorithm in her notes is studied by historians of mathematics and of the engine to this day.' },
  { section: 'References', text: 'Example, Charles (1840). Notes on the analytical engine and its algorithm. London: Fictional Press and company.' },
];

test('points are exact quotes, in order, one per section, never from the references', () => {
  const p = K.pick(en, { title: 'Ada Example', max: 5 });
  assert.ok(p.length >= 4, JSON.stringify(p));
  assert.equal(p[0].text, 'Ada Example was a fictional mathematician known for her notes on the analytical engine.');
  const whole = en.map((b) => b.text).join('\n');
  p.forEach((x) => assert.ok(whole.includes(x.text), x.text));
  assert.ok(!p.some((x) => x.section === 'References'));
  for (const s of ['Early life', 'Work', 'Legacy']) assert.ok(p.filter((x) => x.section === s).length <= 1);
  assert.ok(!p.some((x) => /:$|^It rained/.test(x.text)));
});

test('one section can be asked for on its own', () => {
  const p = K.pick(en, { title: 'Ada Example', section: 'Early life' });
  assert.ok(p.length >= 1 && p.every((x) => x.section === 'Early life'));
});

test('Hebrew and Japanese work', () => {
  const he = [{ section: '', text: 'עדה דוגמה הייתה מתמטיקאית בדיונית שכתבה הערות על המכונה האנליטית של דוגמה. היא חיה בלונדון.' }, { section: 'חייה', text: 'עדה נולדה בלונדון ולמדה מתמטיקה מגיל צעיר אצל מורים פרטיים שלימדו על המכונה האנליטית.' }];
  assert.equal(K.pick(he, { title: 'עדה דוגמה' }).length, 2);
  const ja = [{ section: '', text: '夏目漱石は、日本の小説家、評論家、英文学者、俳人である。代表作は『吾輩は猫である』『坊っちゃん』などで、広く読まれている。' }, { section: '生涯', text: '漱石は江戸の牛込馬場下に生まれ、幼少期に養子に出された後、生家に戻ったとされている小説家である。' }];
  assert.ok(K.pick(ja, { title: '夏目漱石' }).length >= 2);
});

test('an empty article gives no points', () => assert.deepEqual(K.pick([], { title: 'x' }), []));

test('source finds the sentence behind a paraphrase and admits when there is none', () => {
  const s = K.source('Her notes describe an algorithm that the analytical engine could compute', en);
  assert.equal(s.section, 'Work');
  assert.equal(K.source('Bananas ripen faster beside apples and oranges', en), null);
});
