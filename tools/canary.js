// `npm run canary [-- page …]`: does the installed extension still fit today's Wikipedia? Run by hand, before a release or when something looks
// wrong. This is the one check that visits the real site, so it is not part of `npm run e2e` or CI. It loads each article once per theme.
// Needs Chromium or Chrome for Testing (CHROME_PATH) and the internet.
// On each article it also makes a highlight, finds it again after a reload, cites the article and saves it for later; at the end the
// library's reading queue must hold those articles in order and move one. TOOLS=0 leaves the reading tools out.
'use strict';
const fs = require('fs');
const { startChrome, sleep } = require('../test/e2e/harness');
const { CONTRAST, OVERFLOW } = require('../test/e2e/measure');

const PAGES = {
  ww2: ['en', 'World_War_II', 'Aftermath'], fourier: ['en', 'Fourier_transform', 'Definition'], elements: ['en', 'List_of_chemical_elements', 'See_also'],
  election: ['en', '2020_United_States_presidential_election', 'Results'], einstein: ['en', 'Albert_Einstein', 'Death'], disambiguation: ['en', 'Mercury'],
  israel: ['he', 'ישראל', 'היסטוריה'], einstein_he: ['he', 'אלברט_איינשטיין', 'ביוגרפיה'], berlin: ['de', 'Berlin', 'Geschichte'], paris: ['fr', 'Paris', 'Histoire'],
  soseki: ['ja', '夏目漱石', '生涯'], cairo: ['ar', 'القاهرة'], beijing: ['zh', '北京市'], beijing_cn: ['zh', '北京市', null, 'zh-cn'], belgrade: ['sr', 'Београд', null, 'sr-el'], madrid: ['es', 'Madrid', 'Historia'],
};

const SELECTORS = `(() => {
  const S = { text: '#mw-content-text .mw-parser-output', headings: '.wf-article .mw-heading > h2[id]', description: '.wf-desc:not(:empty)', date: '.wf-meta span:nth-child(2):not([hidden])', languages: '.interlanguage-link a[hreflang]', categories: '.wf-footer #catlinks', preference: 'html[class*="skin-theme-clientpref-"]' };
  return Object.keys(S).filter((k) => !document.querySelector(S[k])).concat(document.documentElement.classList.contains('wf-on') ? [] : ['READER OFF']);
})()`;
/** Select ~40 characters inside one text node of the first long lead paragraph and highlight them. Returns what happened. */
const HIGHLIGHT = `(async () => {
  const ps = [...document.querySelectorAll('.wf-article .mw-parser-output p')] // live articles keep paragraphs inside <section>
    .filter((p) => p.textContent.trim().length > 120 && !p.closest('table, .infobox, .navbox, .hatnote, figure'));
  for (const p of ps) {
    const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode()) && (n.data.trim().length < 60 || n.parentElement.closest('a, sup, math, .mwe-math-element, style')));
    if (!n) continue;
    const from = n.data.search(/\S/) + 5;
    const r = document.createRange();
    r.setStart(n, from);
    r.setEnd(n, from + 40);
    p.scrollIntoView({ block: 'center' });
    await new Promise((x) => setTimeout(x, 300));
    getSelection().removeAllRanges();
    getSelection().addRange(r);
    const text = r.toString().trim();
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    await new Promise((x) => setTimeout(x, 300));
    const bar = document.querySelector('.wf-hlbar');
    if (!bar || bar.hidden) return { text, bar: false };
    bar.querySelector('.wf-hl-dot').click();
    for (let i = 0; i < 40 && !document.querySelector('mark.wf-hl'); i++) await new Promise((x) => setTimeout(x, 100));
    return { text, bar: true, mark: [...document.querySelectorAll('mark.wf-hl')].map((m) => m.textContent).join('') };
  }
  return { text: '', bar: false, why: 'no plain text paragraph' };
})()`;
const MARK = `(async () => { for (let i = 0; i < 60 && !document.querySelector('mark.wf-hl'); i++) await new Promise((x) => setTimeout(x, 100));
  return [...document.querySelectorAll('mark.wf-hl')].map((m) => m.textContent).join(''); })()`;
const CITE = `(async () => {
  document.querySelector('.wf-cite-chip').click();
  for (let i = 0; i < 60 && !(document.querySelector('.wf-cite-text') || {}).textContent; i++) await new Promise((x) => setTimeout(x, 100));
  const apa = (document.querySelector('.wf-cite-text') || {}).textContent || '';
  [...document.querySelectorAll('.wf-cite-seg button')].find((b) => b.textContent === 'BibTeX').click();
  await new Promise((x) => setTimeout(x, 200));
  return { apa, bib: document.querySelector('.wf-cite-text').textContent };
})()`;
const CLS = `window.__cls = 0; window.__long = 0;
new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long += e.duration; }).observe({ type: 'longtask', buffered: true });`;

(async () => {
  const wanted = process.argv.slice(2).filter((a) => PAGES[a]);
  const themes = process.env.THEMES ? process.env.THEMES.split(',') : ['dark', 'light'];
  const pdf = process.env.PDF_DIR;
  const b = await startChrome({ real: true });
  let bad = 0;
  const queued = []; // titles saved for later, in order
  const line = (ok, text) => { if (!ok) bad++; console.log((ok ? '  ok   ' : '  FAIL ') + text); };
  try {
    const tab = await b.newTab();
    await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: CLS });
    for (const name of wanted.length ? wanted : Object.keys(PAGES)) {
      const [lang, title, section, variant] = PAGES[name];
      const url = `https://${lang}.wikipedia.org/${variant || 'wiki'}/${encodeURIComponent(title)}`;
      console.log(`\n${name}  ${lang} ${title}${variant ? ' (' + variant + ')' : ''}`);
      for (const theme of themes) {
        await b.setSettings({ theme });
        await tab.nav('about:blank', 200);
        await tab.nav(url, 7000);
        const missing = await tab.ev(SELECTORS);
        const none = name === 'disambiguation' ? missing.filter((m) => m !== 'categories') : missing;
        line(!none.length, `${theme}: page contract${none.length ? ' – missing ' + none.join(', ') : ''}`);
        if (missing.includes('READER OFF')) continue;
        const c = await tab.ev(CONTRAST);
        line(c.under2 <= 1 && c.under45 / c.total < 0.03, `${theme}: contrast, ${c.total} texts, ${c.under2} under 2:1, ${c.under45} under 4.5:1`);
        if (process.env.V) c.worst.forEach((w) => console.log('         ' + JSON.stringify(w)));
        const o = await tab.ev(OVERFLOW);
        line(o.page <= 0 && o.math === 0, `${theme}: nothing sticks out (page ${o.page}px, formulas ${o.math})`);
        const p = await tab.ev('({ cls: window.__cls, long: window.__long, api: performance.getEntriesByType("resource").filter((e) => /\\/w\\/(api|rest)\\.php|rest_v1|wikidata/.test(e.name)).length })');
        line(p.cls <= 0.05, `${theme}: layout shift ${p.cls.toFixed(3)}, long tasks ${Math.round(p.long)} ms, API requests by the whole page ${p.api}`);
        if (pdf) {
          const r = await tab.send('Page.printToPDF', { printBackground: true });
          if (r.result) fs.writeFileSync(`${pdf}/${name}-${theme}.pdf`, Buffer.from(r.result.data, 'base64'));
        }
      }
      if (section) {
        await tab.nav('about:blank', 200);
        await tab.nav(url + '#' + encodeURIComponent(section), 6000);
        const r = await tab.ev(`(() => { const h = document.getElementById(${JSON.stringify(section)}); const a = [...document.querySelectorAll('.wf-toc li.active')].pop(); return h ? { top: Math.round(h.getBoundingClientRect().top), active: a && a.firstElementChild.textContent, text: h.textContent } : null; })()`);
        line(!!r && Math.abs(r.top - 78) <= 4 && r.active === r.text, `#${section}: ${JSON.stringify(r)}`);
      }
      // the reading tools once per article (beijing_cn is the same article as beijing, in another script)
      if (process.env.TOOLS !== '0' && name !== 'disambiguation' && name !== 'beijing_cn') {
        await tab.nav('about:blank', 200);
        await tab.nav(url, 7000);
        const hl = await tab.ev(HIGHLIGHT);
        line(hl.bar && hl.mark === hl.text && hl.text.length > 20, `highlight: ${JSON.stringify(hl)}`);
        if (hl.bar) {
          await tab.nav(url, 7000);
          const again = await tab.ev(MARK);
          line(again === hl.text, `highlight found again after a reload: ${JSON.stringify(again)}`);
        }
        const c = await tab.ev(CITE);
        const decoded = decodeURIComponent(c.apa);
        line(/oldid=\d+$/.test(c.apa) && decoded.includes(title.replace(/ /g, '_')) && /^@misc\{/.test(c.bib) && /oldid=\d+/.test(c.bib), `cite: ${c.apa.slice(0, 140)}`);
        await tab.ev(`document.querySelector('.wf-bm-chip').click()`);
        await sleep(500);
        queued.push(await b.ext(`chrome.storage.local.get(null).then(async (o) => {
          const k = Object.keys(o).filter((x) => x.startsWith('bm:') && !${JSON.stringify(queued)}.includes(o[x].title)).pop();
          if (!k) return '';
          await WF.bookmarks.setList(k, 'later', true);
          return o[k].title; })`));
      }
      await sleep(1000); // be a polite visitor
    }
    if (queued.length > 1) {
      const lib = await b.newTab(`chrome-extension://${b.extId}/library/library.html#later`);
      await sleep(1200);
      const order = () => lib.ev(`[...document.querySelectorAll('#rows .wf-bm-item b')].map((x) => x.textContent)`);
      const q1 = await order();
      line(JSON.stringify(q1) === JSON.stringify(queued), `reading queue in the order saved: ${JSON.stringify(q1)}`);
      await lib.ev(`document.querySelectorAll('#rows .wf-bm-item')[1].querySelector('.step.up').click()`);
      await sleep(600);
      const q2 = await order();
      line(q2[0] === queued[1] && q2[1] === queued[0], `"move up" in the queue: ${JSON.stringify(q2)}`);
      const notes = await lib.ev(`(async () => { location.hash = 'notes'; document.querySelectorAll('#tabs button')[3].click(); await new Promise((x) => setTimeout(x, 600)); return document.querySelectorAll('.note-group').length; })()`);
      line(notes === queued.length, `library lists the highlights of ${notes} article(s)`);
    }
    const errors = b.problems.filter((x) => /WikiLume|EXCEPTION/.test(x));
    line(!errors.length, 'no errors from the extension' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  } finally {
    await b.close();
  }
  console.log(bad ? `\n${bad} check(s) failed` : '\nWikipedia and the reader still agree');
  process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
