// Shared helpers for the end-to-end checks: start a throw-away headless Chrome with the extension loaded, talk to it over
// the DevTools protocol, and collect assertions. No dependencies (needs Node 22+ for the global WebSocket).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const EXT = path.join(ROOT, 'extension'); // the extension itself (rule R-AI-41)
const MOCK_PORT = Number(process.env.MOCK_PORT) || 8767;
const EXT_DIRS = ['_locales', 'icons', 'popup', 'library', 'whatsnew', 'src'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function findChrome() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidates = [];
  if (process.platform === 'win32') {
    for (const base of [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA]) {
      if (base) candidates.push(path.join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    }
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium');
  } else {
    for (const dir of (process.env.PATH || '').split(path.delimiter)) {
      for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) candidates.push(path.join(dir, n));
    }
  }
  const hit = candidates.find((p) => {
    try { return fs.statSync(p).isFile(); } catch (e) { return false; }
  });
  if (!hit) throw new Error('Chrome not found. Set CHROME_PATH to a Chrome or Chromium executable.');
  return hit;
}

/** Copy only what ships in the extension, and let it run on the local mock site instead of wikipedia.org. */
function prepareExtension(dest, real, from = EXT) {
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  for (const name of EXT_DIRS.filter((d) => fs.existsSync(path.join(from, d)))) fs.cpSync(path.join(from, name), path.join(dest, name), { recursive: true });
  const mf = JSON.parse(fs.readFileSync(path.join(from, 'manifest.json'), 'utf8'));
  if (!real) {
    mf.content_scripts[0].matches = ['http://127.0.0.1/*'];
    delete mf.content_scripts[0].exclude_matches;
  }
  fs.writeFileSync(path.join(dest, 'manifest.json'), JSON.stringify(mf, null, 2));
}

/**
 * Start Chrome. `intercept(request)` (optional) answers requests to Wikimedia and returns
 * { status, headers, body }; anything it does not answer gets offline(). Unless `real` is set, nothing ever leaves the computer.
 */
const WIKIMEDIA = ['https://*.wikipedia.org/*', 'https://*.wikidata.org/*', 'https://*.wikimedia.org/*'];
const PIXELS = '<svg xmlns="http://www.w3.org/2000/svg" width="960" height="400"><rect width="960" height="400" fill="#0ea5e9"/></svg>';
/** What Wikimedia answers when a check does not say otherwise: a picture for picture addresses, 404 for the rest. */
const offline = (req) => {
  const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'api-user-agent' };
  if (/\.(jpe?g|png|svg)(\?|$)/i.test(req.url)) return { headers: { 'Content-Type': 'image/svg+xml' }, body: PIXELS };
  return { status: req.method === 'OPTIONS' ? 200 : 404, headers: cors, body: '' };
};

/** `from`: another copy of the extension's source. `home`: the folder of an earlier browser closed with close(true), to go on with its profile.
    `pipe`: also open the DevTools pipe, which alone may install an extension while the browser runs (loadUnpacked, used to update it). */
async function startChrome({ intercept, real, from, home, pipe } = {}) {
  const tmp = home || fs.mkdtempSync(path.join(os.tmpdir(), 'wikilume-e2e-'));
  fs.rmSync(path.join(tmp, 'profile', 'DevToolsActivePort'), { force: true });
  const extDir = path.join(tmp, 'ext');
  const profile = path.join(tmp, 'profile');
  prepareExtension(extDir, real, from);
  const args = [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--load-extension=${extDir}`,
    '--disable-features=DisableLoadExtensionCommandLineSwitch', '--no-first-run', '--no-default-browser-check', '--window-size=1400,900',
  ];
  if (process.getuid && process.getuid() === 0) args.push('--no-sandbox');
  if (pipe) args.push('--remote-debugging-pipe', '--enable-unsafe-extension-debugging');
  args.push('about:blank');
  const chrome = spawn(findChrome(), args, { stdio: pipe ? ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] : 'ignore' });
  /** Install (or update in place) the unpacked extension in `dir`, as the browser does with an update. Needs `pipe`. */
  let pipeId = 0;
  let pipeBuf = '';
  const pipeWait = new Map();
  if (pipe) {
    chrome.stdio[4].on('data', (d) => {
      pipeBuf += d;
      for (let i; (i = pipeBuf.indexOf('\0')) >= 0; pipeBuf = pipeBuf.slice(i + 1)) {
        const m = JSON.parse(pipeBuf.slice(0, i));
        if (pipeWait.has(m.id)) { pipeWait.get(m.id)(m); pipeWait.delete(m.id); }
      }
    });
  }
  const loadUnpacked = (dir) => new Promise((res) => {
    const i = ++pipeId;
    pipeWait.set(i, (m) => res(m.result ? m.result.id : 'error: ' + JSON.stringify(m.error)));
    chrome.stdio[3].write(JSON.stringify({ id: i, method: 'Extensions.loadUnpacked', params: { path: dir } }) + '\0');
  });

  // with port 0 Chrome picks a free port and writes it to DevToolsActivePort
  let port = 0;
  for (let i = 0; i < 80 && !port; i++) {
    try { port = Number(fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch (e) { await sleep(250); }
  }
  if (!port) { chrome.kill(); throw new Error('Chrome did not start'); }

  // Branded Chrome ignores --load-extension without an error, and a check against such a browser would prove nothing
  let loaded = false;
  let extId = '';
  for (let i = 0; i < 40 && !loaded; i++) {
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const worker = targets.find((x) => x.url.startsWith('chrome-extension://') && x.url.endsWith('/src/background.js'));
    loaded = !!worker;
    if (worker) extId = new URL(worker.url).hostname;
    if (!loaded) await sleep(250);
  }
  if (!loaded) {
    chrome.kill();
    throw new Error('The extension did not load. Use Chrome for Testing or Chromium (set CHROME_PATH); branded Chrome ignores --load-extension.');
  }

  const problems = [];
  const requests = []; // everything that tried to reach Wikimedia
  const opened = []; // pages the extension opened by itself (the welcome and what's-new pages), recorded and closed
  const ours = new Set(); // tabs the checks opened

  // the page is opened blank and navigated only once the listeners are on, so the first load is checked too
  async function newTab(url = 'about:blank') {
    const t = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    ours.add(t.id);
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    let id = 0;
    const pending = new Map();
    let isolated = []; // the extension's own script worlds in this tab (content scripts run there, not in the page)
    let send;
    ws.onmessage = async (m) => {
      const d = JSON.parse(m.data);
      if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); return; }
      if (d.method === 'Runtime.executionContextsCleared') isolated = [];
      if (d.method === 'Runtime.executionContextCreated' && (d.params.context.auxData || {}).type === 'isolated' && /WikiLume/.test(d.params.context.name)) isolated.push(d.params.context.id);
      if (d.method === 'Runtime.exceptionThrown') {
        problems.push('EXCEPTION ' + JSON.stringify(d.params.exceptionDetails.exception && d.params.exceptionDetails.exception.description));
      } else if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) {
        const text = d.params.args.map((a) => a.value || a.description).join(' ');
        if (!/Datadog Browser SDK/.test(text)) problems.push(d.params.type + ' ' + text); // Edge's own new-tab page
      } else if (d.method === 'Fetch.requestPaused') {
        requests.push({ url: d.params.request.url, method: d.params.request.method, headers: d.params.request.headers });
        const res = (d.params.request.method !== 'OPTIONS' && intercept && intercept(d.params.request)) || offline(d.params.request);
        await send('Fetch.fulfillRequest', {
          requestId: d.params.requestId,
          responseCode: res.status || 200,
          responseHeaders: Object.entries(res.headers || {}).map(([name, value]) => ({ name, value })),
          body: Buffer.from(res.body || '').toString('base64'),
        });
      }
    };
    // a page that never answers (for example waiting for an animation frame in a hidden tab) must fail the check, not hang it
    send = (method, params = {}) => new Promise((res, rej) => {
      const i = ++id;
      const late = setTimeout(() => { pending.delete(i); rej(new Error(`no answer to ${method} within 60 s: ${JSON.stringify(params).slice(0, 200)}`)); }, 60000);
      pending.set(i, (d) => { clearTimeout(late); res(d); });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
    await send('Runtime.enable');
    await send('Page.enable');
    // tells the mock site to leave out its own copy of the scripts: only the real extension may build the reader.
    // A cookie, not an extra header: a header would also reach the cross-origin requests and force CORS preflights on them.
    await send('Network.setCookie', { name: 'wikilume-extension', value: '1', url: `http://127.0.0.1:${MOCK_PORT}` });
    if (!real) await send('Fetch.enable', { patterns: WIKIMEDIA.map((urlPattern) => ({ urlPattern })) });
    const tab = {
      send,
      ev: async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result.result.value,
      /** Like ev, but inside the extension's content-script world (for example to stand in for the speech engine). */
      evExt: async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, contextId: isolated[isolated.length - 1] })).result.result.value,
      // a tab in the background gets no animation frames, so the one being checked always comes first
      nav: async (u, waitMs = 3500) => { if (!u.startsWith('chrome-extension:')) front = send; await send('Page.bringToFront'); await send('Page.navigate', { url: u }); await sleep(waitMs); },
      /** Wait until `expr` is truthy (up to `ms`), and return its last value either way. */
      until: async (expr, ms = 6000) => {
        let v;
        for (const end = Date.now() + ms; Date.now() < end; await sleep(120)) if ((v = await tab.ev(expr))) break;
        return v;
      },
      close: () => ws.close(),
    };
    if (url !== 'about:blank') await tab.nav(url);
    return tab;
  }

  /** Run an expression inside the extension itself (its popup page), where chrome.storage is available. */
  let extTab = null;
  let front = null; // the page tab to go back to
  async function ext(expr) {
    if (!extTab) {
      extTab = await newTab('about:blank');
      await extTab.nav(`chrome-extension://${extId}/popup/popup.html`, 900);
    }
    const value = await extTab.ev(expr);
    if (front) await front('Page.bringToFront');
    return value;
  }
  const setSettings = (patch) => ext(`chrome.storage.sync.set(${JSON.stringify(patch)}).then(() => true)`);

  // Some seconds after its start Edge opens tabs of its own (new tab page, sign-in). They cover the page under test, which then gets no
  // frames: smooth scrolls stop half way and timers crawl. Close them and put our page back in front.
  let watching = true;
  const watch = (async () => {
    while (watching) {
      try {
        const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
        const own = list.filter((x) => x.type === 'page' && !ours.has(x.id) && /^(edge|chrome):\/\/|^https:\/\/ntp\.msn\.com\//.test(x.url));
        for (const x of list) {
          if (x.type === 'page' && !ours.has(x.id) && x.url.startsWith(`chrome-extension://${extId}/whatsnew/`)) {
            opened.push(x.url);
            own.push(x);
          }
        }
        for (const x of own) await fetch(`http://127.0.0.1:${port}/json/close/${x.id}`);
        if (own.length && front) await front('Page.bringToFront');
      } catch (e) { /* the browser is closing */ }
      await sleep(400);
    }
  })();

  async function close(keep) {
    watching = false;
    await watch;
    if (keep) {
      // a clean exit, so that the profile is written out
      const v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
      const ws = new WebSocket(v.webSocketDebuggerUrl);
      await new Promise((r) => (ws.onopen = r));
      const gone = new Promise((r) => chrome.once('exit', r));
      ws.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
      await Promise.race([gone, sleep(8000)]);
      await sleep(500);
      return;
    }
    chrome.kill();
    await sleep(500);
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* ignore */ }
  }

  return { newTab, close, problems, requests, opened, ext, setSettings, loadUnpacked, extId, tmp, extDir, port };
}

/** Tiny assertion collector: expect() records failures, report() prints them and returns the process exit code. */
function makeExpect() {
  const failures = [];
  let count = 0;
  return {
    expect(name, ok, detail) {
      count++;
      if (!ok) failures.push(name + (detail !== undefined ? '  ->  ' + JSON.stringify(detail) : ''));
    },
    report(title) {
      if (failures.length) {
        console.error(`\nFAIL ${title}: ${failures.length} of ${count} checks failed`);
        failures.forEach((f) => console.error('  - ' + f));
        return 1;
      }
      console.log(`\nPASS ${title}: ${count} checks`);
      return 0;
    },
  };
}

module.exports = { EXT_DIRS, EXT, prepareExtension, ROOT, MOCK_PORT, sleep, startChrome, makeExpect, findChrome };
