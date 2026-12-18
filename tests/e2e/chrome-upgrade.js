// The upgrade a reader goes through: a browser with version 1.1.1 and real-looking data, then this version in the same profile. Nothing may
// be lost or changed. Needs the git history (the 1.1.1 release commit); without it the check fails and says so.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { MOCK_PORT, ROOT, EXT, startChrome, makeExpect, prepareExtension } = require('./harness');

const OLD = '3f32575'; // chore(release): 1.1.1
const PAGE = `http://127.0.0.1:${MOCK_PORT}/wiki/Ada_Example`;

(async () => {
  const { expect, report } = makeExpect();
  const old = fs.mkdtempSync(path.join(os.tmpdir(), 'wikilume-old-'));
  try {
    const files = execFileSync('git', ['ls-tree', '-r', '--name-only', OLD, '_locales', 'icons', 'popup', 'src', 'manifest.json'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().split('\n');
    for (const f of files) {
      fs.mkdirSync(path.join(old, path.dirname(f)), { recursive: true });
      fs.writeFileSync(path.join(old, f), execFileSync('git', ['show', `${OLD}:${f}`], { cwd: ROOT, maxBuffer: 1e8 }));
    }
  } catch (e) {
    console.error('\nFAIL chrome-upgrade: the 1.1.1 release commit is not in this clone (git fetch --unshallow); the upgrade was not checked');
    process.exitCode = 1;
    return;
  }
  let browser = null;
  try {
    const dump = `Promise.all([chrome.storage.local.get(null), chrome.storage.sync.get(null)]).then(([local, sync]) => ({ local, sync, version: chrome.runtime.getManifest().version }))`;
    browser = await startChrome({ from: old, pipe: true });
    await browser.ext(`(async () => {
      const local = {};
      for (let i = 0; i < 50; i++) local['bm:' + ['en', 'he', 'ja'][i % 3] + '.wikipedia.org|Page_' + i] = { host: ['en', 'he', 'ja'][i % 3] + '.wikipedia.org', key: 'Page_' + i, title: 'כותרת 記事 ' + i, desc: 'Desc ' + i, thumb: i % 2 ? 'https://upload.wikimedia.org/x' + i + '.jpg' : '', added: 1e12 + i };
      for (let i = 0; i < 200; i++) local['hist:en.wikipedia.org|Visit_' + i] = { host: 'en.wikipedia.org', key: 'Visit_' + i, title: 'Visit ' + i, ts: 1e12 + i, pct: i % 101 };
      await chrome.storage.local.set(local);
      await chrome.storage.sync.set({ theme: 'dark', font: 'sans', size: 23, width: 'wide', previews: false, cover: false, searchLangs: ['he', 'fr'], uiLang: 'he', history: true });
      return true; })()`);
    const before = await browser.ext(dump);
    expect('the old version is really 1.1.1 with the data in it', before.version === '1.1.1' && Object.keys(before.local).length === 250, [before.version, Object.keys(before.local).length]);
    // the update itself: the new files in place of the old ones, installed while the browser runs, as an update from the store is
    prepareExtension(browser.extDir);
    const reloaded = await browser.loadUnpacked(browser.extDir); // the same folder, so the same extension: installed again, as an update
    expect('the browser installs the new files over 1.1.1', reloaded === browser.extId, [reloaded, browser.extId]);
    for (let i = 0; i < 40 && !browser.opened.length; i++) await new Promise((r) => setTimeout(r, 250));
    const opened = browser.opened.slice();
    await browser.close(true);

    browser = await startChrome({ home: browser.tmp });
    const after = await browser.ext(dump);
    expect('the new version runs in the same profile', after.version === JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')).version && after.version !== '1.1.1', after.version);
    const { whatsNew, ...kept } = after.local; // the one key the update adds: the popup's summary until the reader closes it
    expect('every stored key is there, byte for byte', JSON.stringify(kept) === JSON.stringify(before.local) && JSON.stringify(after.sync) === JSON.stringify(before.sync));

    // R-AI-34..36: the update opens the what's-new page, the popup shows a short summary, and both carry the four links
    const wnUrl = opened[0] || '';
    expect('the update opened the what\'s-new page once, from 1.1.1', opened.length === 1 && /\/whatsnew\/whatsnew\.html\?from=1\.1\.1$/.test(wnUrl), opened);
    // (a restart here proves nothing about pages: the harness loads the folder again from the command line, which the browser counts as
    // a new install. A same-version reload opening nothing is checked in tests/releases.test.js.)
    expect('the update is remembered for the popup', whatsNew && whatsNew.open === true && whatsNew.from === '1.1.1' && whatsNew.version === after.version, whatsNew);
    const links = `[...document.querySelectorAll('a[href]')].map((a) => a.href)`;
    const FOUR = ['https://solvaris-website.pages.dev/he/projects/wikilume/', 'https://ko-fi.com/solvaris1', 'https://buymeacoffee.com/solvaris', 'https://www.patreon.com/c/Solvaris'];
    if (!wnUrl) throw new Error('the what\'s-new page did not open');;
    const page = await browser.newTab(wnUrl);
    await page.until(`document.querySelectorAll('#added li').length`);
    const wn = (await page.ev(`({ url: location.href, title: (document.querySelector('h1') || {}).textContent, dir: document.documentElement.dir, added: document.querySelectorAll('#added li').length, fixed: document.querySelectorAll('#fixed li').length, links: ${links} })`)) || {};
    expect('the what\'s-new page names the version, in the reader\'s language, with what is new and fixed', /2\.0\.0/.test(wn.title) && wn.dir === 'rtl' && wn.added >= 5 && wn.fixed >= 2, wn);
    expect('the what\'s-new page links the Solvaris page and the three donation pages', FOUR.every((u) => wn.links.includes(u)), wn.links);
    page.close();
    // a reload of the popup counts as done only once the new page has loaded (a fixed wait read the old page under load)
    const popupReloaded = async () => {
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 150));
        const fresh = await browser.ext(`!window.__beforeReload && document.readyState === 'complete'`).catch(() => false);
        if (fresh) return new Promise((r) => setTimeout(r, 400)); // the popup draws after it reads storage
      }
      throw new Error('the popup did not reload');
    };
    await browser.ext(`(window.__beforeReload = true, setTimeout(() => location.reload(), 50), true)`);
    await popupReloaded();
    const summary = await browser.ext(`({ shown: !document.getElementById('wn').hidden, lines: document.querySelectorAll('#wnLines li').length, more: document.getElementById('wnMore').getAttribute('href'), links: ${links} })`);
    expect('the popup shows a summary of 3 to 5 lines with a link to the page', summary.shown && summary.lines >= 3 && summary.lines <= 5 && /whatsnew\.html$/.test(summary.more), summary);
    expect('the popup links the Solvaris page and the three donation pages', FOUR.every((u) => summary.links.includes(u)), summary.links);
    const closed = await browser.ext(`(async () => { document.getElementById('wnClose').click(); await new Promise((r) => setTimeout(r, 300)); window.__beforeReload = true; setTimeout(() => location.reload(), 50); return (await chrome.storage.local.get('whatsNew')).whatsNew.open === false; })()`);
    await popupReloaded();
    const after2 = await browser.ext(`({ shown: !document.getElementById('wn').hidden, link: !!document.getElementById('wnLink') && !document.getElementById('wnLink').hidden && document.getElementById('wnLink').textContent.length > 0 })`);
    expect('a closed summary stays closed, and a permanent "What\'s new" link remains', closed && !after2.shown && after2.link, after2);

    const tab = await browser.newTab(PAGE);
    const seen = await tab.ev(`({ theme: document.documentElement.dataset.wfTheme, font: document.documentElement.dataset.wfFont, size: document.documentElement.style.getPropertyValue('--wf-fs'), width: document.documentElement.dataset.wfWidth, cover: document.documentElement.dataset.wfCover, line: document.documentElement.dataset.wfLine, save: document.querySelector('.wf-bm-chip').textContent, rows: document.querySelectorAll('.wf-bm-item').length, langs: document.querySelector('.wf-sl-count').textContent })`);
    expect('the reader comes up with the old settings, and new ones at their defaults', JSON.stringify(seen) === JSON.stringify({ theme: 'dark', font: 'sans', size: '23px', width: 'wide', cover: 'off', line: 'normal', save: 'שמירה', rows: 50, langs: '+2' }), seen);
    const lists = await browser.ext(`Promise.all([WF.bookmarks.list(), WF.history.list()]).then(([b, h]) => ({ b: b.length, h: h.length, first: b[0].title, top: h[0].key }))`);
    // opening an article added a visit, so the oldest of the 200 made room for it, as in 1.1.1
    expect('bookmarks and history read back complete', lists.b === 50 && lists.h === 199 && lists.first === 'כותרת 記事 49', lists);
    expect('no console errors or exceptions', browser.problems.length === 0, browser.problems);

    // the next update while this article stays open: the old page can no longer save, so a click on our controls says to reload
    const opensBefore = browser.opened.length;
    await browser.ext(`(setTimeout(() => chrome.runtime.reload(), 50), true)`); // as an update does; the popup page closes with it
    await new Promise((r) => setTimeout(r, 2500));
    const stale = await tab.ev(`(async () => { document.querySelector('.wf-bm-chip').click(); await new Promise((r) => setTimeout(r, 300));
      const t = document.querySelector('.wf-toast'); return { shown: !!t && t.classList.contains('show'), text: t && t.textContent }; })()`);
    expect('a page left open across an update says to reload it when a control is used', stale.shown && /WikiLume/.test(stale.text) && stale.text.length > 20, stale);
    expect('reloading the same version opens no what\'s-new page', browser.opened.length === opensBefore, browser.opened);
  } catch (e) {
    console.error('E2E ERROR', e);
    report('chrome-upgrade (up to the error)');
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    fs.rmSync(old, { recursive: true, force: true });
  }
  if (!process.exitCode) process.exitCode = report('chrome-upgrade');
})();
