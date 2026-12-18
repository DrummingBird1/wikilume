// `npm run e2e:firefox`: the Firefox package in a real, throw-away Firefox (140 or newer), over WebDriver BiDi. Covers what differs between the
// browsers: the event page, storage, the manifest, CSS support. The details of the reader are checked in Chromium (npm run e2e).
// Set FIREFOX_PATH if Firefox is not in a usual place.
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { MOCK_PORT, sleep, makeExpect } = require('./harness');
const { CONTRAST } = require('./measure');
const pack = require('../../scripts/pack');

const BASE = `http://127.0.0.1:${MOCK_PORT}`;

function findFirefox() {
  const dirs = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WindowsApps')].filter(Boolean);
  const candidates = [process.env.FIREFOX_PATH, ...dirs.flatMap((d) => [path.join(d, 'Mozilla Firefox', 'firefox.exe'), path.join(d, 'firefox.exe')]), '/Applications/Firefox.app/Contents/MacOS/firefox', '/usr/bin/firefox'].filter(Boolean);
  const hit = candidates.find((p) => { try { fs.lstatSync(p); return true; } catch (e) { return false; } });
  if (!hit) throw new Error('Firefox not found. Set FIREFOX_PATH.');
  return hit;
}

(async () => {
  const { expect, report } = makeExpect();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wikilume-fx-'));
  const ext = path.join(tmp, 'ext');
  for (const { name, data } of pack.files('firefox')) {
    fs.mkdirSync(path.join(ext, path.dirname(name)), { recursive: true });
    fs.writeFileSync(path.join(ext, name), data);
  }
  const mf = JSON.parse(fs.readFileSync(path.join(ext, 'manifest.json'), 'utf8'));
  mf.content_scripts[0].matches = ['http://127.0.0.1/*'];
  delete mf.content_scripts[0].exclude_matches;
  fs.writeFileSync(path.join(ext, 'manifest.json'), JSON.stringify(mf));

  const server = spawn(process.execPath, [path.join(__dirname, 'mock-server.js')], { stdio: 'ignore', env: { ...process.env, MOCK_PORT: String(MOCK_PORT) } });
  const profile = path.join(tmp, 'profile');
  fs.mkdirSync(profile);
  // nothing reaches the internet: every host except the mock site resolves to a dead proxy
  fs.writeFileSync(path.join(profile, 'user.js'), [
    ['network.proxy.type', 1], ['network.proxy.http', '127.0.0.1'], ['network.proxy.http_port', 9], ['network.proxy.ssl', '127.0.0.1'], ['network.proxy.ssl_port', 9],
    ['network.proxy.no_proxies_on', '127.0.0.1'], ['network.proxy.allow_hijacking_localhost', false], ['extensions.webextensions.restrictedDomains', ''],
    ['extensions.webextOptionalPermissionPrompts', false], ['browser.shell.checkDefaultBrowser', false], ['datareporting.policy.dataSubmissionEnabled', false], ['ui.systemUsesDarkTheme', 0],
  ].map(([k, v]) => `user_pref(${JSON.stringify(k)}, ${JSON.stringify(v)});`).join('\n'));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const fx = spawn(findFirefox(), ['--headless', '--no-remote', '--profile', profile, `--remote-debugging-port=${port}`, 'about:blank'], { stdio: 'ignore', env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' } }); // system access: to run checks inside the extension's own pages

  let ws = null;
  try {
    for (let i = 0; i < 80 && !ws; i++) {
      await sleep(400);
      ws = await new Promise((r) => { const w = new WebSocket(`ws://127.0.0.1:${port}/session`); w.onopen = () => r(w); w.onerror = () => r(null); });
    }
    if (!ws) throw new Error('Firefox did not open its remote port');
    let id = 0;
    const pending = new Map();
    const problems = [];
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      if (d.id) { const p = pending.get(d.id); pending.delete(d.id); if (p) p(d); return; }
      if (d.method === 'log.entryAdded' && d.params.level === 'error') problems.push(String(d.params.text).slice(0, 300));
    };
    const send = (method, params) => new Promise((res, rej) => {
      const i = ++id;
      const late = setTimeout(() => rej(new Error('no answer to ' + method)), 60000);
      pending.set(i, (d) => { clearTimeout(late); d.type === 'error' ? rej(new Error(method + ': ' + d.error + ' ' + d.message)) : res(d.result); });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
    const session = await send('session.new', { capabilities: {} });
    console.log('Firefox', session.capabilities.browserVersion);
    await send('session.subscribe', { events: ['log.entryAdded'] });
    const installed = await send('webExtension.install', { extensionData: { type: 'path', path: ext } });
    expect('Firefox accepts the package, under its permanent id', installed.extension === 'wikilume@drummingbird1.github.io', installed);

    // a first install opens the welcome page in a tab of its own: check it, close it, and keep working in the first tab
    let tree = [];
    // the new tab appears as about:blank first and gets its address a moment later, so wait for the address, not the tab
    const isWelcome = (t) => /^moz-extension:\/\/.*\/whatsnew\/whatsnew\.html\?welcome=1$/.test(t.url);
    for (let i = 0; i < 40 && !tree.some(isWelcome); i++) { await sleep(250); tree = (await send('browsingContext.getTree', {})).contexts; }
    const welcome = tree.filter(isWelcome);
    expect('a first install opens the welcome page', welcome.length === 1, tree.map((t) => t.url));
    for (const t of welcome) await send('browsingContext.close', { context: t.context });
    const context = tree.find((t) => !welcome.includes(t)).context;
    await send('browsingContext.activate', { context });
    await send('storage.setCookie', { cookie: { name: 'wikilume-extension', value: { type: 'string', value: '1' }, domain: '127.0.0.1', path: '/' } });
    const go = async (u, ms = 1800) => { await send('browsingContext.navigate', { context, url: u, wait: 'complete' }); await sleep(ms); };
    const ev = async (expression) => {
      const r = await send('script.evaluate', { expression: `(async () => JSON.stringify(await (${expression})))()`, target: { context }, awaitPromise: true, resultOwnership: 'none' });
      if (r.type === 'exception') throw new Error(r.exceptionDetails.text);
      return r.result.value === undefined ? undefined : JSON.parse(r.result.value);
    };

    await go(BASE + '/wiki/Wide_Test');
    const first = await ev(`({ on: document.documentElement.classList.contains('wf-on'), desc: document.querySelector('.wf-desc').textContent, cover: !!document.querySelector('.wf-cover img'), toc: document.querySelectorAll('.wf-toc li').length, bars: document.querySelectorAll('.wf-tb-bar').length, math: !!document.querySelector('.wf-mw'), wide: document.documentElement.scrollWidth - innerWidth })`);
    expect('the reader builds the page', first.on && first.desc.startsWith('Fictional') && first.cover && first.toc > 5 && first.bars > 0 && first.wide <= 0, first);

    // theme button → dark; saved in storage.sync; still there after a reload
    await ev(`(document.querySelectorAll('.wf-header-inner > .wf-btn:not(.wf-menu-btn):not(.wf-hide-sm)')[0].click(), new Promise((r) => setTimeout(r, 900)))`);
    await go(BASE + '/wiki/Wide_Test');
    const dark = await ev(`({ theme: document.documentElement.dataset.wfTheme, mode: document.documentElement.dataset.wfDark, h: getComputedStyle(document.querySelector('.wf-article h2')).color === getComputedStyle(document.querySelector('.wf-article p')).color })`);
    expect('the dark theme is saved and uses Wikipedia\'s night colours', dark.theme === 'dark' && dark.mode === 'native' && dark.h, dark);
    const c = await ev(CONTRAST);
    expect('all text is readable in the dark theme', c.total > 100 && c.under2 === 0 && c.under45 / c.total < 0.01, c);

    // bookmark, and back to the same line
    await ev(`(document.querySelector('.wf-bm-chip').click(), new Promise((r) => setTimeout(r, 500)))`);
    await ev(`(async () => { let p = document.getElementById('History_4').parentElement; for (let i = 0; i < 3; i++) p = p.nextElementSibling; const r = p.getBoundingClientRect(); window.scrollTo({ top: scrollY + r.top + r.height * 0.3 - 78, behavior: 'instant' }); await new Promise((r) => setTimeout(r, 1300)); })()`);
    await go(BASE + '/wiki/Wide_Test', 2000);
    const back = await ev(`(async () => { const saved = document.querySelector('.wf-bm-chip').classList.contains('saved'); const chip = document.querySelector('.wf-continue-chip'); if (!chip) return { saved }; scrollTo(0, 0); chip.click(); await new Promise((r) => setTimeout(r, 1500)); let p = document.getElementById('History_4').parentElement; for (let i = 0; i < 3; i++) p = p.nextElementSibling; const r = p.getBoundingClientRect(); return { saved, off: Math.round(r.top + r.height * 0.3 - 78) }; })()`);
    expect('bookmarks and the place in the text survive a reload', back.saved && Math.abs(back.off) <= 40, back);

    const points = await ev(`(async () => { document.querySelector('.wf-sum-chip').click(); await new Promise((r) => setTimeout(r, 500)); return { n: document.querySelectorAll('.wf-sum .wf-kp > li').length, ai: document.querySelector('.wf-ai').childNodes.length, text: document.querySelector('.wf-sum').textContent.length }; })()`);
    expect('key points work without AI, and nothing is said about it', points.n >= 3 && points.ai === 0, points);

    const note = await ev(`(async () => { const a = document.querySelector('.wf-article sup.reference a'); a.click(); await new Promise((r) => setTimeout(r, 200)); const c = document.querySelector('.wf-card'); return { open: !c.hidden && c.classList.contains('wf-pinned'), hash: location.hash }; })()`);
    expect('a footnote opens in place', note.open && note.hash === '', note);

    // the library opens through the event page
    const before = (await send('browsingContext.getTree', {})).contexts.length;
    await ev(`(async () => { const b = [...document.querySelectorAll('.wf-bm-top button')][1]; b.click(); await new Promise((r) => setTimeout(r, 1500)); })()`);
    const tabs = (await send('browsingContext.getTree', {})).contexts;
    expect('the library opens in a tab of its own', tabs.length === before + 1 && tabs.some((t) => /^moz-extension:.*library\.html/.test(t.url)), tabs.map((t) => t.url));

    const ours = problems.filter((p) => !/NetworkError|NS_ERROR|Failed to load|CORS|Cross-Origin/i.test(p));
    expect('no errors in the page', ours.length === 0, ours);

    // the extension's own pages, in three interface languages: they all draw, without an error. Firefox does not let the test drive a
    // tab to an extension address, so the library tab opened above walks itself from page to page.
    const lib = tabs.find((t) => /^moz-extension:.*library\.html/.test(t.url));
    const base = lib.url.replace(/library\/.*$/, '');
    const inLib = async (expression) => {
      const r = await send('script.evaluate', { expression: `(async () => JSON.stringify(await (${expression})))()`, target: { context: lib.context }, awaitPromise: true, resultOwnership: 'none' });
      if (r.type === 'exception') throw new Error(r.exceptionDetails.text);
      return r.result.value === undefined ? undefined : JSON.parse(r.result.value);
    };
    const pages = ['popup/popup.html', ...['all', 'later', 'history', 'notes', 'stats', 'backup'].map((x) => 'library/library.html?' + x + '#' + x), 'whatsnew/whatsnew.html?from=1.1.1', 'whatsnew/whatsnew.html?welcome=1'];
    const drawn = [];
    const start = problems.length;
    for (const ui of ['en', 'he', 'ja']) {
      await inLib(`browser.storage.sync.set({ uiLang: '${ui}' }).then(() => true)`);
      for (const pg of pages) {
        await inLib(`(location.href = ${JSON.stringify(base + pg)}, true)`).catch(() => {});
        await sleep(900);
        const r = await inLib(`({ at: location.href, dir: document.documentElement.dir || 'ltr', text: document.body.innerText.trim().length })`);
        if (!(r.at === base + pg && r.text > 20 && (r.dir === 'rtl') === (ui === 'he'))) drawn.push(ui + ' ' + pg + ' ' + JSON.stringify(r));
      }
    }
    expect('the popup, every library tab and the what\'s-new pages draw in English, Hebrew and Japanese', drawn.length === 0, drawn);
    expect('no errors on the extension\'s pages', problems.length === start, problems.slice(start));
    process.exitCode = report('firefox');
  } catch (e) {
    console.error('E2E ERROR', e);
    process.exitCode = 1;
  } finally {
    if (ws) ws.send(JSON.stringify({ id: 1e6, method: 'browser.close', params: {} }));
    await sleep(1500);
    fx.kill();
    server.kill();
    await sleep(500);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* still in use */ }
  }
})();
