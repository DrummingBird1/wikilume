// The upgrade a reader goes through: a browser with version 1.1.1 and real-looking data, then this version in the same profile. Nothing may
// be lost or changed. Needs the git history (the 1.1.1 release commit); without it the check says so and is skipped.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { MOCK_PORT, ROOT, startChrome, makeExpect } = require('./harness');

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
    console.log('\nSKIP chrome-upgrade: the 1.1.1 release commit is not in this clone');
    return;
  }
  let browser = null;
  try {
    const dump = `Promise.all([chrome.storage.local.get(null), chrome.storage.sync.get(null)]).then(([local, sync]) => ({ local, sync, version: chrome.runtime.getManifest().version }))`;
    browser = await startChrome({ from: old });
    await browser.ext(`(async () => {
      const local = {};
      for (let i = 0; i < 50; i++) local['bm:' + ['en', 'he', 'ja'][i % 3] + '.wikipedia.org|Page_' + i] = { host: ['en', 'he', 'ja'][i % 3] + '.wikipedia.org', key: 'Page_' + i, title: 'כותרת 記事 ' + i, desc: 'Desc ' + i, thumb: i % 2 ? 'https://upload.wikimedia.org/x' + i + '.jpg' : '', added: 1e12 + i };
      for (let i = 0; i < 200; i++) local['hist:en.wikipedia.org|Visit_' + i] = { host: 'en.wikipedia.org', key: 'Visit_' + i, title: 'Visit ' + i, ts: 1e12 + i, pct: i % 101 };
      await chrome.storage.local.set(local);
      await chrome.storage.sync.set({ theme: 'dark', font: 'sans', size: 23, width: 'wide', previews: false, cover: false, searchLangs: ['he', 'fr'], uiLang: 'he', history: true });
      return true; })()`);
    const before = await browser.ext(dump);
    expect('the old version is really 1.1.1 with the data in it', before.version === '1.1.1' && Object.keys(before.local).length === 250, [before.version, Object.keys(before.local).length]);
    await browser.close(true);

    browser = await startChrome({ home: browser.tmp });
    const after = await browser.ext(dump);
    expect('the new version runs in the same profile', after.version === JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')).version && after.version !== '1.1.1', after.version);
    expect('every stored key is there, byte for byte', JSON.stringify(after.local) === JSON.stringify(before.local) && JSON.stringify(after.sync) === JSON.stringify(before.sync));

    const tab = await browser.newTab(PAGE);
    const seen = await tab.ev(`({ theme: document.documentElement.dataset.wfTheme, font: document.documentElement.dataset.wfFont, size: document.documentElement.style.getPropertyValue('--wf-fs'), width: document.documentElement.dataset.wfWidth, cover: document.documentElement.dataset.wfCover, line: document.documentElement.dataset.wfLine, save: document.querySelector('.wf-bm-chip').textContent, rows: document.querySelectorAll('.wf-bm-item').length, langs: document.querySelector('.wf-sl-count').textContent })`);
    expect('the reader comes up with the old settings, and new ones at their defaults', JSON.stringify(seen) === JSON.stringify({ theme: 'dark', font: 'sans', size: '23px', width: 'wide', cover: 'off', line: 'normal', save: 'שמירה', rows: 50, langs: '+2' }), seen);
    const lists = await browser.ext(`Promise.all([WF.bookmarks.list(), WF.history.list()]).then(([b, h]) => ({ b: b.length, h: h.length, same: b.every((e) => JSON.stringify(e) === JSON.stringify(Object.assign({}, e))), first: b[0].title, top: h[0].key }))`);
    // opening an article added a visit, so the oldest of the 200 made room for it, as in 1.1.1
    expect('bookmarks and history read back complete', lists.b === 50 && lists.h === 199 && lists.first === 'כותרת 記事 49', lists);
    expect('no console errors or exceptions', browser.problems.length === 0, browser.problems);
  } catch (e) {
    console.error('E2E ERROR', e);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    fs.rmSync(old, { recursive: true, force: true });
  }
  if (!process.exitCode) process.exitCode = report('chrome-upgrade');
})();
