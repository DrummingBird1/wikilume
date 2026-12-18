/* WikiLume – background service worker (an event page in Firefox). Three small jobs, no requests: pass the "toggle reader" keyboard
   command on to the active tab, open the library when the reader asks for it (a web page cannot open it itself), and open the
   what's-new page after every install or update (src/releases.js decides when). */
if (typeof importScripts === 'function') importScripts('releases.js'); // Firefox loads it before this file (tools/pack.js)

chrome.commands.onCommand.addListener((command) => {
  if (command !== 'toggle-reader') return;
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (!tab || tab.id == null) return;
    // pages without our content script have no receiver: ignore that error
    chrome.tabs.sendMessage(tab.id, { type: 'wf-toggle' }, () => void chrome.runtime.lastError);
  });
});

chrome.runtime.onMessage.addListener((msg) => {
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
