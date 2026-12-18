/* WikiLume – background service worker (an event page in Firefox). Three small jobs, no requests: pass the "toggle reader" keyboard
   command on to the active tab, open the library when the reader asks for it (a web page cannot open it itself), and open the
   what's-new page after every install or update (src/releases.js decides when). It also writes the reading-time ticks of every tab,
   one after another, so two tabs adding to the same day cannot overwrite each other's minutes (src/stats.js reads, adds, then writes). */
if (typeof importScripts === 'function') importScripts('releases.js', 'stats.js'); // Firefox loads them before this file (tools/pack.js)

chrome.commands.onCommand.addListener((command) => {
  if (command !== 'toggle-reader') return;
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (!tab || tab.id == null) return;
    // pages without our content script have no receiver: ignore that error
    chrome.tabs.sendMessage(tab.id, { type: 'wf-toggle' }, () => void chrome.runtime.lastError);
  });
});

let statsQueue = Promise.resolve();
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg && msg.type === 'wf-stat' && sender.id === chrome.runtime.id) {
    const ms = Number(msg.ms);
    const article = typeof msg.article === 'string' && msg.article.length <= 300 ? msg.article : '';
    if (!(ms > 0 && ms <= 10 * 60 * 1000)) return;
    statsQueue = statsQueue.then(() => self.WF.stats.add(ms, article)).then(() => reply(true), () => reply(false));
    return true; // the answer comes after the write
  }
  if (msg && msg.type === 'wf-library') chrome.tabs.create({ url: chrome.runtime.getURL('library/library.html' + (/^[a-z]{1,12}$/.test(msg.tab || '') ? '#' + msg.tab : '')) });
});

chrome.runtime.onInstalled.addListener(async (details) => {
  const todo = self.WF.releases.onInstalled(details, chrome.runtime.getManifest().version);
  if (!todo) return;
  // the popup shows a short summary until it is closed (an install gets the welcome page only)
  if (todo.page === 'update') await chrome.storage.local.set({ whatsNew: { version: todo.version, from: todo.from, open: true } });
  const q = todo.page === 'welcome' ? '?welcome=1' : '?from=' + encodeURIComponent(todo.from);
  chrome.tabs.create({ url: chrome.runtime.getURL('whatsnew/whatsnew.html' + q) });
});
