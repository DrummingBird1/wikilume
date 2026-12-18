// The reader without a mouse: keyboard, focus, names and roles; the footnote card; the shortcuts switch; reading aloud without a voice.
'use strict';
const { MOCK_PORT, startChrome, makeExpect, sleep } = require('./harness');

const PAGE = `http://127.0.0.1:${MOCK_PORT}/wiki/Wide_Test`;

(async () => {
  const { expect, report } = makeExpect();
  const browser = await startChrome();
  try {
    const tab = await browser.newTab();
    await browser.setSettings({ uiLang: 'en' });
    const VK = { Tab: 9, Escape: 27, Enter: 13 };
    const key = async (k, mod = 0) => {
      const base = { key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k, windowsVirtualKeyCode: VK[k] || k.toUpperCase().charCodeAt(0), modifiers: mod };
      await tab.send('Input.dispatchKeyEvent', { type: 'keyDown', text: k.length === 1 ? k : k === 'Enter' ? '\r' : undefined, ...base });
      await tab.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
      await sleep(60);
    };
    const at = () => tab.ev(`(() => { const e = document.activeElement; return { tag: e.tagName, cls: String(e.className), text: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40) }; })()`);
    await tab.nav(PAGE, 1800);

    await key('Tab');
    const skip = await at();
    expect('the first Tab stop is "skip to the article"', skip.cls === 'wf-skip', skip);

    const names = await tab.ev(`[...document.querySelectorAll('#wf-root :is(button, input, select, a[href])')].filter((e) => !e.closest('.wf-article, .wf-aside-body, #catlinks') && !(e.getAttribute('aria-label') || e.textContent.trim() || e.title || (e.labels && e.labels.length))).map((e) => e.outerHTML.slice(0, 120))`);
    expect('every control of ours has a name', names.length === 0, names);

    // footnotes
    await tab.ev(`document.querySelector('.wf-article sup.reference a').focus()`);
    await key('Enter');
    await sleep(200);
    const note = await tab.ev(`(() => { const c = document.querySelector('.wf-card'); return { open: !c.hidden, role: c.getAttribute('role'), text: c.querySelector('.wf-card-ref').textContent.slice(0, 30), inside: c.contains(document.activeElement), y: scrollY, dup: document.querySelectorAll('[id="cite_note-1"]').length }; })()`);
    expect('Enter on a citation opens its note in place, with the focus in it', note.open && note.role === 'dialog' && note.text.length > 10 && note.inside && note.y < 600 && note.dup === 1, note);
    await key('Escape');
    const left = await tab.ev(`({ hidden: document.querySelector('.wf-card').hidden, back: document.activeElement === document.querySelector('.wf-article sup.reference a') })`);
    expect('Escape closes the note and returns to the citation', left.hidden && left.back, left);

    // help dialog: focus goes in, stays in, comes back
    await key('?');
    const help = await tab.ev(`({ open: !document.querySelector('.wf-help').hidden, inside: document.querySelector('.wf-help').contains(document.activeElement) })`);
    await key('Tab'); await key('Tab');
    const still = await tab.ev(`document.querySelector('.wf-help').contains(document.activeElement)`);
    await key('Escape');
    const closed = await tab.ev(`({ hidden: document.querySelector('.wf-help').hidden, back: !!document.activeElement.closest('sup.reference') })`);
    expect('the shortcuts help holds the focus and gives it back', help.open && help.inside && still && closed.hidden && closed.back, { help, still, closed });

    // lightbox
    await tab.ev(`document.querySelector('.wf-article a.mw-file-description').focus()`);
    await key('Enter');
    await sleep(200);
    for (let i = 0; i < 6; i++) await key('Tab');
    const lb = await tab.ev(`({ open: !document.querySelector('.wf-lb').hidden, inside: document.querySelector('.wf-lb').contains(document.activeElement) })`);
    await key('Escape');
    const lbBack = await tab.ev(`document.querySelector('.wf-lb').hidden && document.activeElement.matches('a.mw-file-description')`);
    expect('the picture viewer holds the focus and gives it back', lb.open && lb.inside && lbBack, { lb, lbBack });

    // popovers
    await tab.ev(`document.querySelectorAll('.wf-header-inner .wf-menu > .wf-btn')[2].focus()`);
    await key('Enter');
    await key('Tab');
    const pop = await tab.ev(`({ expanded: document.querySelectorAll('.wf-header-inner .wf-menu > .wf-btn')[2].getAttribute('aria-expanded'), inside: !!document.activeElement.closest('.wf-pop') })`);
    await key('Escape');
    const popBack = await tab.ev(`document.activeElement === document.querySelectorAll('.wf-header-inner .wf-menu > .wf-btn')[2]`);
    expect('a popover opens from the keyboard and Escape returns to its button', pop.expanded === 'true' && pop.inside && popBack, { pop, popBack });

    // focus mode, then the single-key switch
    await tab.ev('document.activeElement.blur()');
    await key('f');
    const focus = await tab.ev(`({ on: document.documentElement.classList.contains('wf-focus'), toc: getComputedStyle(document.querySelector('.wf-toc')).display, aside: getComputedStyle(document.querySelector('.wf-aside')).display, wide: document.documentElement.scrollWidth <= innerWidth })`);
    expect('"f" hides both side columns', focus.on && focus.toc === 'none' && focus.aside === 'none' && focus.wide, focus);
    await key('f');
    await browser.setSettings({ keys: false });
    await sleep(300);
    await key('f'); await key('?');
    const off = await tab.ev(`({ focus: document.documentElement.classList.contains('wf-focus'), help: document.querySelector('.wf-help').hidden })`);
    expect('with single-key shortcuts switched off no letter does anything', !off.focus && off.help, off);

    // reading aloud: a language without a voice is announced, not read by a foreign voice
    await tab.ev(`document.documentElement.lang`);
    const voices = await tab.ev(`new Promise((r) => { const v = speechSynthesis.getVoices(); if (v.length) return r(v.filter((x) => x.localService).map((x) => x.lang)); speechSynthesis.addEventListener('voiceschanged', () => r(speechSynthesis.getVoices().filter((x) => x.localService).map((x) => x.lang)), { once: true }); setTimeout(() => r([]), 1500); })`);
    await tab.ev(`[...document.querySelectorAll('.wf-actions .wf-chip')].find((b) => b.textContent === 'Listen').click()`);
    await sleep(2200);
    const spoken = await tab.ev(`({ player: !!document.querySelector('.wf-player:not([hidden])'), toast: (document.querySelector('.wf-toast.show') || {}).textContent })`);
    const hasEnglish = voices.some((v) => /^en/i.test(v));
    expect('reading aloud shows its player, or says that there is no voice', hasEnglish ? spoken.player : !spoken.player && /No voice/.test(spoken.toast || ''), { hasEnglish, spoken });

    // reduced motion
    await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await tab.nav(PAGE, 1500);
    const still2 = await tab.ev(`(async () => { document.querySelectorAll('.wf-toc a')[5].click(); await new Promise((r) => requestAnimationFrame(() => r())); const y = scrollY; await new Promise((r) => setTimeout(r, 400)); return { y, later: scrollY }; })()`);
    expect('with reduced motion nothing glides', still2.y > 0 && still2.y === still2.later, still2);

    expect('no console errors or exceptions', browser.problems.length === 0, browser.problems);
  } catch (e) {
    console.error('E2E ERROR', e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
  if (!process.exitCode) process.exitCode = report('chrome-access');
})();
