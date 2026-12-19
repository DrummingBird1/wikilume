// Needs the mock server (node tests/e2e/mock-server.js, or just run `npm run e2e`).
// The 2.0 reading tools in a real browser: the welcome page on a first install, highlights and notes (kept through an edit of the
// article), citing, reading stats, and the library's notes, stats, collections and reading queue.
'use strict';
const { MOCK_PORT, startChrome, makeExpect, sleep } = require('./harness');

const PAGE = `http://127.0.0.1:${MOCK_PORT}/wiki/Ada_Example`;
const QUOTE = 'the most complete account of the engine';

/** Select QUOTE in the article's own text and let the toolbar come up. */
const SELECT = `(async () => {
  const p = [...document.querySelectorAll('.wf-article .mw-parser-output > p')].find((x) => x.textContent.includes(${JSON.stringify(QUOTE)}));
  p.scrollIntoView({ block: 'center' });
  await new Promise((r) => setTimeout(r, 200));
  const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode()) && !n.data.includes(${JSON.stringify(QUOTE)}));
  const at = n.data.indexOf(${JSON.stringify(QUOTE)});
  const r = document.createRange();
  r.setStart(n, at);
  r.setEnd(n, at + ${QUOTE.length});
  getSelection().removeAllRanges();
  getSelection().addRange(r);
  document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 250));
  const bar = document.querySelector('.wf-hlbar');
  return { bar: !!bar && !bar.hidden, buttons: bar ? bar.querySelectorAll('button').length : 0, label: bar ? bar.getAttribute('aria-label') : '' };
})()`;
/** A real mouse click (press and release, as a person makes it) in the middle of the first element matching `sel`. */
async function mouseClick(tab, sel) {
  const p = await tab.ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  await sleep(150);
  await tab.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y });
  await tab.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1 });
  await tab.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 });
}
const MARKS = `(() => { const m = [...document.querySelectorAll('mark.wf-hl')]; return { n: new Set(m.map((x) => x.dataset.wfHl)).size, text: m.map((x) => x.textContent).join(''), cls: m[0] ? m[0].className : '' }; })()`;

(async () => {
  const { expect, report } = makeExpect();
  const browser = await startChrome();
  try {
    for (let i = 0; i < 20 && !browser.opened.length; i++) await sleep(250);
    expect('a first install opens the welcome page, once', browser.opened.length === 1 && /\/whatsnew\/whatsnew\.html\?welcome=1$/.test(browser.opened[0]), browser.opened);

    const tab = await browser.newTab(PAGE);
    const bar = await tab.ev(SELECT);
    expect('selecting text brings up the highlight toolbar (4 colours and a note)', bar.bar && bar.buttons === 5 && bar.label, bar);
    await tab.ev(`document.querySelectorAll('.wf-hlbar .wf-hl-dot')[1].click()`);
    const marked = await tab.until(`(${MARKS}).n === 1 && ${MARKS}`);
    expect('the highlight is drawn over exactly the selected words, in the chosen colour', marked && marked.text === QUOTE && /wf-hl-green/.test(marked.cls), marked);
    const same = await tab.ev(`document.querySelector('.wf-article').textContent.includes(${JSON.stringify(QUOTE)})`);
    expect('the article text is unchanged around the mark', same);

    // a note on the highlight, through the toolbar that a click on the mark opens
    await tab.ev(`document.querySelector('mark.wf-hl').click()`);
    const editBar = await tab.ev(`({ shown: !document.querySelector('.wf-hlbar').hidden, pressed: document.querySelector('.wf-hlbar [aria-pressed="true"]').className })`);
    expect('a click on a highlight offers its colour, note and removal', editBar.shown && /wf-hl-green/.test(editBar.pressed), editBar);
    await tab.ev(`[...document.querySelectorAll('.wf-hlbar .wf-hl-btn')][0].click()`);
    await tab.ev(`(() => { const a = document.querySelector('.wf-note-pop textarea'); a.value = 'Check this in the memoir'; document.querySelector('.wf-note-pop .wf-chip-main').click(); return true; })()`);
    const noted = await tab.until(`(() => { const m = document.querySelector('mark.wf-hl'); return m && m.title === 'Check this in the memoir' && m.classList.contains('wf-hl-noted'); })()`);
    expect('a note is saved with the highlight', noted);
    const chip = await tab.ev(`(() => { const c = document.querySelector('.wf-hl-chip'); return { shown: !c.hidden, text: c.textContent }; })()`);
    expect('the "Highlights" button shows how many the article has', chip.shown && /\(1\)/.test(chip.text), chip);

    // the same article after an edit that added a paragraph above it: the highlight is found again
    await tab.send('Network.setCookie', { name: 'wikilume-edited', value: '1', url: `http://127.0.0.1:${MOCK_PORT}` });
    await tab.nav(PAGE);
    const edited = await tab.ev(`!!document.querySelector('.wf-article').textContent.includes('A paragraph added in a later edit')`);
    const again = await tab.until(`(${MARKS}).n === 1 && ${MARKS}`);
    expect('after an edit above it, the highlight is found again on the same words', edited && again && again.text === QUOTE, { edited, again });
    await tab.send('Network.deleteCookies', { name: 'wikilume-edited', url: `http://127.0.0.1:${MOCK_PORT}` });

    // the panel lists it, and can jump to it
    await tab.ev(`document.querySelector('.wf-hl-chip').click()`);
    const panel = await tab.until(`(() => { const p = document.querySelector('.wf-hls'); return p && !p.hidden && { items: p.querySelectorAll('.wf-hl-item').length, note: (p.querySelector('.wf-hl-note') || {}).textContent }; })()`);
    expect('the highlights panel lists the highlight with its note', panel && panel.items === 1 && panel.note === 'Check this in the memoir', panel);
    await tab.ev(`document.querySelector('.wf-hls').querySelector('.wf-src').click()`);
    await sleep(900);
    const inView = await tab.ev(`(() => { const r = document.querySelector('mark.wf-hl').getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; })()`);
    expect('"where it says" scrolls to the highlight', inView);

    // cite: the revision on screen, copied in one click
    await tab.ev(`document.querySelector('.wf-cite-chip').click()`);
    const cite = await tab.until(`(() => { const p = document.querySelector('.wf-cite'); return p && !p.hidden && { styles: p.querySelectorAll('.wf-cite-seg button').length, text: p.querySelector('.wf-cite-text').textContent }; })()`);
    expect('the cite panel offers five styles and starts with APA', cite && cite.styles === 5 && /^Ada Example\. \(2026, October 3\)\. In Wikipedia\. https:\/\/127\.0\.0\.1\/w\/index\.php\?title=Ada_Example&oldid=123456789$/.test(cite.text), cite);
    await tab.ev(`[...document.querySelectorAll('.wf-cite-seg button')].find((b) => b.textContent === 'BibTeX').click()`);
    const bib = await tab.ev(`document.querySelector('.wf-cite-text').textContent`);
    expect('BibTeX names the revision and the access date', /^@misc\{wiki:Ada_Example_123456789,/.test(bib) && /accessed \d{1,2} [A-Z][a-z]+ 20\d\d/.test(bib), bib);
    await tab.send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'], origin: `http://127.0.0.1:${MOCK_PORT}` }).catch(() => null);
    await tab.ev(`document.querySelector('.wf-cite .wf-chip-main').click()`);
    const copied = (await tab.until(`navigator.clipboard.readText().then((x) => x, () => '')`, 3000) || '').replace(/\r\n/g, '\n'); // the Windows clipboard turns line ends into CRLF
    expect('"Copy citation" puts the citation on the clipboard', copied === bib, copied);

    // reading stats: a minute of use in front is counted for today
    await tab.ev(`document.querySelector('.wf-cite-chip').click()`);
    for (let i = 0; i < 8; i++) { await tab.ev(`window.dispatchEvent(new Event('scroll'))`); await sleep(4500); }
    await tab.ev(`document.dispatchEvent(new Event('visibilitychange'))`); // nothing to flush while visible; the 30 s flush has run
    const stats = await browser.ext(`chrome.storage.local.get(null).then((o) => Object.fromEntries(Object.entries(o).filter(([k]) => k.startsWith('stat:'))))`);
    const today = Object.values(stats)[0] || {};
    expect('reading time and the article are counted for today', Object.keys(stats).length === 1 && today.ms >= 30000 && today.a.length === 1 && today.a[0] === '127.0.0.1|Ada_Example', stats);
    // two tabs adding at the same moment: the background writes one after the other, so neither tick is lost
    const both = await browser.ext(`(async () => {
      const k = Object.keys(await chrome.storage.local.get(null)).find((x) => x.startsWith('stat:'));
      const before = (await chrome.storage.local.get(k))[k].ms;
      const send = (article) => new Promise((r) => chrome.runtime.sendMessage({ type: 'wf-stat', ms: 30000, article }, r));
      const answers = await Promise.all([send('127.0.0.1|One'), send('127.0.0.1|Two'), send(''), send('')]);
      const after = (await chrome.storage.local.get(k))[k];
      return { answers, added: after.ms - before, a: after.a };
    })()`);
    expect('four reading ticks sent at once all count', both.answers.every((x) => x === true) && both.added === 120000 && both.a.includes('127.0.0.1|One') && both.a.includes('127.0.0.1|Two'), both);

    // the library: notes, export, stats, collections and the queue
    await tab.ev(`document.querySelector('.wf-bm-chip').click()`);
    await sleep(400);
    await browser.ext(`(async () => {
      for (const k of ['Queue_A', 'Queue_B']) await WF.bookmarks.add({ host: '127.0.0.1', key: k, title: k.replace('_', ' '), added: Date.now() });
      for (const k of ['Queue_A', 'Queue_B', 'Ada_Example']) await WF.bookmarks.setList(WF.bookmarks.idFor('127.0.0.1', k), 'later', true);
      return true; })()`);
    const lib = await browser.newTab(`chrome-extension://${browser.extId}/library/library.html#notes`);
    await sleep(900);
    const notes = await lib.ev(`({ groups: document.querySelectorAll('.note-group').length, quote: (document.querySelector('.note-item blockquote') || {}).textContent, note: (document.querySelector('.note-item p') || {}).textContent, md: !document.getElementById('notesMd').hidden })`);
    expect('the library lists highlights and notes by article, with Markdown export', notes.groups === 1 && notes.quote === QUOTE && notes.note === 'Check this in the memoir' && notes.md, notes);
    const md = await lib.ev(`WF.notes.list().then((n) => WF.notes.toMarkdown(n, 'Highlights'))`);
    expect('the Markdown export holds the quote, the note and a link to the article', md.includes('> ' + QUOTE) && md.includes('Check this in the memoir') && /\(https:\/\/127\.0\.0\.1\/wiki\/Ada_Example\)/.test(md), md);

    await lib.ev(`[...document.querySelectorAll('#tabs button')][4].click()`);
    await sleep(300);
    const sv = await lib.ev(`({ cards: document.querySelectorAll('.card').length, weeks: document.querySelectorAll('.week').length, label: document.querySelector('.week:last-child').getAttribute('aria-label'), goal: document.getElementById('goal').options.length })`);
    expect('the stats tab shows the cards, 8 labelled weeks and the goal choice', sv.cards === 4 && sv.weeks === 8 && /\d/.test(sv.label) && sv.goal === 7, sv);
    await lib.ev(`(() => { const g = document.getElementById('goal'); g.value = '15'; g.dispatchEvent(new Event('change')); return true; })()`);
    await sleep(500);
    const goal = await lib.ev(`({ bar: !!document.querySelector('.card progress'), stored: null })`);
    const goalStored = await browser.ext(`chrome.storage.sync.get('goal').then((x) => x.goal)`);
    expect('a daily goal is saved and shown as progress', goal.bar && goalStored === 15, { goal, goalStored });

    await lib.ev(`[...document.querySelectorAll('#tabs button')][1].click()`);
    await sleep(300);
    const order = () => lib.ev(`[...document.querySelectorAll('#rows .wf-bm-item b')].map((b) => b.textContent)`);
    const q1 = await order();
    expect('the reading queue keeps the order things were added', JSON.stringify(q1) === JSON.stringify(['Queue A', 'Queue B', 'Ada Example']), q1);
    await lib.ev(`[...document.querySelectorAll('#rows .wf-bm-item')][2].querySelector('.step').click()`);
    await sleep(500);
    const q2 = await order();
    expect('"move up" changes the order of the queue', JSON.stringify(q2) === JSON.stringify(['Queue A', 'Ada Example', 'Queue B']), q2);
    await lib.ev(`(() => { const b = [...document.querySelectorAll('#rows .wf-bm-item')][1].querySelector('.step.down'); b.focus(); b.click(); return true; })()`);
    await sleep(500);
    const moved = await lib.ev(`({ order: [...document.querySelectorAll('#rows .wf-bm-item b')].map((b) => b.textContent), focus: (document.activeElement.closest('.wf-bm-item') || {}).textContent || '', cls: document.activeElement.className })`);
    expect('after "move down" the focus stays on the moved article', moved.order[2] === 'Ada Example' && moved.focus.includes('Ada Example') && /step/.test(moved.cls), moved);

    await lib.ev(`[...document.querySelectorAll('#tabs button')][0].click()`);
    await sleep(300);
    const dlg = await lib.ev(`(() => { [...document.querySelectorAll('#rows .wf-bm-item')].find((li) => li.textContent.includes('Ada Example')).querySelector('.coll').click(); return document.getElementById('collDlg').open; })()`);
    expect('"Collections" opens its dialog', dlg === true, dlg);
    await lib.ev(`(() => { document.getElementById('collNew').value = 'Mathematics, Reading group'; document.getElementById('collSave').click(); return true; })()`);
    await sleep(600);
    const coll = await lib.ev(`(async () => ({ open: document.getElementById('collDlg').open, options: [...document.getElementById('coll').options].map((o) => o.value), tags: [...document.querySelectorAll('.tags span')].map((s) => s.textContent) }))()`);
    expect('new collections are made from the dialog and shown on the bookmark', JSON.stringify(coll.options) === JSON.stringify(['', 'Mathematics', 'Reading group']) && coll.tags.join() === 'Mathematics,Reading group', coll);
    await lib.ev(`(() => { const c = document.getElementById('coll'); c.value = 'Mathematics'; c.dispatchEvent(new Event('change')); return true; })()`);
    const filtered = await order();
    expect('the collection filter shows only its bookmarks', JSON.stringify(filtered) === JSON.stringify(['Ada Example']), filtered);
    await lib.ev(`document.querySelector('#rows .wf-bm-item .read').click()`);
    await sleep(500);
    const read = await lib.ev(`({ done: document.querySelector('#rows .wf-bm-item').classList.contains('done'), pressed: document.querySelector('#rows .read').getAttribute('aria-pressed') })`);
    expect('an article can be marked as read', read.done && read.pressed === 'true', read);

    const support = await lib.ev(`[...document.querySelectorAll('footer a[href]')].map((a) => a.href)`);
    expect('the library links the WikiLume page on the Solvaris site and the three donation pages', ['solvaris-website.pages.dev/he/projects/wikilume/', 'ko-fi.com/solvaris1', 'buymeacoffee.com/solvaris', 'patreon.com/c/Solvaris'].every((u) => support.some((h) => h.includes(u))), support);

    // removing it from the reader takes it out everywhere
    await tab.nav(PAGE);
    await tab.until(`document.querySelector('mark.wf-hl')`);
    await mouseClick(tab, 'mark.wf-hl');
    await sleep(400); // longer than the toolbar's selection check after mouseup
    const realBar = await tab.ev(`(() => { const b = document.querySelector('.wf-hlbar'); return !b.hidden && b.querySelectorAll('button').length; })()`);
    expect('a real mouse click on a highlight keeps its toolbar open', realBar === 6, realBar);
    await tab.ev(`[...document.querySelectorAll('.wf-hlbar .wf-hl-btn')].pop().click()`);
    const gone = await tab.until(`!document.querySelector('mark.wf-hl') && document.querySelector('.wf-hl-chip').hidden`);
    const left = await browser.ext(`chrome.storage.local.get(null).then((o) => Object.keys(o).filter((k) => k.startsWith('hl:')).length)`);
    expect('removing a highlight takes away the mark and the stored entry', gone && left === 0, { gone, left });

    // a highlight across a formula: the formula keeps its own markup, and its hidden LaTeX is not part of the quote
    const fx = await tab.ev(`(async () => {
      const p = [...document.querySelectorAll('.wf-article p')].find((x) => x.textContent.startsWith('Inline formula:'));
      p.scrollIntoView({ block: 'center' });
      await new Promise((r) => setTimeout(r, 200));
      const r = document.createRange();
      r.setStart(p.firstChild, 0);
      r.setEnd(p.lastChild, p.lastChild.data.length);
      getSelection().removeAllRanges();
      getSelection().addRange(r);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
      await new Promise((r) => setTimeout(r, 250));
      document.querySelector('.wf-hlbar .wf-hl-dot').click();
      // the marks are drawn when the storage change arrives
      for (let i = 0; i < 40 && !p.querySelector('mark.wf-hl'); i++) await new Promise((r) => setTimeout(r, 100));
      const math = p.querySelector('math');
      return { marks: p.querySelectorAll('mark.wf-hl').length, inMath: math.querySelectorAll('mark').length, mi: math.querySelectorAll('mi').length };
    })()`);
    const fxQuote = await browser.ext(`chrome.storage.local.get(null).then((o) => Object.entries(o).filter(([k]) => k.startsWith('hl:')).map(([, v]) => v.quote).join('|'))`);
    expect('a highlight across a formula leaves the formula intact and keeps its LaTeX out of the quote', fx.marks >= 2 && fx.inMath === 0 && fx.mi === 1 && /^Inline formula: +and a wide one:$/.test(fxQuote), { fx, fxQuote });

    // switched off: no toolbar
    await browser.setSettings({ highlights: false });
    await sleep(300);
    const off = await tab.ev(SELECT);
    expect('with highlighting switched off, selecting text shows no toolbar', !off.bar, off);
    expect('no console errors or exceptions', browser.problems.length === 0, browser.problems);
  } catch (e) {
    console.error('E2E ERROR', e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
  if (!process.exitCode) process.exitCode = report('chrome-reading');
})();
