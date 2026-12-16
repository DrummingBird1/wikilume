// `npm run canary [-- page …]`: does the installed extension still fit today's Wikipedia? Run by hand, before a release or when something looks
// wrong. This is the one check that visits the real site, so it is not part of `npm run e2e` or CI. It loads each article once per theme.
// Needs Chromium or Chrome for Testing (CHROME_PATH) and the internet.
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
const CLS = `window.__cls = 0; window.__long = 0;
new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long += e.duration; }).observe({ type: 'longtask', buffered: true });`;

(async () => {
  const wanted = process.argv.slice(2).filter((a) => PAGES[a]);
  const themes = process.env.THEMES ? process.env.THEMES.split(',') : ['dark', 'light'];
  const pdf = process.env.PDF_DIR;
  const b = await startChrome({ real: true });
  let bad = 0;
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
        line(c.under2 <= 1 && c.under45 / c.total < 0.02, `${theme}: contrast, ${c.total} texts, ${c.under2} under 2:1, ${c.under45} under 4.5:1`);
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
      await sleep(1000); // be a polite visitor
    }
    const errors = b.problems.filter((x) => /WikiLume|EXCEPTION/.test(x));
    line(!errors.length, 'no errors from the extension' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  } finally {
    await b.close();
  }
  console.log(bad ? `\n${bad} check(s) failed` : '\nWikipedia and the reader still agree');
  process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
