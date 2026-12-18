// Needs the mock server (node tests/e2e/mock-server.js, or just run `npm run e2e`).
// Real-Chrome check of bookmarks: chrome.storage.local persistence and live sync between two tabs.
'use strict';
const { MOCK_PORT, startChrome, makeExpect } = require('./harness');

const PAGE = `http://127.0.0.1:${MOCK_PORT}/wiki/Ada_Example`;
const STATE = `(() => {
  const c = document.querySelector('.wf-bm-chip');
  return { saved: !!c && c.classList.contains('saved'), rows: document.querySelectorAll('.wf-bm-item').length };
})()`;

(async () => {
  const { expect, report } = makeExpect();
  const browser = await startChrome();
  /** The chip and the list follow storage asynchronously: wait for them, up to 4 seconds. */
  const state = async (tab, name, want) => {
    let got;
    for (let i = 0; i < 40; i++) {
      got = await tab.ev(STATE);
      if (JSON.stringify(got) === JSON.stringify(want)) break;
      await new Promise((r) => setTimeout(r, 100));
    }
    expect(name, JSON.stringify(got) === JSON.stringify(want), got);
  };
  try {
    const a = await browser.newTab(PAGE);
    await state(a, 'starts unsaved with an empty list', { saved: false, rows: 0 });

    await a.ev(`document.querySelector('.wf-bm-chip').click()`);
    await new Promise((r) => setTimeout(r, 600));
    await state(a, 'saving updates the chip and the list', { saved: true, rows: 1 });

    await a.nav(PAGE);
    await state(a, 'the bookmark survives a reload', { saved: true, rows: 1 });

    const b = await browser.newTab(PAGE);
    await state(b, 'a second tab sees the bookmark', { saved: true, rows: 1 });

    await a.ev(`document.querySelector('.wf-bm-chip').click()`);
    await new Promise((r) => setTimeout(r, 800));
    await state(a, 'removing in tab A works', { saved: false, rows: 0 });
    await state(b, 'tab B follows through storage.onChanged', { saved: false, rows: 0 });

    // reading history: scroll half way (on a page made tall enough), reload, and the "continue reading" chip must appear
    const h1 = await browser.newTab(PAGE);
    await h1.ev(`(async () => {
      await new Promise(r => setTimeout(r, 2000)); // let the reader finish building and attach the scroll listener
      const pad = document.createElement('div'); pad.style.height = '4000px'; document.getElementById('wf-root').append(pad);
      await new Promise(r => setTimeout(r, 300));
      // jump without the reader's smooth scrolling, which would still be moving when the save delay is counted
      window.scrollTo({ top: (document.documentElement.scrollHeight - innerHeight) / 2, behavior: 'instant' });
      await new Promise(r => setTimeout(r, 1500));
    })()`);
    await h1.nav(PAGE);
    await new Promise((r) => setTimeout(r, 1500)); // the saved position is read asynchronously
    const chip = await h1.ev(`(() => { const c = document.querySelector('.wf-continue-chip'); return c ? c.textContent : null; })()`);
    expect('reopening a half-read article offers "continue reading"', !!chip && /\d+%/.test(chip), chip);

    // leaving before the delayed save ran: the position has to be written on the way out
    await h1.ev(`(async () => {
      const pad = document.createElement('div'); pad.style.height = '4000px'; document.getElementById('wf-root').append(pad);
      await new Promise(r => setTimeout(r, 300));
      window.scrollTo({ top: (document.documentElement.scrollHeight - innerHeight) * 0.8, behavior: 'instant' });
      await new Promise(r => requestAnimationFrame(() => setTimeout(r, 50)));
    })()`);
    await h1.nav(PAGE);
    await new Promise((r) => setTimeout(r, 1500));
    const later = await h1.ev(`(() => { const c = document.querySelector('.wf-continue-chip'); return c ? c.textContent : null; })()`);
    expect('leaving right after scrolling still keeps the position', !!later && /80%/.test(later), later);
    h1.close();

    expect('no console errors or exceptions in the page', browser.problems.length === 0, browser.problems);
    a.close();
    b.close();
  } catch (e) {
    console.error('E2E ERROR', e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
  if (!process.exitCode) process.exitCode = report('chrome-bookmarks');
})();
