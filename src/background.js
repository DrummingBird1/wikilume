/* WikiLume – background service worker (an event page in Firefox). Two small jobs, no state, no requests: pass the "toggle reader"
   keyboard command on to the active tab, and open the library when the reader asks for it (a web page cannot open it itself). */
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
  if (msg && msg.type === 'wf-library') chrome.tabs.create({ url: chrome.runtime.getURL('library/library.html') });
});
