// Milestone checks on the installed extension: colours against every Wikipedia preference, paper, #fragments, stable layout, and what
// the reader asks Wikimedia for.
'use strict';
const { MOCK_PORT, startChrome, makeExpect, sleep } = require('./harness');
const { CONTRAST } = require('./measure');

const BASE = `http://127.0.0.1:${MOCK_PORT}`;
const PAGE = BASE + '/wiki/Wide_Test';

(async () => {
  const { expect, report } = makeExpect();
  const browser = await startChrome();
  try {
    const tab = await browser.newTab();
    const pref = async (p) => (p === 'day'
      ? tab.send('Network.deleteCookies', { name: 'enwikimwclientpreferences', url: BASE })
      : tab.send('Network.setCookie', { name: 'enwikimwclientpreferences', value: 'skin-theme-clientpref-' + p, url: BASE }));

    // colours: every theme × every preference saved on Wikipedia
    for (const theme of ['light', 'sepia', 'dark', 'black']) {
      await browser.setSettings({ theme });
      for (const p of ['day', 'night', 'os']) {
        await pref(p);
        await tab.nav(PAGE, 1500);
        const c = await tab.ev(CONTRAST);
        const s = await tab.ev(`(() => { const h = document.querySelector('.wf-article h2'); return { cls: document.documentElement.className.match(/skin-theme-clientpref-\\w+/g), heading: getComputedStyle(h).color, text: getComputedStyle(document.querySelector('.wf-article p')).color, filter: getComputedStyle(document.querySelector('.infobox')).filter, cookie: document.cookie.includes('clientpref-${p}') || '${p}' === 'day' }; })()`);
        const want = ['skin-theme-clientpref-' + (theme === 'dark' || theme === 'black' ? 'night' : 'day')];
        expect(`${theme} theme with Wikipedia on "${p}": section titles have the text colour`, s.heading === s.text, s);
        expect(`${theme} theme with Wikipedia on "${p}": Wikipedia's own colours follow, its saved preference stays`, JSON.stringify(s.cls) === JSON.stringify(want) && s.filter === 'none' && s.cookie, s);
        expect(`${theme} theme with Wikipedia on "${p}": all text is readable`, c.total > 100 && c.under2 === 0 && c.under45 / c.total < 0.01, c);
      }
    }
    await pref('day');

    // "as on Wikipedia"
    await browser.setSettings({ theme: 'wiki' });
    await pref('night');
    await tab.nav(PAGE, 1500);
    expect('the "wiki" theme follows the preference saved on Wikipedia', (await tab.ev(`document.documentElement.dataset.wfTheme`)) === 'dark', await tab.ev(`document.documentElement.dataset.wfTheme + ' ' + document.cookie + document.documentElement.className`));
    await pref('day');

    // an old skin without night mode keeps the invert fallback
    await browser.setSettings({ theme: 'dark' });
    await tab.nav(BASE + '/wiki/Legacy_Test', 2500);
    const legacy = await tab.ev(`({ mode: document.documentElement.dataset.wfDark, filter: getComputedStyle(document.querySelector('.infobox')).filter, desc: document.querySelector('.wf-desc').textContent, portrait: !!document.querySelector('.wf-cover') })`);
    expect('a skin without night mode falls back to inverted boxes', legacy.mode === 'invert' && legacy.filter.includes('invert'), legacy);
    expect('without structured data the facts come from the API', legacy.desc.includes('from the API'), legacy);

    // paper: from the dark theme, with and without the beforeprint event
    await tab.nav(PAGE, 2000);
    await tab.send('Emulation.setEmulatedMedia', { media: 'print' });
    const paper = `(() => { const px = (c) => c.match(/[\\d.]+/g).slice(0, 3).map(Number).reduce((a, b) => a + b, 0) / 3; const g = (q) => getComputedStyle(document.querySelector(q)); return { text: px(g('.wf-article p').color), heading: px(g('.wf-article h2').color), cell: px(g('.wikitable td').color), page: px(g('body').backgroundColor), header: g('.wf-header').display, aside: g('.wf-aside-body').display, address: g('.wf-print-only').display, overflow: document.documentElement.scrollWidth - innerWidth, imgFilter: g('.infobox img').filter }; })()`;
    const silent = await tab.ev(paper);
    await tab.ev(`window.dispatchEvent(new Event('beforeprint'))`);
    const told = await tab.ev(`(() => { const r = ${paper}; r.theme = document.documentElement.dataset.wfTheme; return r; })()`);
    await tab.ev(`window.dispatchEvent(new Event('afterprint'))`);
    await tab.send('Emulation.setEmulatedMedia', { media: '' });
    const back = await tab.ev(`document.documentElement.dataset.wfTheme`);
    const good = (p) => p.text < 60 && p.heading < 60 && p.cell < 60 && p.page > 250 && p.header === 'none' && p.aside === 'block' && p.address === 'block' && p.imgFilter === 'none';
    expect('printing from the dark theme gives dark text on white paper', good(silent) && good(told) && told.theme === 'light', { silent, told });
    expect('after printing the dark theme is back', back === 'dark', back);

    // the page already has everything: opening an article asks Wikimedia for nothing but pictures
    browser.requests.length = 0;
    await browser.setSettings({ theme: 'light' });
    await tab.nav(PAGE, 2500);
    const asked = () => browser.requests.filter((r) => !/\.(jpe?g|png|svg)(\?|$)/.test(r.url)).map((r) => r.url);
    const facts = await tab.ev(`({ open: document.querySelector('.wf-lang-pop').previousElementSibling.click(), desc: document.querySelector('.wf-desc').textContent, edited: !!document.querySelector('.wf-meta span:not([hidden]) + span:not([hidden])'), langs: document.querySelectorAll('.wf-langlist a').length, cover: (document.querySelector('.wf-cover img') || {}).src, local: performance.getEntriesByType('resource').filter((e) => /\\/w\\/|rest_v1/.test(e.name)).length })`);
    expect('description, date, languages and cover come from the page itself', facts.desc === 'Fictional mathematician and writer' && facts.edited && facts.langs === 4 && /960px-Wide\.jpg$/.test(facts.cover), facts);
    expect('opening an article makes no API request', asked().length === 0 && facts.local === 0, { asked: asked(), facts });
    await tab.ev(`document.querySelector('.wf-tl-chip').click()`);
    await sleep(600);
    const wd = browser.requests.filter((r) => /wikidata/.test(r.url) && r.method === 'GET');
    expect('the timeline asks Wikidata once, when opened, and says who is asking', wd.length === 1 && /^WikiLume\/\d/.test(wd[0].headers['Api-User-Agent'] || wd[0].headers['api-user-agent'] || ''), wd);
    await tab.nav(BASE + '/wiki/Ada_Example', 1500);
    expect('a flag is not used as a cover', !(await tab.ev(`!!document.querySelector('.wf-cover')`)));

    // layout shift over a whole load
    await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__cls = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: 'layout-shift', buffered: true });` });
    await tab.nav(PAGE + '?cls=1', 2500);
    const cls = await tab.ev('window.__cls');
    expect('the layout does not jump while the article loads', cls <= 0.05, cls);

    // #fragments stay under the header while the content above them keeps growing
    for (const id of ['History_1', 'History_3', 'History_5_sub', 'History_6']) {
      await tab.nav(PAGE + '?f=' + id + '#' + id, 900);
      const r = await tab.ev(`(async () => {
        const grow = document.createElement('div'); grow.style.height = '180px'; document.querySelector('.wf-article .mw-parser-output').prepend(grow);
        await new Promise((r) => setTimeout(r, 400));
        const h = document.getElementById('${id}'); const a = document.querySelector('.wf-toc li.active > a, .wf-toc li li.active > a');
        return { top: Math.round(h.getBoundingClientRect().top), active: [...document.querySelectorAll('.wf-toc li.active')].pop().firstElementChild.textContent, want: h.textContent };
      })()`);
      expect(`#${id} stays under the header and is marked in the contents`, Math.abs(r.top - 78) <= 4 && r.active === r.want, r);
    }
    const let_go = await tab.ev(`(async () => {
      window.dispatchEvent(new WheelEvent('wheel')); window.scrollTo({ top: 0, behavior: 'instant' });
      const grow = document.createElement('div'); grow.style.height = '99px'; document.querySelector('.wf-article .mw-parser-output').append(grow);
      await new Promise((r) => setTimeout(r, 300)); return scrollY; })()`);
    expect('once the reader scrolls, the page is left alone', let_go === 0, let_go);

    const titles = await tab.ev(`(() => { const g = (q) => getComputedStyle(document.querySelector('.wf-article ' + q)); return { above: parseFloat(g('h2').marginTop), h2: parseFloat(g('h2').fontSize), p: parseFloat(g('p').fontSize), line: parseFloat(g('h2').borderBottomWidth) }; })()`);
    expect('section titles keep our size, spacing and rule', titles.above > 20 && titles.h2 > titles.p * 1.5 && titles.line === 1, titles);

    const dup = await tab.ev(`(() => { const n = {}; document.querySelectorAll('[id]').forEach((e) => (n[e.id] = (n[e.id] || 0) + 1)); return Object.keys(n).filter((k) => n[k] > 1); })()`);
    expect('no id appears twice', dup.filter((d) => !d.startsWith('cite_')).length === 0, dup);

    const far = await tab.ev(`(async () => {
      const links = [...document.querySelectorAll('.wf-toc a')]; const a = links.find((x) => x.textContent === 'History section 6'); a.click();
      await new Promise((r) => setTimeout(r, 1200));
      return { top: Math.round(document.getElementById('History_6').getBoundingClientRect().top), hash: location.hash }; })()`);
    expect('a click in the contents lands on a far section and updates the address', Math.abs(far.top - 78) <= 3 && far.hash === '#History_6', far);

    // a #target that is not a heading, and a reload in the middle of the page
    await tab.nav(PAGE + '?n=1#cite_note-2', 1500);
    const noteTop = await tab.ev(`Math.round(document.getElementById('cite_note-2').getBoundingClientRect().top)`);
    const bottom = await tab.ev(`Math.abs(scrollY + innerHeight - document.documentElement.scrollHeight) < 3`);
    expect('a link to a note does not end under the header', noteTop >= 70 && (noteTop <= 82 || bottom), { noteTop, bottom });
    await tab.nav(PAGE + '?r=1#History_2', 1500);
    await tab.ev(`(window.dispatchEvent(new WheelEvent('wheel')), window.scrollTo({ top: 3000, behavior: 'instant' }))`);
    await sleep(400);
    await tab.send('Page.reload');
    await sleep(2500);
    const kept = await tab.ev('Math.round(scrollY)');
    expect('a reload keeps the place, even with a #fragment in the address', Math.abs(kept - 3000) < 60, kept);

    // pages the reader leaves alone get Wikipedia's own preference back
    await browser.setSettings({ theme: 'dark' });
    await pref('night');
    await tab.nav(BASE + '/wiki/Declined_Test', 1500);
    const declined = await tab.ev(`({ on: document.documentElement.classList.contains('wf-on'), cls: document.documentElement.className.match(/skin-theme-clientpref-\\w+/g), theme: document.documentElement.dataset.wfTheme || null })`);
    expect('a page the reader declines keeps the colour preference saved on Wikipedia', !declined.on && JSON.stringify(declined.cls) === '["skin-theme-clientpref-night"]' && declined.theme === null, declined);
    await pref('day');

    // the original view: the button back to the reader floats in the corner although Wikipedia's script replaced the class list
    for (const [name, uiLang, text] of [['Wide_Test', 'en', 'Back to WikiLume'], ['Wide_Test', 'he', 'חזרה ל־WikiLume'], ['Hebrew_Test', 'he', 'חזרה ל־WikiLume']]) {
      await browser.setSettings({ uiLang });
      for (const p of ['day', 'night']) {
        await pref(p);
        await tab.nav(`${BASE}/wiki/${name}`, 1500);
        await tab.ev(`sessionStorage.setItem('wf-bypass', '1')`);
        await tab.send('Page.reload');
        await sleep(300);
        await tab.until(`document.readyState === 'complete' && !!document.querySelector('.wf-pill')`);
        const pill = await tab.ev(`(() => { const b = document.querySelector('.wf-pill'); if (!b) return null; const c = getComputedStyle(b); const r = b.getBoundingClientRect(); const i = b.querySelector('svg').getBoundingClientRect(); const { clientWidth: w, clientHeight: h } = document.documentElement;
          return { text: b.textContent, dir: getComputedStyle(b.lastChild.nodeType === 1 ? b.lastChild : b).direction, position: c.position, bg: c.backgroundColor, color: c.color, height: r.height, bottom: Math.round(h - r.bottom), side: Math.round(document.documentElement.dir === 'rtl' ? r.left : w - r.right), icon: i.width + 'x' + i.height, onTop: b.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) }; })()`);
        expect(`${name}, interface in ${uiLang}, Wikipedia on "${p}": the button back to the reader is styled`, JSON.stringify(pill) === JSON.stringify({ text, dir: uiLang === 'he' ? 'rtl' : 'ltr', position: 'fixed', bg: 'rgb(79, 70, 229)', color: 'rgb(255, 255, 255)', height: 40, bottom: 18, side: 18, icon: '20x20', onTop: true }), pill);
        await tab.ev(`(() => { const b = document.querySelector('.wf-pill'); if (b) b.click(); })()`);
        const returned = await tab.until(`document.documentElement.classList.contains('wf-on') && !document.querySelector('.wf-pill') && sessionStorage.getItem('wf-bypass') === null`);
        expect(`${name}, interface in ${uiLang}, Wikipedia on "${p}": the button brings the reader back`, !!returned, returned);
      }
    }
    await browser.setSettings({ uiLang: 'auto' });
    await pref('day');
    await browser.setSettings({ theme: 'light' });
    await tab.nav(PAGE, 1500);

    // wide content
    const wide = await tab.ev(`(() => {
      const art = document.querySelector('.wf-article').getBoundingClientRect();
      const m = document.getElementById('wide-math'); const box = m.closest('.wf-mw');
      const t = [...document.querySelectorAll('.wf-tb')].map((x) => ({ bar: !!x.querySelector('.wf-tb-bar:not([hidden])'), fits: x.querySelector('.wf-tw').classList.contains('wf-fits'), more: x.classList.contains('wf-more-end'), focus: x.querySelector('.wf-tw').tabIndex }));
      return { page: document.documentElement.scrollWidth - innerWidth, math: !!box && box.getBoundingClientRect().right <= art.right + 1 && box.scrollWidth > box.clientWidth, t };
    })()`);
    expect('wide tables and formulas scroll in their own box and the page stays put', wide.page <= 0 && wide.math && wide.t.some((x) => x.bar && !x.fits && x.more && x.focus === 0) && wide.t.some((x) => x.fits), wide);
    const full = await tab.ev(`(async () => {
      const tb = [...document.querySelectorAll('.wf-tb')].find((x) => x.querySelector('.wf-tb-bar')); const y = scrollY; const h0 = document.documentElement.scrollHeight;
      tb.querySelector('.wf-tb-btn').click(); await new Promise((r) => setTimeout(r, 100));
      const r = tb.querySelector('.wf-tw').getBoundingClientRect();
      const open = { w: Math.round(r.width) >= innerWidth - 20, moved: document.documentElement.scrollHeight - h0, expanded: tb.querySelector('.wf-tb-btn').getAttribute('aria-expanded') };
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await new Promise((r) => setTimeout(r, 100));
      return { open, closed: !tb.classList.contains('wf-open'), y: scrollY - y, focus: document.activeElement === tb.querySelector('.wf-tb-btn') }; })()`);
    expect('a table opens in the full window and Escape brings it back in place', full.open.w && full.open.moved === 0 && full.open.expanded === 'true' && full.closed && full.y === 0 && full.focus, full);
    // this table fits its column and has no button, so the full-window state is set by hand
    const head = await tab.ev(`(async () => { const tb = [...document.querySelectorAll('.wf-tb')].find((x) => x.querySelector('table.wikitable caption') && !x.querySelector('thead')); tb.classList.add('wf-open');
      const box = tb.querySelector('.wf-tw'); box.style.bottom = 'auto'; box.style.height = '50px'; box.scrollTop = 65; await new Promise((r) => setTimeout(r, 60));
      const out = { scrolled: box.scrollTop, gap: Math.round(tb.querySelector('tr').getBoundingClientRect().top - box.getBoundingClientRect().top) }; box.style.bottom = box.style.height = ''; tb.classList.remove('wf-open'); return out; })()`);
    expect('the header row of a table without <thead> stays in view in the full window', head && head.scrolled > 30 && Math.abs(head.gap) <= 1, head);
    // the target of a key point or a date may sit in a closed box
    const shut = await tab.ev(`(async () => { const wait = (ms) => new Promise((r) => setTimeout(r, ms)); const list = document.querySelector('.wf-tl-item'); if (!list) { document.querySelector('.wf-tl-chip').click(); await wait(600); }
      const btn = [...document.querySelectorAll('.wf-tl-item button')].pop(); btn.click(); const el = document.querySelector('.wf-flash'); await wait(2500);
      el.style.display = 'none'; btn.click(); await wait(1500); const y = scrollY; await wait(1200); const out = { y, moved: Math.round(scrollY - y) }; el.style.display = ''; window.scrollTo(0, 0); await wait(300); return out; })()`);
    expect('a jump to something inside a closed box comes to rest', shut && shut.y > 0 && shut.moved === 0, shut);
    expect('"Skip to the article" stops below the header', (await tab.ev(`getComputedStyle(document.getElementById('wf-article')).scrollMarginTop`)) === '78px', null);

    // settings: a moving slider writes once
    await browser.ext(`(window.writes = 0, chrome.storage.onChanged.addListener((c, area) => area === 'sync' && window.writes++), true)`);
    await tab.ev(`(() => { const r = document.querySelector('.wf-range-row input'); for (let v = 15; v <= 26; v++) { r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); } })()`);
    const live = await tab.ev(`document.documentElement.style.getPropertyValue('--wf-fs')`);
    for (let i = 0; i < 30 && !(await browser.ext('window.writes > 0')); i++) await sleep(100); // a busy machine may take a while
    await sleep(500); // … and a second write would show up by now
    const late = await browser.ext(`chrome.storage.sync.get('size').then((s) => ({ size: s.size, writes: window.writes }))`);
    expect('the size slider shows at once and is saved when it rests', live === '26px' && late.size === 26 && late.writes === 1, { live, late });

    expect('no console errors or exceptions in the page', browser.problems.length === 0, browser.problems);
  } catch (e) {
    console.error('E2E ERROR', e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
  if (!process.exitCode) process.exitCode = report('chrome-fidelity');
})();
