// Coming back to an article: the exact paragraph, whatever happened to the window, the font or the text; and the library page.
'use strict';
const { MOCK_PORT, startChrome, makeExpect, sleep } = require('./harness');

const BASE = `http://127.0.0.1:${MOCK_PORT}`;
const PAGE = BASE + '/wiki/Ada_Example';

(async () => {
  const { expect, report } = makeExpect();
  const browser = await startChrome();
  try {
    const tab = await browser.newTab();
    const size = (width, height = 900) => tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const go = async (url = PAGE) => { await tab.nav(url, 1600); };
    // stop with the third paragraph of section 4 under the header, 30% read
    const stop = `(async () => {
      let p = document.getElementById('History_4').parentElement; for (let i = 0; i < 3; i++) p = p.nextElementSibling;
      const r = p.getBoundingClientRect();
      window.scrollTo({ top: scrollY + r.top + r.height * 0.3 - 78, behavior: 'instant' });
      await new Promise((r) => setTimeout(r, 1200)); return p.textContent.slice(0, 40); })()`;
    // a busy machine may stop drawing the page for seconds: wait until it draws again and the scroll has come to rest
    const rest = `(async () => { const frame = () => new Promise((r) => requestAnimationFrame(r)); let y = -1; for (let same = 0; same < 5;) { await frame(); await new Promise((r) => setTimeout(r, 100)); same = scrollY === y ? same + 1 : 0; y = scrollY; } })()`;
    const chipThere = `!!document.querySelector('.wf-continue-chip')`; // the saved place is read after the first paint
    const back = `(async () => {
      const chip = document.querySelector('.wf-continue-chip'); if (!chip) return null;
      chip.click(); await ${rest};
      let p = document.getElementById('History_4').parentElement; for (let i = 0; i < 3; i++) p = p.nextElementSibling;
      const r = p.getBoundingClientRect();
      return Math.round(r.top + r.height * 0.3 - 78); })()`; // how far from where the reader was, in px

    await size(1500);
    await go();
    await tab.ev(stop);
    const here = `(() => { let p = document.getElementById('History_4').parentElement; for (let i = 0; i < 3; i++) p = p.nextElementSibling; const r = p.getBoundingClientRect(); return Math.round(r.top + r.height * 0.3 - 78); })()`;
    for (const w of [1000, 420, 1500]) {
      await size(w);
      await sleep(500);
      const off = await tab.ev(here);
      expect(`resizing the window to ${w} px keeps the line being read in place`, Math.abs(off) <= 40, off);
    }
    await browser.setSettings({ size: 26 });
    await sleep(500);
    const bigger = await tab.ev(here);
    // a timer may come before the browser's next frame: the place has to be right as soon as the new size is on the page
    const atOnce = await tab.ev(`(() => { const r = [...document.querySelectorAll('.wf-range-row input')][0]; r.value = 16; r.dispatchEvent(new Event('input', { bubbles: true })); return ${here}; })()`);
    expect('changing the size from the menu moves nothing, not even for one frame', Math.abs(atOnce) <= 40, atOnce);
    await browser.setSettings({ size: 26 });
    await sleep(700);
    expect('a bigger text keeps the line being read in place', Math.abs(bigger) <= 40, bigger);
    await browser.setSettings({ size: 18 });
    await sleep(900);
    for (const [what, w, settings] of [['the same window', 1500, {}], ['a narrow window', 900, {}], ['a phone-sized window', 420, {}], ['another font and size', 1500, { font: 'sans', size: 24 }], ['wide lines and a relaxed spacing', 1300, { font: 'serif', size: 15, width: 'wide', line: 'relaxed' }]]) {
      await browser.setSettings(settings);
      await size(w);
      await sleep(500); // the open page settles before it is left
      await go();
      await tab.until(chipThere);
      const off = await tab.ev(back);
      expect(`continue reading lands on the same line in ${what}`, off !== null && Math.abs(off) <= 40, off);
      await sleep(900); // the new position is the same place again
    }
    await browser.setSettings({ font: 'serif', size: 18, width: 'medium', line: 'normal' });
    await size(1500);

    // a record written by version 1.x has only a percentage
    await browser.ext(`chrome.storage.local.set({ 'hist:127.0.0.1|Wide_Test': { host: '127.0.0.1', key: 'Wide_Test', title: 'Wide Test', ts: 5, pct: 50 } }).then(() => true)`);
    await go(BASE + '/wiki/Wide_Test');
    await tab.until(chipThere);
    const old = await tab.ev(`(async () => { const c = document.querySelector('.wf-continue-chip'); if (!c) return null; c.click(); await ${rest}; return Math.round(100 * scrollY / (document.documentElement.scrollHeight - innerHeight)); })()`);
    expect('a 1.x record still continues at its percentage', old !== null && Math.abs(old - 50) <= 2, old);

    // history switched off: nothing is written
    await browser.setSettings({ history: false });
    await sleep(1000); // the open page may still be finishing a save from before the switch
    await browser.ext(`chrome.storage.local.clear().then(() => true)`);
    await go();
    await tab.ev(stop);
    const none = await browser.ext(`chrome.storage.local.get(null).then((x) => Object.keys(x).length)`);
    expect('with the history switched off nothing is remembered', none === 0, none);
    await browser.setSettings({ history: true });

    // read later, from the page
    await go();
    await tab.ev(`[...document.querySelectorAll('.wf-menu .wf-btn')].find((b) => b.parentElement.querySelector('.wf-bm-pop')).click()`);
    await tab.ev(`document.querySelector('.wf-bm-later').click()`);
    await tab.until(`document.querySelector('.wf-bm-later').getAttribute('aria-pressed') === 'true'`);
    const later = await tab.ev(`({ pressed: document.querySelector('.wf-bm-later').getAttribute('aria-pressed'), saved: document.querySelector('.wf-bm-chip').classList.contains('saved') })`);
    expect('"read later" saves the article and marks it', later.pressed === 'true' && later.saved, later);

    // the same button pressed before the saved list has been read: the bookmark must stay
    const early = await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `new MutationObserver((r, o) => { const b = document.querySelector('.wf-bm-later'); if (b) { o.disconnect(); window.wfEarly = true; b.click(); } }).observe(document, { childList: true, subtree: true })` });
    await go();
    const kept = { clicked: await tab.ev('window.wfEarly === true'), bm: await browser.ext(`chrome.storage.local.get('bm:127.0.0.1|Ada_Example').then((x) => Object.values(x))`) };
    await tab.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: (early.result || early).identifier });
    expect('pressing "read later" while the page is still loading never removes the bookmark', kept.clicked && kept.bm.length === 1 && !(kept.bm[0].lists || []).includes('later'), kept);
    await browser.ext(`chrome.storage.local.remove('bm:127.0.0.1|Ada_Example').then(() => true)`);
    await tab.ev(`document.querySelector('.wf-bm-later').click()`);
    await tab.until(`document.querySelector('.wf-bm-later').getAttribute('aria-pressed') === 'true'`);

    // the library
    await browser.ext(`chrome.storage.local.set(Object.fromEntries(Array.from({ length: 60 }, (_, i) => ['bm:en.wikipedia.org|Page_' + i, { host: 'en.wikipedia.org', key: 'Page_' + i, title: 'Page ' + i, desc: 'Number ' + i, thumb: '', added: 1000 + i }]).concat([['hist:he.wikipedia.org|ירח', { host: 'he.wikipedia.org', key: 'ירח', title: 'ירח', ts: 9, pct: 42 }]]))).then(() => true)`);
    const lib = await browser.newTab();
    await lib.nav(`chrome-extension://${browser.extId}/library/library.html`, 900);
    await lib.until(`document.querySelectorAll('#rows li').length > 0 && document.querySelectorAll('#tabs button').length > 1`);
    const first = await lib.ev(`({ tabs: [...document.querySelectorAll('#tabs button')].map((b) => b.textContent), rows: document.querySelectorAll('#rows li').length, top: document.querySelector('#rows b').textContent })`);
    expect('the library lists everything that was saved', first.rows === 61 && /61/.test(first.tabs[0]) && /1/.test(first.tabs[1]), first);
    const found = await lib.ev(`(async () => { const q = document.getElementById('q'); q.value = 'number 42'; q.dispatchEvent(new Event('input')); const one = document.querySelectorAll('#rows li').length; q.value = ''; q.dispatchEvent(new Event('input'));
      const s = document.getElementById('sort'); s.value = 'old'; s.dispatchEvent(new Event('change')); const oldest = document.querySelector('#rows b').textContent; return { one, oldest }; })()`);
    expect('search and sorting work in the library', found.one === 1 && found.oldest === 'Page 0', found);
    await lib.ev(`document.querySelector('#rows .later').click()`);
    await lib.until(`document.querySelector('#rows .later').getAttribute('aria-pressed') === 'true'`);
    const marked = await lib.ev(`(() => { document.querySelectorAll('#tabs button')[1].click(); return [...document.querySelectorAll('#rows b')].map((b) => b.textContent); })()`);
    expect('an article can be put on "read later" in the library', marked.includes('Page 0') && marked.length === 2, marked);
    const visits = await lib.ev(`(() => { document.querySelectorAll('#tabs button')[2].click(); const p = document.querySelector('#rows progress'); return { n: document.querySelectorAll('#rows li').length, pct: p && p.value }; })()`);
    expect('the history shows how far each article was read', visits.n === 1 && visits.pct === 42, visits);
    const asked = await lib.ev(`(async () => { document.getElementById('clear').click(); const ask = !document.getElementById('ask').hidden; document.getElementById('askNo').click(); const kept = document.querySelectorAll('#rows li').length; document.getElementById('clear').click(); document.getElementById('askYes').click(); for (let i = 0; i < 40 && document.querySelector('#rows li'); i++) await new Promise((r) => setTimeout(r, 100)); return { ask, kept, left: document.querySelectorAll('#rows li').length }; })()`);
    expect('clearing the history asks first', asked.ask && asked.kept === 1 && asked.left === 0, asked);
    await lib.ev(`document.querySelectorAll('#tabs button')[5].click()`);
    expect('the backup tab opens', await lib.ev(`!document.getElementById('panelBackup').hidden && document.getElementById('save').textContent.length > 3`));
    const round = await lib.ev(`(async () => { await chrome.storage.local.remove('bm:127.0.0.1|Ada_Example'); const before = JSON.stringify(await WF.bookmarks.list()); const file = await WF.backup.exportAll(); await chrome.storage.local.clear(); const r = await WF.backup.importAll(file, true); return { same: before === JSON.stringify(await WF.bookmarks.list()), r }; })()`);
    expect('a backup brings every bookmark back as it was', round.same && round.r.added === 60, round);
    lib.close();

    expect('no console errors or exceptions', browser.problems.length === 0, browser.problems);
  } catch (e) {
    console.error('E2E ERROR', e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
  if (!process.exitCode) process.exitCode = report('chrome-return');
})();
