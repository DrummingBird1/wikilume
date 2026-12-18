// Takes the store screenshots: five for each of the eight listing languages, 1280x800, with the installed extension on that language's own
// Wikipedia and the interface in that language.
// Run: npm run screenshots [-- code …]      (needs Chromium and the internet; writes store-assets/screenshots/<code>/*.png and CREDITS.md)
// Only articles whose visible pictures come from Wikimedia Commons (free licences) are used: a shot with any other picture is refused.
// This is a manual tool, not part of `npm run e2e` (the tests must never touch the real site).
'use strict';
const fs = require('fs');
const path = require('path');
const { ROOT, sleep, startChrome } = require('../tests/e2e/harness');

const OUT = path.join(ROOT, 'store-assets', 'screenshots');
const CODES = ['en', 'he', 'es', 'fr', 'de', 'pt-BR', 'ru', 'ja'];
const wikiOf = (code) => (code === 'pt-BR' ? 'pt' : code);

// English titles; the other languages are found through Wikipedia's own language links
const MAIN = ['Giraffe', 'Polar bear', 'Lion', 'Tiger', 'Coral reef', 'Zebra', 'African bush elephant', 'Grand Canyon', 'Mount Fuji', 'Golden Gate Bridge', 'Iceberg']; // a landscape lead photo, an infobox, a long text: the first that qualifies
const DARK = 'Mars'; // infobox, tables and diagrams in the dark theme
const TABLE = 'List of highest mountains on Earth'; // a table worth a whole window
const TABLE_ELSE = 'Solar System'; // Spanish keeps its lists outside the article namespace ("Anexo:"), where the reader does not run
const POINTS = 'Marie Curie'; // key points
const SHELF = ['Polar bear', 'Mars', 'Marie Curie', 'Coral reef', 'Aurora', 'Leonardo da Vinci', 'Great Barrier Reef', 'Photosynthesis'];

const api = async (lang, params) => {
  const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', redirects: '1', ...params });
  let r;
  for (let left = 3; !r; ) {
    try {
      r = await fetch(`https://${lang}.wikipedia.org/w/api.php?${q}`, { headers: { 'User-Agent': 'WikiLume-screenshots/2.0 (https://github.com/DrummingBird1/wikilume)' } });
    } catch (e) {
      if (!--left) throw e;
      await sleep(3000);
    }
  }
  return (await r.json()).query.pages;
};

/** { 'Mars': { en: 'Mars', he: 'מאדים', … } } */
async function localTitles(titles) {
  const out = {};
  for (const t of titles) {
    const page = (await api('en', { titles: t, prop: 'langlinks', lllimit: 'max' }))[0];
    out[t] = Object.fromEntries([['en', page.title], ...(page.langlinks || []).map((l) => [l.lang, l.title])]);
    await sleep(150);
  }
  return out;
}

/** The library, filled with real articles of that language. */
async function shelf(lang, titles) {
  const names = SHELF.map((t) => titles[t][lang]).filter(Boolean);
  const pages = await api(lang, { titles: names.join('|'), prop: 'pageimages|description', piprop: 'thumbnail', pithumbsize: '120' });
  const host = lang + '.wikipedia.org';
  const store = {};
  const now = Date.now();
  pages.forEach((p, i) => {
    const key = p.title.replace(/ /g, '_');
    const e = { host, key, title: p.title, desc: p.description || '', thumb: p.thumbnail && /\/commons\//.test(p.thumbnail.source) ? p.thumbnail.source : '', added: now - i * 86400000 };
    if (i % 3 === 1) e.lists = ['later'];
    store[`bm:${host}|${key}`] = e;
    if (i < 5) store[`hist:${host}|${key}`] = { host, key, title: p.title, ts: now - i * 3600000, pct: [64, 31, 88, 12, 47][i] };
  });
  return store;
}

/** Pictures in view that are not from Commons, and the Commons files that are. */
const PICTURES = `(() => {
  const seen = [...document.images, ...document.querySelectorAll('.wf-bm-th')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 24 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth && getComputedStyle(e).visibility === 'visible'; })
    .map((e) => e.currentSrc || e.src || (e.style.backgroundImage.match(/url\\("(.+)"\\)/) || [])[1]).filter(Boolean).filter((s) => !/^(data|chrome-extension):/.test(s));
  const name = (s) => { const m = s.split('?')[0].match(/\\/(?:thumb\\/)?[0-9a-f]\\/[0-9a-f]{2}\\/([^/]+)/); return m ? decodeURIComponent(m[1]) : s; };
  return { other: seen.filter((s) => !/\\/wikipedia\\/commons\\//.test(s)), commons: [...new Set(seen.filter((s) => /\\/wikipedia\\/commons\\//.test(s)).map(name))] };
})()`;

(async () => {
  const wanted = process.argv.slice(2).filter((c) => CODES.includes(c));
  const titles = await localTitles([...new Set([...MAIN, DARK, TABLE, TABLE_ELSE, POINTS, ...SHELF])]);
  const browser = await startChrome({ real: true });
  const creditsFile = path.join(OUT, 'CREDITS.md');
  const credits = new Map();
  if (fs.existsSync(creditsFile)) for (const l of fs.readFileSync(creditsFile, 'utf8').split('\n')) { const m = l.match(/^\| `([^`]+)` \|/); if (m) credits.set(m[1], l); }
  let refused = 0;
  try {
    const tab = await browser.newTab();
    await tab.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await tab.send('Emulation.setScrollbarsHidden', { hidden: true });
    for (const code of wanted.length ? wanted : CODES) {
      const lang = wikiOf(code);
      const dir = path.join(OUT, code);
      fs.mkdirSync(dir, { recursive: true });
      const open = async (title, settings) => {
        await browser.setSettings({ uiLang: code, font: 'serif', size: 18, width: 'medium', theme: 'light', ...settings });
        await tab.nav('about:blank', 150);
        await tab.nav(`https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`, 6500);
      };
      const need = (name) => { refused++; console.error('MISSING ' + name); };
      const shoot = async (name, what) => {
        await sleep(900);
        const p = await tab.ev(PICTURES);
        if (p.other.length) { console.error(`  passed over ${code}/${name}, ${what}: ${p.other[0].slice(0, 120)}`); return false; }
        const shot = await tab.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        fs.writeFileSync(path.join(dir, name + '.png'), Buffer.from(shot.result.data, 'base64'));
        credits.set(`${code}/${name}.png`, `| \`${code}/${name}.png\` | ${what} | ${p.commons.map((f) => `[${f.replace(/_/g, ' ').replace(/[[\]|]/g, ' ')}](https://commons.wikimedia.org/wiki/File:${encodeURIComponent(f).replace(/[()]/g, (c) => '%' + c.charCodeAt(0).toString(16))})`).join(', ') || 'none'} |`);
        console.log('wrote', `${code}/${name}.png`);
        return true;
      };
      const link = (t) => `[${t}](https://${lang}.wikipedia.org/wiki/${encodeURIComponent(t.replace(/ /g, '_')).replace(/[()]/g, (c) => '%' + c.charCodeAt(0).toString(16))})`;

      let done = false;
      for (const main of MAIN.map((m) => titles[m][lang]).filter(Boolean)) {
        await open(main);
        if (await tab.ev(`!!document.querySelector('.wf-cover') && !!document.querySelector('.wf-aside .infobox')`)) done = await shoot('1-reader', link(main));
        if (done) break;
      }
      if (!done) need(`${code}/1-reader`);

      const dark = titles[DARK][lang];
      await open(dark, { theme: 'dark' });
      await tab.ev(`(() => { const tb = [...document.querySelectorAll('.wf-tb')].find((x) => x.offsetHeight > 160 && x.offsetHeight < 700); if (tb) window.scrollTo({ top: tb.getBoundingClientRect().top + scrollY - 250, behavior: 'instant' }); })()`);
      if (!(await shoot('2-dark', link(dark)))) need(`${code}/2-dark`);

      const table = /^Anexo:/.test(titles[TABLE][lang] || 'Anexo:') ? titles[TABLE_ELSE][lang] : titles[TABLE][lang];
      await open(table, { theme: 'sepia' });
      await tab.ev(`(() => { const all = [...document.querySelectorAll('.wf-tb')].filter((x) => x.querySelector('.wf-tb-btn')); const big = all.sort((a, b) => b.querySelector('table').rows.length * b.querySelector('table').rows[0].cells.length - a.querySelector('table').rows.length * a.querySelector('table').rows[0].cells.length)[0]; if (big) { big.querySelector('.wf-tb-btn').click(); document.activeElement.blur(); } })()`);
      if (!(await shoot('3-table', link(table)))) need(`${code}/3-table`);

      const person = titles[POINTS][lang];
      await open(person);
      await tab.ev(`(document.querySelector('.wf-sum-chip').click(), document.activeElement.blur())`);
      await sleep(1500);
      if (!(await shoot('4-key-points', link(person)))) need(`${code}/4-key-points`);

      await browser.ext(`chrome.storage.local.clear().then(() => chrome.storage.local.set(${JSON.stringify(await shelf(lang, titles))})).then(() => true)`);
      await tab.nav(`chrome-extension://${browser.extId}/library/library.html`, 2500);
      if (!(await shoot('5-library', 'the library page with articles of this Wikipedia'))) need(`${code}/5-library`);
      await browser.ext('chrome.storage.local.clear().then(() => true)');
    }
  } finally {
    await browser.close();
  }
  const rows = [...credits.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, l]) => l);
  fs.writeFileSync(creditsFile, `# Screenshot credits

Article text: Wikipedia, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); its authors are listed on the history page of each article.
Pictures: Wikimedia Commons; author and licence are on each file's page. Written by \`npm run screenshots\`.

| Screenshot | Article | Pictures |
|---|---|---|
${rows.join('\n')}
`);
  if (refused) process.exitCode = 1;
})().catch((e) => { console.error(e); process.exitCode = 1; });
