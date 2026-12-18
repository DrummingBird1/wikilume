// `npm run canary [-- page …]`: does the installed extension still fit today's Wikipedia? Run by hand, before a release or when something looks
// wrong. This is the one check that visits the real site, so it is not part of `npm run e2e` or CI. It loads each article once per theme.
// Needs Chromium or Chrome for Testing (CHROME_PATH) and the internet.
// On each article it also makes a highlight, finds it again after a reload, cites the article and saves it for later; at the end the
// library's reading queue must hold those articles in order and move one. TOOLS=0 leaves the reading tools out.
'use strict';
const fs = require('fs');
const { startChrome, sleep } = require('../tests/e2e/harness');
const { CONTRAST, OVERFLOW } = require('../tests/e2e/measure');

const PAGES = {
  ww2: ['en', 'World_War_II', 'Aftermath'], fourier: ['en', 'Fourier_transform', 'Definition'], elements: ['en', 'List_of_chemical_elements', 'See_also'],
  election: ['en', '2020_United_States_presidential_election', 'Results'], einstein: ['en', 'Albert_Einstein', 'Death'], disambiguation: ['en', 'Mercury'],
  israel: ['he', 'ישראל', 'היסטוריה'], einstein_he: ['he', 'אלברט_איינשטיין', 'ביוגרפיה'], berlin: ['de', 'Berlin', 'Geschichte'], paris: ['fr', 'Paris', 'Histoire'],
  soseki: ['ja', '夏目漱石', '生涯'], cairo: ['ar', 'القاهرة'], beijing: ['zh', '北京市'], beijing_cn: ['zh', '北京市', null, 'zh-cn'], belgrade: ['sr', 'Београд', null, 'sr-el'], madrid: ['es', 'Madrid', 'Historia'],
  // very long, table-heavy and formula-heavy articles, and a second disambiguation page
  long: ['en', 'United_States', 'History'], long_ru: ['ru', 'Россия'], tables: ['en', 'List_of_countries_and_dependencies_by_population'],
  maxwell: ['en', "Maxwell's_equations"], math_he: ['he', 'משוואות_מקסוול'], disambiguation_fr: ['fr', 'Mercure'],
};
/** Checks that are not one article: `mobile`, `titles`, `edit`, `listen`. Named on the command line, or all with EXTRA=1 and no names. */
const EXTRA = ['mobile', 'titles', 'edit', 'listen'];
// an article whose shown title differs from its page name, on the wiki of each interface language
const TITLES = [['en', 'en', 'IPhone'], ['he', 'he', 'IOS'], ['es', 'es', 'IPhone'], ['fr', 'fr', 'IPhone'], ['de', 'de', 'IPhone'],
  ['pt-BR', 'pt', 'IPhone'], ['ru', 'ru', 'IPhone'], ['ja', 'ja', 'IPhone']];
const UI_WORD = { en: 'Listen', he: 'האזנה', es: 'Escuchar', fr: 'Écouter', de: 'Vorlesen', 'pt-BR': 'Ouvir', ru: 'Слушать', ja: '読み上げ' };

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
/** Highlight the first `n` long plain sentences of different paragraphs, one after another. Returns their texts. */
const MANY = (n) => `(async () => {
  const done = [];
  const ps = [...document.querySelectorAll('.wf-article .mw-parser-output p')].filter((p) => p.textContent.trim().length > 200 && !p.closest('table, .infobox, .navbox, .hatnote, figure'));
  for (const p of ps) {
    if (done.length >= ${n}) break;
    const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    let x;
    while ((x = w.nextNode()) && (x.data.trim().length < 70 || x.parentElement.closest('a, sup, math, .mwe-math-element, style, mark')));
    if (!x) continue;
    const from = x.data.search(/\\S/) + 10;
    const r = document.createRange();
    r.setStart(x, from);
    r.setEnd(x, from + 45);
    p.scrollIntoView({ block: 'center' });
    await new Promise((y) => setTimeout(y, 250));
    getSelection().removeAllRanges();
    getSelection().addRange(r);
    const text = r.toString().trim();
    document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    await new Promise((y) => setTimeout(y, 300));
    const bar = document.querySelector('.wf-hlbar');
    if (!bar || bar.hidden) continue;
    const before = document.querySelectorAll('mark.wf-hl').length;
    bar.querySelector('.wf-hl-dot').click();
    for (let i = 0; i < 40 && document.querySelectorAll('mark.wf-hl').length === before; i++) await new Promise((y) => setTimeout(y, 100));
    getSelection().removeAllRanges();
    done.push(text);
  }
  return done;
})()`;
/** Stand in for the speech engine inside the extension's world (headless browsers often have no Hebrew voice): every utterance
    "ends" after 400 ms, and the texts are recorded. */
const FAKE_SPEECH = `(() => {
  const voice = { name: 'Test Hebrew', lang: 'he-IL', localService: true, default: true, voiceURI: 'test-he' };
  const said = (window.__said = []);
  let timer = 0;
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: {
    getVoices: () => [voice], addEventListener() {}, removeEventListener() {}, speaking: false, paused: false, pending: false,
    speak(u) { said.push(u.text); this.speaking = true; timer = setTimeout(() => { this.speaking = false; u.onend && u.onend(); }, 400); },
    cancel() { clearTimeout(timer); this.speaking = false; }, pause() {}, resume() {},
  } });
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  return true;
})()`;
const CLS = `window.__cls = 0; window.__long = 0;
new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long += e.duration; }).observe({ type: 'longtask', buffered: true });`;

(async () => {
  const wanted = process.argv.slice(2).filter((a) => PAGES[a] || EXTRA.includes(a));
  const themes = process.env.THEMES ? process.env.THEMES.split(',') : ['dark', 'light'];
  const pdf = process.env.PDF_DIR;
  const served = new Map(); // address → page, for the one request the edit check answers itself
  const b = await startChrome({ real: true, intercept: (req) => served.has(req.url) && { body: served.get(req.url), headers: { 'Content-Type': 'text/html; charset=utf-8' } } });
  b.serveOnce = (u, html) => served.set(u, html);
  let bad = 0;
  const queued = []; // titles saved for later, in order
  const line = (ok, text) => { if (!ok) bad++; console.log((ok ? '  ok   ' : '  FAIL ') + text); };
  try {
    const tab = await b.newTab();
    await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: CLS });
    for (const name of wanted.length ? wanted.filter((a) => PAGES[a]) : Object.keys(PAGES)) {
      const [lang, title, section, variant] = PAGES[name];
      const url = `https://${lang}.wikipedia.org/${variant || 'wiki'}/${encodeURIComponent(title)}`;
      console.log(`\n${name}  ${lang} ${title}${variant ? ' (' + variant + ')' : ''}`);
      for (const theme of themes) {
        await b.setSettings({ theme });
        await tab.nav('about:blank', 200);
        await tab.nav(url, 7000);
        const missing = await tab.ev(SELECTORS);
        const none = name.startsWith('disambiguation') ? missing.filter((m) => m !== 'categories') : missing;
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
      if (process.env.TOOLS !== '0' && !name.startsWith('disambiguation') && name !== 'beijing_cn') {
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
    const extra = wanted.length ? process.argv.slice(2).filter((a) => EXTRA.includes(a)) : process.env.EXTRA === '1' ? EXTRA : [];
    for (const name of extra) await EXTRAS[name](b, tab, line, queued);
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
      const expected = queued.length + (extra.includes('edit') ? 1 : 0); // the edit check highlights one more article
      line(notes === expected, `library lists the highlights of ${notes} article(s), ${expected} expected`);
    }
    const errors = b.problems.filter((x) => /WikiLume|EXCEPTION/.test(x));
    line(!errors.length, 'no errors from the extension' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  } finally {
    await b.close();
  }
  console.log(bad ? `\n${bad} check(s) failed` : '\nWikipedia and the reader still agree');
  process.exitCode = bad ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });

const EXTRAS = {
  /** Mobile addresses. Since 2026 Wikipedia sends every m.wikipedia.org address to the main one (301) and serves phones its mobile skin
      (Minerva) there, by user agent. So the reader runs on both skins: with a desktop browser and with a phone, it must take over the
      page, keep it within the screen and raise no errors. */
  async mobile(b, tab, line) {
    console.log('\nmobile addresses');
    const PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Mobile Safari/537.36';
    for (const phone of [false, true]) {
      if (phone) {
        await tab.send('Emulation.setUserAgentOverride', { userAgent: PHONE, userAgentMetadata: { mobile: true, platform: 'Android', platformVersion: '14', architecture: '', model: 'Pixel 8', brands: [{ brand: 'Chromium', version: '156' }] } });
        await tab.send('Emulation.setDeviceMetricsOverride', { width: 412, height: 900, deviceScaleFactor: 2, mobile: true });
      }
      for (const u of ['https://en.m.wikipedia.org/wiki/Albert_Einstein', 'https://he.m.wikipedia.org/wiki/%D7%99%D7%A9%D7%A8%D7%90%D7%9C']) {
        const before = b.problems.filter((x) => /WikiLume|EXCEPTION/.test(x)).length;
        await tab.nav('about:blank', 200);
        await tab.nav(u, 7000);
        const r = await tab.ev(`({ host: location.hostname, skin: document.body.classList.contains('skin-minerva') ? 'mobile' : 'desktop', on: document.documentElement.classList.contains('wf-on'), toc: document.querySelectorAll('.wf-toc li').length, wide: document.documentElement.scrollWidth - innerWidth })`);
        const errors = b.problems.filter((x) => /WikiLume|EXCEPTION/.test(x)).length - before;
        line(!/\.m\./.test(r.host) && r.skin === (phone ? 'mobile' : 'desktop') && r.on && r.toc > 5 && r.wide <= 0 && !errors,
          `${phone ? 'phone' : 'desktop'} ${u}: ${JSON.stringify(r)}${errors ? ', ' + errors + ' error(s)' : ''}`);
      }
    }
    await tab.send('Emulation.setUserAgentOverride', { userAgent: '' });
    await tab.send('Emulation.clearDeviceMetricsOverride');
  },
  /** In each interface language: the shown title in the hero, the page name in the citation address, the interface in that language. */
  async titles(b, tab, line) {
    console.log('\ndisplay titles in every interface language');
    for (const [ui, wiki, page] of TITLES) {
      await b.setSettings({ uiLang: ui });
      await tab.nav('about:blank', 200);
      await tab.nav(`https://${wiki}.wikipedia.org/wiki/${page}`, 7000);
      const r = await tab.ev(`(async () => {
        const shown = document.getElementById('firstHeading').textContent.trim(), name = mw.config.get('wgPageName');
        const hero = (document.querySelector('.wf-title') || {}).textContent;
        const word = [...document.querySelectorAll('.wf-actions .wf-chip span')].map((s) => s.textContent);
        document.querySelector('.wf-cite-chip').click();
        for (let i = 0; i < 60 && !(document.querySelector('.wf-cite-text') || {}).textContent; i++) await new Promise((x) => setTimeout(x, 100));
        const apa = (document.querySelector('.wf-cite-text') || {}).textContent || '';
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        return { shown, name, hero, words: word, apa: apa.slice(0, 200), wide: document.documentElement.scrollWidth - innerWidth };
      })()`);
      const addr = decodeURIComponent((r.apa.match(/https:\/\/\S+/) || [''])[0]);
      line(r.hero && r.hero.trim() === r.shown && r.shown !== r.name.replace(/_/g, ' ') && addr.includes('title=' + r.name + '&') && r.apa.includes(r.shown) && r.words.includes(UI_WORD[ui]) && r.wide <= 0,
        `${ui} on ${wiki}: shown "${r.shown}", page "${r.name}", hero "${r.hero && r.hero.trim()}", address ${addr.slice(0, 90)}, words ${JSON.stringify(r.words)}`);
    }
    await b.setSettings({ uiLang: 'auto' });
  },
  /** Highlights made on an older revision of a busy article are found again on today's text, wherever their words still are. */
  async edit(b, tab, line) {
    const lang = 'en', page = process.env.EDIT_PAGE || 'Donald_Trump';
    const api = `https://${lang}.wikipedia.org/w/api.php?action=query&prop=revisions&titles=${encodeURIComponent(page)}&rvlimit=40&rvprop=ids|timestamp&format=json&formatversion=2`;
    const revs = (await (await fetch(api, { headers: { 'User-Agent': 'WikiLume-canary (test script)' } })).json()).query.pages[0].revisions;
    const old = revs[revs.length - 1];
    console.log(`\nhighlights across real edits: ${page}, revision ${old.revid} (${old.timestamp}) → today, ${revs.length - 1} edits apart`);
    const oldHtml = await (await fetch(`https://${lang}.wikipedia.org/w/index.php?title=${encodeURIComponent(page)}&oldid=${old.revid}`, { headers: { 'User-Agent': 'WikiLume-canary (test script)' } })).text();
    const url = `https://${lang}.wikipedia.org/wiki/${page}`;
    // serve the old revision at the article's own address, so the reader takes it over as it would have that day
    b.serveOnce(url, oldHtml);
    await tab.send('Fetch.enable', { patterns: [{ urlPattern: url, requestStage: 'Request' }] });
    await tab.nav('about:blank', 200);
    await tab.nav(url, 8000);
    await tab.send('Fetch.disable');
    const rev = await tab.ev(`mw.config.get('wgRevisionId')`);
    const made = await tab.ev(MANY(6));
    line(rev === old.revid && made.length >= 4, `old revision ${rev}: ${made.length} highlights made`);
    await tab.nav('about:blank', 200);
    await tab.nav(url, 9000);
    const now = await tab.ev(`(async () => { for (let i = 0; i < 60 && !document.querySelector('mark.wf-hl'); i++) await new Promise((x) => setTimeout(x, 100));
      const marks = {}; document.querySelectorAll('mark.wf-hl').forEach((m) => { const id = m.dataset.wfHl; marks[id] = (marks[id] || '') + m.textContent; });
      const text = document.querySelector('.wf-article .mw-parser-output').textContent.replace(/\\s+/g, ' ');
      return { rev: mw.config.get('wgRevisionId'), marks: Object.values(marks), text };
    })()`);
    const norm = (x) => x.replace(/\s+/g, ' ').trim();
    const stillThere = made.filter((x) => now.text.includes(norm(x)));
    const found = made.filter((x) => now.marks.some((m) => norm(m) === norm(x)));
    const lost = stillThere.filter((x) => !found.includes(x));
    line(now.rev !== rev && !lost.length, `today (${now.rev}): ${found.length} of ${made.length} found again; ${stillThere.length} still in the text; lost: ${JSON.stringify(lost)}`);
    const wrong = now.marks.filter((m) => !made.some((x) => norm(x) === norm(m)));
    line(!wrong.length, `no highlight lands on other words: ${JSON.stringify(wrong)}`);
    const listed = await b.ext(`chrome.storage.local.get(null).then((o) => Object.keys(o).filter((k) => k.startsWith('hl:') && k.includes('|${page}|')).length)`);
    line(listed === made.length, `all ${listed} highlights stay in storage (the library lists the ones not found)`);
  },
  /** Read aloud on a Hebrew article: the paragraph being read is marked, in view, and the player buttons point the right way. */
  async listen(b, tab, line) {
    console.log('\nread aloud, right to left');
    await tab.nav('about:blank', 200);
    await tab.nav('https://he.wikipedia.org/wiki/%D7%99%D7%A8%D7%95%D7%A9%D7%9C%D7%99%D7%9D', 7000);
    const real = await tab.ev(`speechSynthesis.getVoices().filter((v) => /^he|^iw/i.test(v.lang)).map((v) => v.name)`);
    if (!real.length) await tab.evExt(FAKE_SPEECH);
    const r = await tab.ev(`(async () => {
      const chip = [...document.querySelectorAll('.wf-actions .wf-chip')].find((c) => c.querySelector('span') && c.querySelector('span').textContent === 'האזנה');
      if (!chip) return { chip: false };
      chip.click();
      for (let i = 0; i < 40 && !document.querySelector('.wf-speaking'); i++) await new Promise((x) => setTimeout(x, 100));
      await new Promise((x) => setTimeout(x, 1000)); // the page scrolls the paragraph into view, smoothly
      const at = () => { const s = document.querySelector('.wf-speaking'); if (!s) return null; const r = s.getBoundingClientRect(); return { text: s.textContent.trim().slice(0, 40), dir: getComputedStyle(s).direction, top: Math.round(r.top), bottom: Math.round(r.bottom) }; };
      const first = at();
      const player = document.querySelector('.wf-player');
      const btns = player ? [...player.querySelectorAll('button')].map((x) => x.getAttribute('aria-label')) : [];
      const next = player && player.querySelectorAll('button')[2];
      const prevBox = player && player.querySelectorAll('button')[0].getBoundingClientRect(), nextBox = next && next.getBoundingClientRect();
      next && next.click();
      await new Promise((x) => setTimeout(x, 500));
      const second = at();
      await new Promise((x) => setTimeout(x, 2500));
      const later = at();
      return { chip: true, first, second, later, btns, prevRight: prevBox && nextBox && prevBox.left > nextBox.left, playerDir: player && player.dir || getComputedStyle(player).direction, h: innerHeight };
    })()`);
    const said = real.length ? null : await tab.evExt('window.__said.slice(0, 3)');
    line(r.chip && r.first && r.first.dir === 'rtl' && r.first.top >= 0 && r.first.bottom <= r.h + 1, `reading starts on a visible right-to-left paragraph (window ${r.h}px)${real.length ? ' (voice ' + real[0] + ')' : ' (stand-in voice)'}: ${JSON.stringify(r.first)}`);
    line(r.second && r.first && r.second.text !== r.first.text, `"next paragraph" moves on: ${JSON.stringify(r.second)}`);
    line(r.prevRight, `in Hebrew "previous" sits on the right of "next": ${JSON.stringify(r.btns)}`);
    line(!said || (said.length && /[\u0590-\u05FF]/.test(said[0])), `the voice is given the Hebrew text: ${JSON.stringify(said && said.map((x) => x.slice(0, 30)))}`);
    line(r.later && r.later.text !== r.second.text, `it goes on by itself to the next paragraph: ${JSON.stringify(r.later)}`);
    await tab.ev(`document.querySelector('.wf-player button[aria-label]:last-of-type') && [...document.querySelectorAll('.wf-player button')].pop().click()`);
  },
};
