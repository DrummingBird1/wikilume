/* WikiLume – content script.
   Takes over a rendered Wikipedia article page: keeps Wikipedia's own article DOM (so every template, table,
   formula and gadget keeps working), but swaps the surrounding skin for a clean reader layout. */
(function () {
  'use strict';

  const WF = globalThis.WF;
  if (!WF) return;

  const html = document.documentElement;
  const BYPASS_KEY = 'wf-bypass';
  const NS = 'http://www.w3.org/2000/svg';
  const WIKI = WF.wiki;
  const API = WF.api;

  /* ------------------------------------------------------------------ helpers */

  function h(tag, cls, ...kids) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    for (const k of kids) {
      if (k == null || k === false) continue;
      e.append(k.nodeType ? k : document.createTextNode(String(k)));
    }
    return e;
  }

  const ICONS = {
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    shuffle: '<path d="m18 14 4 4-4 4"/><path d="m18 2 4 4-4 4"/><path d="M2 18h1.97a4 4 0 0 0 3.3-1.7l5.46-8.6a4 4 0 0 1 3.3-1.7H22"/><path d="M2 6h1.97a4 4 0 0 1 3.6 2.2"/><path d="M22 18h-6.04a4 4 0 0 1-3.3-1.8l-.36-.45"/>',
    globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
    moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    external: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    volume: '<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    chevron: '<path d="m6 9 6 6 6-6"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.8 0"/>',
    bookmark: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
    languages: '<path d="m5 8 6 6"/><path d="m4 14 6-6 2-3"/><path d="M2 5h12"/><path d="M7 2h1"/><path d="m22 22-5-10-5 10"/><path d="M14 18h6"/>',
    sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/>',
    timeline: '<path d="M8 6h10"/><path d="M6 12h9"/><path d="M11 18h7"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    chevL: '<path d="m15 18-6-6 6-6"/>',
    chevR: '<path d="m9 18 6-6-6-6"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    expand: '<path d="M15 3h6v6"/><path d="M9 21H3v-6"/><path d="m21 3-7 7"/><path d="m3 21 7-7"/>',
    copy: '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
    play: '<path d="m6 4 14 8-14 8z"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    quote: '<path d="M9 7H5a1 1 0 0 0-1 1v5h5V7Zm0 6c0 2-1 4-4 4"/><path d="M20 7h-4a1 1 0 0 0-1 1v5h5V7Zm0 6c0 2-1 4-4 4"/>',
    library: '<path d="M4 4v16M9 4v16M14 4.5l5 15"/>',
    book: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
    printer: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3h12v6"/><rect x="6" y="14" width="12" height="7" rx="1"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  };

  /** SVG shapes from our own short markup above, built as elements (no innerHTML anywhere in the extension). */
  function shapes(parent, markup) {
    for (const [, tag, attrs] of markup.matchAll(/<(\w+) ([^>]*?)\/>/g)) {
      const e = document.createElementNS(NS, tag);
      for (const [, k, v] of attrs.matchAll(/([\w-]+)="([^"]*)"/g)) e.setAttribute(k, v);
      parent.append(e);
    }
    return parent;
  }

  function icon(name) {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('class', 'wf-i');
    s.setAttribute('aria-hidden', 'true');
    return shapes(s, ICONS[name]);
  }

  function logo() {
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 32 32');
    s.setAttribute('aria-hidden', 'true');
    const g = document.createElementNS(NS, 'linearGradient');
    Object.entries({ id: 'wf-logo-grad', x1: 0, y1: 0, x2: 1, y2: 1 }).forEach(([k, v]) => g.setAttribute(k, v));
    s.append(shapes(g, '<stop offset="0" stop-color="#4f46e5"/><stop offset="1" stop-color="#0d9488"/>'));
    return shapes(s, '<rect x="1" y="1" width="30" height="30" rx="7.5" fill="url(#wf-logo-grad)"/><path d="M6.5 13 11 24.5l5-9 5 9 4.5-11.5" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="16" cy="7.25" r="2.5" fill="#fcd34d"/>');
  }

  const domReady = () =>
    document.readyState !== 'loading'
      ? Promise.resolve()
      : new Promise((r) => document.addEventListener('DOMContentLoaded', r, { once: true }));

  const motion = () => (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');

  /** Scroll to where `top()` says. Long smooth scrolls take seconds and are dropped half way when the layout changes under them, so a far
      target is approached in one step and only the last bit is animated. */
  function travel(top) {
    const far = top() - window.scrollY;
    if (Math.abs(far) > innerHeight * 1.5) window.scrollTo({ top: top() - Math.sign(far) * innerHeight * 0.4, behavior: 'instant' });
    window.scrollTo({ top: top(), behavior: motion() });
    arrive(top);
  }

  /** Browsers sometimes drop a smooth scroll on the way (seen in Edge). Once the page stands still short of its goal, go the rest at once,
      unless the reader has taken over in the meantime. */
  let trip = 0;
  function arrive(top) {
    const me = ++trip;
    const own = new AbortController();
    const over = () => own.abort();
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) window.addEventListener(type, over, { passive: true, signal: own.signal });
    let last = -1;
    let looks = 0;
    const look = () => {
      if (own.signal.aborted) return;
      const y = window.scrollY;
      const goal = Math.max(0, Math.min(top(), document.documentElement.scrollHeight - innerHeight));
      if (me !== trip || ++looks > 25 || Math.abs(y - goal) <= 2) return over();
      if (y === last) window.scrollTo({ top: goal, behavior: 'instant' }); // looked at once more: a late frame of the old scroll may undo it
      last = y;
      setTimeout(look, 160);
    };
    setTimeout(look, 160);
  }

  const debounce = (fn, ms) => {
    let id;
    return (...a) => {
      clearTimeout(id);
      id = setTimeout(() => fn(...a), ms);
    };
  };

  function bypassed() {
    try {
      return sessionStorage.getItem(BYPASS_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  /* Cheap URL test that runs at document_start, before anything is parsed. */
  function quickGate() {
    let u;
    try {
      u = new URL(location.href);
    } catch (e) {
      return false;
    }
    const bad = ['action', 'oldid', 'diff', 'printable', 'redirect', 'search', 'mobileaction', 'veaction'];
    if (bad.some((k) => u.searchParams.has(k))) return false;
    if (WIKI.parsePath(u.pathname)) return true;
    if (u.pathname === '/w/index.php' && u.searchParams.has('title')) return true;
    return false;
  }

  /* ------------------------------------------------------------------ state */

  let settings = null;
  let t = (k) => k;
  let uiLang = 'en';
  let pageLang = 'en';
  let reloading = false;
  let built = false;
  const ui = {}; // references to chrome elements, set during build
  const BM = WF.bookmarks;
  let facts = null; // what the page itself says about the article, see src/wiki-dom.js
  let pageBm = null; // identity of the article being read: { host, key, title }

  const reload = () => {
    if (reloading) return;
    reloading = true;
    location.reload();
  };

  const TH = WF.theme;
  let wikiPref = null; // the colour preference the page came with, put back when the reader lets go of the page
  let printing = false; // printed pages are always light, whatever the screen shows

  function resolvedTheme() {
    if (printing) return 'light';
    const sys = !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    return TH.resolve(settings.theme, sys, wikiPref);
  }

  /** Switch Wikipedia's own colours to our theme. Skins without a night mode get the invert fallback (data-wf-dark="invert"). */
  function applyWikiColours(theme) {
    const p = TH.classPatch(html.classList, theme);
    if (p.remove.length) html.classList.remove(...p.remove);
    if (p.add.length) html.classList.add(...p.add);
    if (!TH.isDark(theme)) {
      delete html.dataset.wfDark;
      return;
    }
    const native = TH.isNative(getComputedStyle(html).getPropertyValue('--background-color-base'));
    html.dataset.wfDark = native ? 'native' : 'invert';
    if (!native && built) document.querySelectorAll('#wf-root .wf-article, #wf-root .wf-aside').forEach(markInverted);
  }

  /** Wikipedia's modules bring style sheets of their own after the page is up: look at the colours again when that happens. */
  function watchStyleSheets() {
    const again = debounce(() => {
      repairedFor = '';
      applyDisplay();
    }, 700);
    const mo = new MutationObserver((list) => {
      if (list.some((m) => [...m.addedNodes].some((n) => /^(STYLE|LINK)$/.test(n.nodeName)))) again();
    });
    mo.observe(document.head, { childList: true });
    window.addEventListener('load', again, { once: true });
    setTimeout(() => mo.disconnect(), 60000);
  }

  let undoRepair = null;
  let repairedFor = '';
  function repairColours(theme) {
    if (!built || repairedFor === theme) return;
    repairedFor = theme;
    if (undoRepair) undoRepair();
    undoRepair = null;
    if (html.dataset.wfDark === 'invert') return; // the filter already flips everything
    const roots = Array.from(document.querySelectorAll('#wf-root .wf-article, #wf-root .wf-aside-body'));
    undoRepair = TH.repair(roots, getComputedStyle(html).getPropertyValue('--wf-bg'));
  }

  /** Wikipedia's inline script rewrites the whole class list while the head is parsed, which may be before or after our settings arrive.
      Watch from the first moment, remember the preference it writes, and put our own classes back on top. */
  let classWatch = null;
  let pending = false;
  function watchWikiColours() {
    wikiPref = TH.prefOf(html.classList);
    classWatch = new MutationObserver((records) => {
      const theme = html.dataset.wfTheme;
      const rewritten = pending && !html.classList.contains('wf-pending') && records.some((r) => / ?wf-pending/.test(r.oldValue || ''));
      if (rewritten) html.classList.add('wf-pending');
      if (!theme || rewritten) wikiPref = TH.prefOf(html.classList) || wikiPref;
      if (theme) {
        const p = TH.classPatch(html.classList, theme);
        if (p.remove.length) wikiPref = TH.prefOf(p.remove); // a class we did not set
        if (rewritten || p.remove.length || p.add.length) return applyDisplay();
      }
      classWatch.takeRecords();
    });
    classWatch.observe(html, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  }

  function applyDisplay() {
    const theme = resolvedTheme();
    html.dataset.wfTheme = theme;
    applyWikiColours(theme);
    if (classWatch) classWatch.takeRecords(); // our own change is not news
    repairColours(theme);
    html.dataset.wfFont = settings.font;
    html.dataset.wfWidth = settings.width;
    html.dataset.wfCover = settings.cover === false ? 'off' : 'on';
    html.dataset.wfLine = settings.line;
    html.classList.toggle('wf-justify', !!settings.justify);
    html.classList.toggle('wf-focus', !!settings.focus);
    html.classList.toggle('wf-no-navboxes', settings.navboxes === false);
    html.style.setProperty('--wf-fs', settings.size + 'px');
    if (ui.themeBtn) ui.themeBtn.replaceChildren(icon(TH.isDark(theme) ? 'sun' : 'moon'));
    if (places) places.settle(); // after everything that moves lines, and before the browser's next frame
  }

  function release() {
    html.classList.remove('wf-pending', 'wf-on', 'wf-justify', 'wf-focus', 'wf-no-navboxes');
    delete html.dataset.wfLine;
    if (classWatch) {
      classWatch.disconnect();
      classWatch = null;
      if (wikiPref && TH.prefOf(html.classList) !== wikiPref) {
        html.classList.remove(TH.PREFIX + 'day', TH.PREFIX + 'night', TH.PREFIX + 'os');
        html.classList.add(TH.PREFIX + wikiPref);
      } else if (!wikiPref) html.classList.remove(TH.PREFIX + 'day', TH.PREFIX + 'night');
    }
    delete html.dataset.wfDark;
    delete html.dataset.wfTheme;
    delete html.dataset.wfFont;
    delete html.dataset.wfWidth;
    delete html.dataset.wfCover;
    html.style.removeProperty('--wf-fs');
  }

  function update(patch) {
    Object.assign(settings, patch);
    applyDisplay();
    syncControls();
    Object.assign(unsaved, patch);
    clearTimeout(saveTimer);
    if ('uiLang' in patch || 'enabled' in patch) flushSettings().then(reload);
    else saveTimer = setTimeout(flushSettings, 400);
  }

  // storage.sync allows about two writes a second, so a moving slider is shown at once and saved when it rests
  let unsaved = {};
  let saveTimer = 0;
  function flushSettings() {
    clearTimeout(saveTimer);
    const patch = unsaved;
    if (!Object.keys(patch).length) return Promise.resolve();
    unsaved = {};
    return Promise.resolve(WF.saveSettings(patch)).catch((e) => {
      console.warn('[WikiLume] settings not saved yet, trying again', e);
      unsaved = Object.assign({}, patch, unsaved);
      saveTimer = setTimeout(flushSettings, 30000);
    });
  }
  window.addEventListener('pagehide', flushSettings);

  let asideWasOpen = false;
  // Paper is white: print in the light theme whatever the screen shows, then go back.
  window.addEventListener('beforeprint', () => {
    if (!built) return;
    printing = true;
    asideWasOpen = !!ui.aside && ui.aside.classList.contains('open');
    if (ui.aside) ui.aside.classList.add('open');
    applyDisplay();
  });
  window.addEventListener('afterprint', () => {
    if (!built) return;
    printing = false;
    if (ui.aside) ui.aside.classList.toggle('open', asideWasOpen);
    applyDisplay();
  });

  const syncFns = [];
  const syncControls = () => syncFns.forEach((f) => f());

  /* ------------------------------------------------------------------ entry */

  function main() {
    if (!quickGate()) return;

    // the browser-level "toggle reader" command (see background.js): flip between the reader and Wikipedia's own view
    try {
      chrome.runtime.onMessage.addListener((msg) => {
        if (!msg || msg.type !== 'wf-toggle') return;
        if (bypassed()) {
          try {
            sessionStorage.removeItem(BYPASS_KEY);
          } catch (e) {
            /* ignore */
          }
          location.reload();
        } else {
          goOriginal();
        }
      });
    } catch (e) {
      /* no extension runtime (mock page tests) */
    }

    if (bypassed()) {
      WF.loadSettings().then((s) => {
        if (!s.enabled) return;
        const tt = WF.makeT(WF.resolveLang(s.uiLang, html.lang));
        domReady().then(() => {
          if (!document.body || !document.body.classList.contains('ns-0')) return;
          const b = h('button', 'wf-pill', icon('book'), h('bdi', '', tt('backToReader'))); // bdi: a Hebrew label on an English page
          b.type = 'button';
          b.addEventListener('click', () => {
            try {
              sessionStorage.removeItem(BYPASS_KEY);
            } catch (e) {
              /* ignore */
            }
            location.reload();
          });
          document.body.append(b);
        });
      });
      return;
    }

    const show = () => {
      pending = false;
      html.classList.remove('wf-pending');
    };
    html.classList.add('wf-pending');
    pending = true;
    watchWikiColours();
    const safety = setTimeout(show, 6000);

    WF.loadSettings()
      .then((s) => {
        settings = s;
        watchSettings();
        if (!s.enabled) {
          release();
          return;
        }
        applyDisplay();
        return domReady().then(() => {
          let ok = false;
          try {
            ok = init();
          } catch (e) {
            console.error('[WikiLume] failed, falling back to the original page', e);
            ok = false;
          }
          if (ok) return;
          // Once the article has been moved, letting go would leave an empty page: show Wikipedia's own view instead.
          if (html.classList.contains('wf-on')) goOriginal();
          else release();
        });
      })
      .catch((e) => {
        console.error('[WikiLume]', e);
        release();
      })
      .finally(() => {
        clearTimeout(safety);
        show();
      });
  }

  function watchSettings() {
    WF.onSettingsChanged((ch) => {
      if ('enabled' in ch || 'uiLang' in ch) return reload();
      if (!built) return;
      for (const k of Object.keys(ch)) if (!(k in unsaved)) settings[k] = ch[k]; // do not undo a change still on its way out
      applyDisplay();
      syncControls();
    });
    if (window.matchMedia) {
      const mq = matchMedia('(prefers-color-scheme: dark)');
      const onChange = () => settings && ['auto', 'wiki'].includes(settings.theme) && html.dataset.wfTheme && applyDisplay();
      mq.addEventListener ? mq.addEventListener('change', onChange) : mq.addListener(onChange);
    }
  }

  /* ------------------------------------------------------------------ page analysis */

  function isMainPage() {
    const side = document.querySelector('#n-mainpage-description a, #n-mainpage a');
    if (side) {
      try {
        const sp = new URL(side.href, location.href);
        if (sp.pathname === location.pathname && sp.search === location.search) return true;
      } catch (e) {
        /* ignore */
      }
    }
    return [...document.scripts].some((s) => /"wgIsMainPage"\s*:\s*true/.test(s.textContent || ''));
  }

  function getTitle(h1) {
    try {
      const c = document.querySelector('link[rel="canonical"]');
      const u = new URL(c ? c.href : location.href);
      const q = u.searchParams.get('title');
      if (q) return q;
      const p = WIKI.parsePath(u.pathname);
      if (p) return p.title;
    } catch (e) {
      /* fall through */
    }
    return h1.textContent.trim();
  }

  function findInfobox(content) {
    const firstH2 = content.querySelector('h2');
    for (const el of content.querySelectorAll('table.infobox, .infobox')) {
      if (el.closest('.navbox')) continue;
      if (el.parentElement && el.parentElement.closest('.infobox')) continue;
      if (firstH2 && !(el.compareDocumentPosition(firstH2) & Node.DOCUMENT_POSITION_FOLLOWING)) continue; // must be in the lead
      return el;
    }
    return null;
  }

  function collectHeadings(content) {
    const out = [];
    content.querySelectorAll('h2, h3').forEach((hd) => {
      if (hd.closest('.infobox, .navbox, .toc, #toc, .thumb, table, .sidebar, .hatnote')) return;
      if (hd.id === 'mw-toc-heading') return;
      const id = hd.id || (hd.querySelector('[id]') || {}).id;
      if (!id) return;
      const clone = hd.cloneNode(true);
      clone.querySelectorAll('.mw-editsection, .mw-editsection-like, style').forEach((n) => n.remove());
      const text = clone.textContent.replace(/\s+/g, ' ').trim();
      if (!text) return;
      out.push({ el: hd, id, text, level: hd.tagName === 'H2' ? 2 : 3 });
    });
    return out;
  }

  /** Text of the prose paragraphs (not tables, boxes or captions): the input for the reading-time estimate. */
  const proseParagraphs = (content) => {
    const out = [];
    content.querySelectorAll('.mw-parser-output p').forEach((p) => {
      if (p.closest('table, .navbox, .infobox, .thumb')) return;
      out.push(p.textContent);
    });
    return out;
  };

  const INV_SEL = [
    'table.infobox', '.infobox', 'table.wikitable', '.wikitable', 'table.navbox', '.navbox', '.sidebar', '.ambox', '.tmbox', '.cmbox', '.ombox',
    '.fmbox', '.imbox', '.mbox-small', '.messagebox', '.sistersitebox', '.toccolours', '.quotebox', 'div[style*="background"]', 'table[style*="background"]',
  ].join(',');

  function markInverted(scope) {
    scope.querySelectorAll(INV_SEL).forEach((el) => {
      if (el.parentElement && el.parentElement.closest('.wf-inv')) return;
      el.classList.add('wf-inv');
    });
  }

  /* ------------------------------------------------------------------ build */

  function init() {
    if (document.getElementById('wf-root')) return true;
    const body = document.body;
    const content = document.getElementById('mw-content-text');
    const h1 = document.getElementById('firstHeading');
    if (!body || !content || !h1 || !body.classList.contains('ns-0')) return false;
    if (!content.querySelector('.mw-parser-output')) return false;
    if (isMainPage()) return false;

    pageLang = html.lang || 'en';
    const dir = html.dir || getComputedStyle(html).direction || 'ltr';
    uiLang = WF.resolveLang(settings.uiLang, pageLang);
    t = WF.makeT(uiLang);

    const title = getTitle(h1);
    pageBm = { host: location.hostname, key: title, title: h1.textContent.replace(/\s+/g, ' ').trim() };
    facts = WIKI.facts(document);
    const infobox = findInfobox(content);
    const catlinks = document.getElementById('catlinks');
    const redirected = document.querySelector('#contentSub .mw-redirectedfrom');
    const headings = collectHeadings(content);
    const minutes = WF.timeline.readingMinutes(proseParagraphs(content), pageLang);

    const root = h('div');
    root.id = 'wf-root';
    root.dir = dir;
    root.lang = pageLang;
    ui.root = root;

    /* ---- header ---- */
    const skip = h('a', 'wf-skip', t('skipToArticle'));
    skip.href = '#wf-article';
    root.append(skip, buildHeader(title));

    /* ---- layout ---- */
    const layout = h('div', 'wf-layout');
    if (!infobox) layout.classList.add('wf-no-aside');
    if (headings.length < 2) layout.classList.add('wf-no-toc');
    root.append(layout);

    const hero = buildHero(h1, redirected, minutes, title, !!infobox);
    layout.append(hero);

    let toc = null;
    if (headings.length >= 2) {
      toc = buildToc(headings);
      layout.append(toc.el);
    }

    let aside = null;
    if (infobox) {
      aside = h('aside', 'wf-aside');
      const toggle = h('button', 'wf-aside-toggle', h('span', null, t('quickFacts')), icon('chevron'));
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded', 'false');
      toggle.addEventListener('click', () => toggle.setAttribute('aria-expanded', String(aside.classList.toggle('open'))));
      const abody = h('div', 'wf-aside-body');
      aside.append(toggle, abody);
      layout.append(aside);
      ui.asideBody = abody;
      ui.aside = aside;
    }

    const article = h('article', 'wf-article');
    article.id = 'wf-article';
    article.tabIndex = -1;
    layout.append(article);

    const footer = h('footer', 'wf-footer');
    layout.append(footer);

    const top = h('button', 'wf-top', icon('up'));
    top.type = 'button';
    top.title = t('backToTop');
    top.setAttribute('aria-label', t('backToTop'));
    top.addEventListener('click', () => travel(() => 0));
    root.append(top);
    ui.top = top;

    ui.card = h('div', 'wf-card');
    ui.card.hidden = true;
    root.append(ui.card);

    part('wide content', () => { ui.wide = WF.wide.init({ article: content, h, icon, t, trapFocus, onExpand: hideCard }); });

    /* ---- point of no return: from here the original page is modified ---- */
    Array.from(body.children).forEach((c) => {
      if (!/^(SCRIPT|STYLE|LINK|NOSCRIPT)$/.test(c.tagName)) c.classList.add('wf-hide');
    });
    html.classList.add('wf-on');
    body.append(root);
    try {
      if (infobox) ui.asideBody.append(infobox);
      if (ui.marks) ui.status.prepend(ui.marks); // Wikipedia's own element: good-article star, protection lock, coordinates, spoken version
      article.append(content);
      if (catlinks) footer.append(catlinks);
      footer.append(buildFooterNote(title));
    } catch (e) {
      console.error('[WikiLume] could not restructure the page, reverting to the original view', e);
      goOriginal();
      return true;
    }

    built = true;
    applyDisplay(); // the skin's style sheets are in place now, so the night-mode test is reliable
    wireScroll(toc);
    wirePreviews();
    wireKeys();
    BM.onChange(refreshBookmarkChip);
    refreshBookmarkChip();
    part('place in the text', wirePlaces);
    wireHistory();
    wireLightbox();
    scheduleTimeline();
    if (!facts.complete) loadMeta(title, !!infobox);

    part('wide content', () => ui.wide && ui.wide.start());
    part('pictures', markPictures);
    part('late style sheets', watchStyleSheets);
    part('formulas', wireFormulas);
    part('highlights', wireHighlights);
    part('reading stats', wireStats);
    keepHashInPlace();
    return true;
  }

  /** Optional parts of the reader: when one fails on an unusual page, only that part is missing. */
  function part(name, fn) {
    try {
      fn();
    } catch (e) {
      console.warn('[WikiLume] ' + name + ' is off on this page', e);
    }
  }

  /** Drawings may be transparent with black lettering. Photos, small icons and pictures Wikipedia itself adapts are left alone. */
  function markPictures() {
    for (const img of ui.root.querySelectorAll('.wf-article img, .wf-aside-body img')) {
      if (Number(img.getAttribute('width')) < 90 || !/\.(svg|png|gif)(\/|\?|$)/i.test(img.getAttribute('src') || '')) continue;
      if (!img.closest('.skin-invert, .skin-invert-image, .notheme')) img.classList.add('wf-plate');
    }
  }

  const HEAD_OFFSET = 78; // sticky header plus air: the scroll-margin-top of headings in reader.css, and the scroll-spy line

  function hashTarget() {
    try {
      return location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null;
    } catch (e) {
      return null;
    }
  }

  /** Hold the #fragment target under the header while the article settles (images, collapsible boxes, late style sheets keep changing
      the height above it). Ends for good at the reader's first scroll, key or touch. */
  function keepHashInPlace() {
    const target = hashTarget();
    const nav = performance.getEntriesByType('navigation')[0];
    if (!target || (nav && /^(reload|back_forward)$/.test(nav.type))) return; // the browser puts the reader back where they were
    const align = () => target.scrollIntoView({ behavior: 'instant', block: 'start' });
    const ro = new ResizeObserver(align);
    const events = ['wheel', 'touchstart', 'keydown', 'mousedown', 'hashchange'];
    const stop = () => {
      ro.disconnect();
      events.forEach((n) => window.removeEventListener(n, stop, true));
    };
    events.forEach((n) => window.addEventListener(n, stop, { capture: true, passive: true }));
    setTimeout(stop, 15000);
    ro.observe(ui.root);
    requestAnimationFrame(align);
  }

  /* ---------------------------------------------------------------- header */

  function menuWithPopover(btnIcon, label, popEl, extraBtnClass) {
    const wrap = h('div', 'wf-menu');
    const btn = h('button', 'wf-btn' + (extraBtnClass ? ' ' + extraBtnClass : ''), icon(btnIcon));
    btn.type = 'button';
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.setAttribute('aria-haspopup', 'true');
    btn.setAttribute('aria-expanded', 'false');
    popEl.hidden = true;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = popEl.hidden;
      closePops();
      if (open) {
        popEl.hidden = false;
        btn.setAttribute('aria-expanded', 'true');
        const inp = popEl.querySelector('input[type=text]');
        if (inp) inp.focus();
      }
    });
    popEl.addEventListener('click', (e) => e.stopPropagation());
    wrap.append(btn, popEl);
    wrap._btn = btn;
    return wrap;
  }

  function closePops() {
    document.querySelectorAll('#wf-root .wf-pop:not([hidden])').forEach((p) => {
      const b = p.parentElement && p.parentElement.querySelector('.wf-btn');
      const inside = p.contains(document.activeElement);
      p.hidden = true;
      if (b) b.setAttribute('aria-expanded', 'false');
      if (b && inside) b.focus({ preventScroll: true });
    });
  }

  function buildHeader(title) {
    const header = h('header', 'wf-header');
    const inner = h('div', 'wf-header-inner');
    header.append(inner);

    const menuBtn = h('button', 'wf-btn wf-menu-btn', icon('menu'));
    menuBtn.type = 'button';
    menuBtn.title = t('contents');
    menuBtn.setAttribute('aria-label', t('contents'));
    menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.addEventListener('click', () => toggleDrawer());
    ui.menuBtn = menuBtn;
    inner.append(menuBtn);

    const brand = h('a', 'wf-brand', logo(), h('span', null, t('brand')));
    // The "Main page" link from the original sidebar, if present
    const mp = document.querySelector('#n-mainpage-description a, #n-mainpage a');
    brand.href = mp ? mp.href : location.origin + '/';
    inner.append(brand);

    inner.append(buildSearch());

    // random
    const rnd = h('a', 'wf-btn wf-hide-sm', icon('shuffle'));
    rnd.href = '/wiki/Special:Random';
    rnd.title = t('random');
    rnd.setAttribute('aria-label', t('random'));
    inner.append(rnd);

    // languages
    const langPop = h('div', 'wf-pop wf-lang-pop');
    const langInput = h('input');
    langInput.type = 'text';
    langInput.placeholder = t('filterLanguages');
    langInput.setAttribute('aria-label', t('filterLanguages'));
    const langList = h('ul', 'wf-langlist');
    langPop.append(langInput, langList);
    ui.langList = langList;
    ui.langInput = langInput;
    ui.langs = [];
    langInput.addEventListener('input', renderLangs);
    const langMenu = menuWithPopover('globe', t('languages'), langPop);
    langMenu._btn.addEventListener('click', () => !langPop.hidden && !langList.firstChild && renderLangs()); // up to 300 rows: only when asked for
    ui.langMenu = langMenu;
    inner.append(langMenu);

    // saved articles
    inner.append(buildBookmarksMenu());

    // theme quick toggle
    const themeBtn = h('button', 'wf-btn');
    themeBtn.type = 'button';
    themeBtn.title = t('toggleTheme');
    themeBtn.setAttribute('aria-label', t('toggleTheme'));
    themeBtn.addEventListener('click', () => {
      update({ theme: TH.isDark(html.dataset.wfTheme) ? 'light' : 'dark' });
    });
    ui.themeBtn = themeBtn;
    themeBtn.append(icon(TH.isDark(html.dataset.wfTheme) ? 'sun' : 'moon'));
    inner.append(themeBtn);

    // settings
    inner.append(menuWithPopover('sliders', t('settings'), buildSettings()));

    const prog = h('div', 'wf-progress', h('i'));
    ui.progress = prog.firstChild;
    header.append(prog);

    document.addEventListener('click', closePops);
    return header;
  }

  /* ---------------------------------------------------------------- search */

  /** Language code of the wiki we are on ("en", "he", "simple"…). Falls back to <html lang> off Wikipedia (tests). */
  function curLang() {
    const m = location.hostname.match(/^([a-z0-9-]+)\.wikipedia\.org$/);
    return m ? m[1] : String(html.lang || 'en').toLowerCase().split('-')[0];
  }

  /** Title search on the current wiki (same origin, so no CORS). Rows: { title, desc, thumb, href, lang: null }. */
  async function searchHome(q, limit, signal) {
    try {
      const j = await API.get(location.origin + '/w/rest.php/v1/search/title?limit=' + limit + '&q=' + encodeURIComponent(q), { signal });
      return (j.pages || []).map((p) => {
        let thumb = (p.thumbnail && p.thumbnail.url) || '';
        if (thumb.startsWith('//')) thumb = 'https:' + thumb;
        return { title: p.title, desc: p.description || '', thumb, href: '/wiki/' + encodeURIComponent(p.key), lang: null };
      });
    } catch (e) {
      return []; // offline etc.
    }
  }

  /** Prefix search on another language's Wikipedia. The action API allows anonymous cross-origin reads with origin=*. */
  async function searchOther(lang, q, signal) {
    if (!/^[a-z0-9-]{2,30}$/.test(lang)) return [];
    try {
      const qs = new URLSearchParams({
        action: 'query', format: 'json', formatversion: '2', origin: '*', generator: 'prefixsearch', gpssearch: q, gpslimit: '4',
        prop: 'pageimages|description', piprop: 'thumbnail', pithumbsize: '80',
      });
      const j = await API.get('https://' + lang + '.wikipedia.org/w/api.php?' + qs.toString(), { signal });
      const pages = ((j.query || {}).pages || []).slice().sort((a, b) => (a.index || 0) - (b.index || 0));
      return pages.map((p) => ({
        title: p.title,
        desc: p.description || '',
        thumb: (p.thumbnail && p.thumbnail.source) || '',
        href: 'https://' + lang + '.wikipedia.org/wiki/' + encodeURIComponent(p.title.replace(/ /g, '_')),
        lang: lang.toUpperCase(),
      }));
    } catch (e) {
      return [];
    }
  }

  /** This wiki's results first, then the other languages interleaved (best of each language first). */
  function mergeResults(home, others) {
    const rows = home.slice();
    const lists = others.map((o) => o.slice(0, 3));
    for (let i = 0; i < 3; i++) for (const l of lists) if (l[i]) rows.push(l[i]);
    return rows.slice(0, 9);
  }

  /** Small globe-with-letters button inside the search box: pick extra languages to search in. */
  function buildSearchLangMenu() {
    const outer = h('div', 'wf-pop wf-sl-pop');
    const box = h('div');
    box.dir = uiDir();
    box.append(h('p', 'wf-sl-hint', t('searchLangsHint')));
    const list = h('ul', 'wf-sl-list');
    box.append(list);
    outer.append(box);

    const cur = curLang();
    const rows = [];
    const addRow = (code, name, locked) => {
      const cb = h('input');
      cb.type = 'checkbox';
      if (locked) { cb.checked = true; cb.disabled = true; }
      else cb.addEventListener('change', () => {
        const set = new Set(settings.searchLangs || []);
        cb.checked ? set.add(code) : set.delete(code);
        update({ searchLangs: Array.from(set) });
      });
      const label = h('label', 'wf-sl-row', cb, h('span', null, name), h('small', null, code));
      list.append(h('li', null, label));
      if (!locked) rows.push([code, cb]);
    };
    addRow(cur, t('thisWiki'), true);
    for (const [code, name] of WF.SEARCH_LANGS) if (code !== cur) addRow(code, name, false);

    const menu = menuWithPopover('languages', t('searchLanguages'), outer, 'wf-sl-btn');
    menu.classList.add('wf-search-lang');
    const badge = h('i', 'wf-sl-count');
    menu.querySelector('.wf-btn').append(badge);
    syncFns.push(() => {
      const chosen = new Set(settings.searchLangs || []);
      rows.forEach(([code, cb]) => (cb.checked = chosen.has(code)));
      const n = Array.from(chosen).filter((c) => c !== cur).length;
      badge.textContent = n ? '+' + n : '';
      badge.hidden = !n;
    });
    return menu;
  }

  function buildSearch() {
    const wrap = h('div', 'wf-search');
    const input = h('input');
    input.type = 'text';
    input.placeholder = t('search');
    input.setAttribute('aria-label', t('search'));
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-expanded', 'false');
    input.autocomplete = 'off';
    input.spellcheck = false;
    const list = h('ul', 'wf-suggest');
    list.id = 'wf-suggest';
    list.setAttribute('role', 'listbox');
    list.setAttribute('aria-label', t('search'));
    list.hidden = true;
    input.setAttribute('aria-controls', list.id);
    input.setAttribute('aria-autocomplete', 'list');
    wrap.append(icon('search'), input, list, buildSearchLangMenu());
    ui.search = input;

    let token = 0;
    let searching = null; // cancels the requests of the previous keystroke
    let sel = -1;
    const items = () => Array.from(list.querySelectorAll('a'));
    const close = () => {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      sel = -1;
    };
    const goSearch = (q) => {
      location.href = location.origin + '/w/index.php?title=Special%3ASearch&go=Go&search=' + encodeURIComponent(q);
    };
    const mark = () => {
      items().forEach((a, i) => {
        a.classList.toggle('sel', i === sel);
        a.setAttribute('aria-selected', String(i === sel));
      });
      if (sel >= 0) input.setAttribute('aria-activedescendant', 'wf-option-' + sel);
      else input.removeAttribute('aria-activedescendant');
    };

    const run = debounce(async (q) => {
      const my = ++token;
      if (searching) searching.abort();
      searching = new AbortController();
      const signal = searching.signal;
      const extra = (settings.searchLangs || []).filter((l) => l !== curLang());
      const settled = await Promise.all([searchHome(q, extra.length ? 5 : 7, signal), ...extra.map((l) => searchOther(l, q, signal))]);
      if (my !== token || !input.value.trim()) return;
      const rows = mergeResults(settled[0], settled.slice(1));
      list.replaceChildren();
      for (const p of rows) {
        const a = h('a');
        a.href = p.href;
        const th = h('div', 'wf-th');
        if (p.thumb && /^https:\/\//.test(p.thumb)) th.style.backgroundImage = 'url("' + p.thumb.replace(/"/g, '%22') + '")';
        const title = h('b', null, p.title);
        if (p.lang) title.append(h('em', 'wf-sl-badge', p.lang));
        a.append(th, h('div', 'wf-st', title, h('span', null, p.desc || '')));
        list.append(h('li', null, a));
      }
      const q2 = h('a');
      q2.href = location.origin + '/w/index.php?title=Special%3ASearch&go=Go&search=' + encodeURIComponent(q);
      const gi = h('div', 'wf-th');
      gi.append(icon('search'));
      gi.style.display = 'flex';
      gi.style.alignItems = 'center';
      gi.style.justifyContent = 'center';
      q2.append(gi, h('div', 'wf-st', h('b', null, t('searchGo', { q }))));
      list.append(h('li', null, q2));
      items().forEach((a, i) => {
        a.id = 'wf-option-' + i;
        a.setAttribute('role', 'option');
        a.parentElement.setAttribute('role', 'presentation');
      });
      sel = -1;
      mark();
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    }, 140);

    input.addEventListener('input', () => {
      const q = input.value.trim();
      if (!q) {
        token++;
        close();
        return;
      }
      run(q);
    });
    input.addEventListener('keydown', (e) => {
      const els = items();
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (!els.length) return;
        e.preventDefault();
        sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + els.length) % els.length;
        mark();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (sel >= 0 && els[sel]) location.href = els[sel].href;
        else if (input.value.trim()) goSearch(input.value.trim());
      } else if (e.key === 'Escape') {
        close();
        input.blur();
      }
    });
    input.addEventListener('focus', () => {
      if (items().length && input.value.trim()) {
        list.hidden = false;
        input.setAttribute('aria-expanded', 'true');
      }
    });
    list.addEventListener('mousedown', (e) => e.preventDefault()); // keep input focus so clicks register
    document.addEventListener('click', (e) => {
      if (!wrap.contains(e.target)) close();
    });
    return wrap;
  }

  /* ---------------------------------------------------------------- settings popover */

  function seg(options, key, labelKey) {
    const row = h('div', 'wf-row');
    row.append(h('span', 'wf-label', t(labelKey)));
    const box = h('div', 'wf-seg' + (options.length > 4 ? ' wf-seg-3' : ''));
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', t(labelKey));
    const btns = options.map(([val, label]) => {
      const b = h('button', null, t(label));
      b.type = 'button';
      b.addEventListener('click', () => update({ [key]: val }));
      box.append(b);
      return [val, b];
    });
    row.append(box);
    syncFns.push(() => btns.forEach(([val, b]) => b.setAttribute('aria-pressed', String(settings[key] === val))));
    return row;
  }

  const uiDir = () => WF.dirOf(uiLang);

  function buildSettings() {
    // The popover keeps the page direction (so it opens towards the screen); its content follows the interface language.
    const outer = h('div', 'wf-pop');
    const pop = h('div');
    pop.dir = uiDir();
    outer.append(pop);
    pop.append(
      seg([['auto', 'themeAuto'], ['light', 'themeLight'], ['sepia', 'themeSepia'], ['dark', 'themeDark'], ['black', 'themeBlack'], ['wiki', 'themeWiki']], 'theme', 'theme'),
      seg([['serif', 'fontSerif'], ['sans', 'fontSans']], 'font', 'font')
    );

    const sizeRow = h('div', 'wf-row');
    sizeRow.append(h('span', 'wf-label', t('textSize')));
    const range = h('input');
    range.type = 'range';
    range.min = '14';
    range.max = '28';
    range.step = '1';
    range.setAttribute('aria-label', t('textSize'));
    const out = h('span');
    range.addEventListener('input', () => {
      out.textContent = range.value + 'px';
      update({ size: Number(range.value) });
    });
    sizeRow.append(h('div', 'wf-range-row', range, out));
    syncFns.push(() => {
      range.value = settings.size;
      out.textContent = settings.size + 'px';
    });
    pop.append(sizeRow);

    pop.append(seg([['narrow', 'widthNarrow'], ['medium', 'widthMedium'], ['wide', 'widthWide']], 'width', 'width'));
    pop.append(seg([['compact', 'lineCompact'], ['normal', 'lineNormal'], ['relaxed', 'lineRelaxed']], 'line', 'line'));

    for (const key of ['previews', 'cover', 'navboxes', 'justify', 'focus', 'keys', 'highlights']) {
      const swRow = h('div', 'wf-row');
      const sw = h('label', 'wf-switch', h('span', null, t(key === 'highlights' ? 'highlightsSetting' : key)));
      const cb = h('input');
      cb.type = 'checkbox';
      cb.addEventListener('change', () => update({ [key]: cb.checked }));
      sw.append(cb);
      swRow.append(sw);
      syncFns.push(() => (cb.checked = !!settings[key]));
      pop.append(swRow);
    }

    const langRow = h('div', 'wf-row');
    langRow.append(h('span', 'wf-label', t('uiLanguage')));
    const sel = h('select');
    sel.setAttribute('aria-label', t('uiLanguage'));
    [['auto', t('langAuto')], ...WF.UI_LANGS].forEach(([v, l]) => {
      const o = h('option', null, l);
      o.value = v;
      sel.append(o);
    });
    sel.addEventListener('change', () => update({ uiLang: sel.value }));
    langRow.append(sel);
    syncFns.push(() => (sel.value = settings.uiLang));
    pop.append(langRow);

    const links = h('div', 'wf-link-row');
    const orig = h('button', null, icon('external'), t('original'));
    orig.type = 'button';
    orig.addEventListener('click', goOriginal);
    const print = h('button', null, icon('printer'), t('print'));
    print.type = 'button';
    print.addEventListener('click', () => {
      closePops();
      setTimeout(() => window.print(), 50);
    });
    const off = h('button', null, icon('power'), t('disable'));
    off.type = 'button';
    off.addEventListener('click', () => update({ enabled: false }));
    const reset = h('button', null, icon('undo'), t('resetSettings'));
    reset.type = 'button';
    reset.addEventListener('click', () => {
      const keep = ['enabled', 'uiLang', 'searchLangs', 'history', 'voice', 'rate'];
      update(Object.fromEntries(Object.entries(WF.DEFAULTS).filter(([k]) => !keep.includes(k))));
    });
    links.append(print, orig, reset, off);
    pop.append(links);

    syncControls();
    return outer;
  }

  /* ---------------------------------------------------------------- bookmarks */

  function bestThumb() {
    if (facts && facts.thumb) return facts.thumb;
    const im = document.querySelector('.wf-aside .infobox img');
    return im ? im.src : '';
  }

  const addBookmark = () =>
    BM.add({ host: pageBm.host, key: pageBm.key, title: pageBm.title, desc: ui.desc ? ui.desc.textContent : '', thumb: bestThumb(), added: Date.now() });

  async function toggleBookmark() {
    if (!pageBm) return;
    const id = BM.idFor(pageBm.host, pageBm.key);
    if (await BM.has(id)) await BM.remove(id);
    else await addBookmark();
  }

  let chipTurn = 0;
  async function refreshBookmarkChip() {
    if (!pageBm || !ui.bmChip) return;
    const mine = ++chipTurn;
    const saved = await BM.has(BM.idFor(pageBm.host, pageBm.key));
    if (mine !== chipTurn) return;
    ui.bmChip.classList.toggle('saved', saved);
    ui.bmChip.setAttribute('aria-pressed', String(saved));
    ui.bmChip.replaceChildren(icon('bookmark'), h('span', null, t(saved ? 'saved' : 'save')));
  }

  function buildBookmarksMenu() {
    const outer = h('div', 'wf-pop wf-bm-pop');
    const box = h('div');
    box.dir = uiDir();
    outer.append(box);

    const head = h('div', 'wf-bm-head');
    const heading = h('b');
    head.append(heading);
    const input = h('input');
    input.type = 'text';
    input.placeholder = t('bmFilter');
    input.setAttribute('aria-label', t('bmFilter'));
    const list = h('ul', 'wf-bmlist');
    const empty = h('p', 'wf-bm-empty');
    const foot = h('div', 'wf-bm-foot');
    const exportBtn = h('button', null, icon('download'), t('bmExport'));
    exportBtn.type = 'button';
    const importBtn = h('button', null, icon('upload'), t('bmImport'));
    importBtn.type = 'button';
    foot.append(exportBtn, importBtn);
    const msg = h('p', 'wf-bm-msg');
    msg.setAttribute('role', 'status');
    const later = h('button', 'wf-bm-later', icon('clock'), t('readLater'));
    later.type = 'button';
    later.addEventListener('click', async () => {
      const id = BM.idFor(pageBm.host, pageBm.key);
      const e = (await BM.list()).find((x) => BM.idOf(x) === id); // what is stored now, not what was drawn: an old list would remove the bookmark
      if (!e) await addBookmark();
      await BM.setList(id, 'later', !(e && BM.onList(e, 'later')));
    });
    const lib = h('button', null, icon('library'), t('openLibrary'));
    lib.type = 'button';
    lib.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'wf-library' }));
    const top = h('div', 'wf-bm-foot wf-bm-top', later, lib);
    box.append(head, top, input, list, empty, foot, msg);

    let all = [];
    let turn = 0;
    const render = async () => {
      const mine = ++turn;
      const now = await BM.list();
      if (mine !== turn) return; // a newer change is being drawn already
      all = now;
      heading.textContent = t('bookmarks') + (all.length ? ' (' + all.length + ')' : '');
      const q = input.value.trim();
      const shown = all.filter((e) => BM.matches(e, q));
      BM.renderList(list, shown, { t, onRemove: (e) => BM.remove(BM.idOf(e)) });
      input.hidden = !all.length;
      exportBtn.disabled = !all.length;
      empty.hidden = !!shown.length;
      empty.textContent = all.length ? t('noResults') : t('bmEmpty');
      const here = pageBm && all.find((x) => BM.idOf(x) === BM.idFor(pageBm.host, pageBm.key));
      later.setAttribute('aria-pressed', String(!!here && BM.onList(here, 'later')));
    };
    input.addEventListener('input', render);
    exportBtn.addEventListener('click', () => {
      BM.download('wikilume-bookmarks-' + new Date().toLocaleDateString('sv-SE') + '.json', BM.exportJSON(all));
    });
    importBtn.addEventListener('click', () => {
      msg.textContent = '';
      BM.pickFile()
        .then(async (text) => {
          const r = await BM.importJSON(text);
          // a full backup: this menu takes its bookmarks only, so point to the library for the rest
          let more = false;
          try { const d = JSON.parse(text); more = ['notes', 'history'].some((k) => Array.isArray(d[k]) && d[k].length) || !!(d.stats && Object.keys(d.stats).length); } catch (e) { /* importJSON checked it */ }
          msg.textContent = t('bmImported', r) + (more ? ' ' + t('bmImportedMore') : '');
        })
        .catch((err) => { if (err && err.message !== 'cancelled') msg.textContent = t('bmImportError'); });
    });
    BM.onChange(render);
    render();
    return menuWithPopover('bookmark', t('bookmarks'), outer);
  }

  /* ---------------------------------------------------------------- hero */

  function buildHero(h1, redirected, mins, title, hasInfobox) {
    const hero = h('section', 'wf-hero');
    hero.id = 'wf-top';
    const grid = h('div', 'wf-hero-grid');
    const text = h('div', 'wf-hero-text');
    grid.append(text);
    ui.panels = h('div', 'wf-panels'); // summary / timeline cards open here, under the title block
    hero.append(grid, ui.panels);

    if (redirected) {
      const r = h('div', 'wf-redirected');
      Array.from(redirected.childNodes).forEach((n) => r.append(n.cloneNode(true)));
      text.append(r);
    }

    const titleEl = h('h1', 'wf-title');
    Array.from(h1.childNodes).forEach((n) => titleEl.append(n.cloneNode(true)));
    titleEl.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id')); // the original heading keeps its ids
    text.append(titleEl);

    ui.desc = h('p', 'wf-desc');
    text.append(ui.desc);

    const meta = h('div', 'wf-meta');
    meta.append(h('span', null, icon('clock'), t('readingTime', { n: mins })));
    ui.edited = h('span');
    ui.edited.hidden = true;
    meta.append(ui.edited);
    text.append(meta);

    part('status row', () => {
      const row = h('div', 'wf-status');
      ui.status = row;
      ui.marks = document.querySelector(WIKI.SEL.indicators) && document.querySelector('.mw-indicators');
      for (const [sel, key] of [[WIKI.SEL.talk, 'talk'], [WIKI.SEL.watch, document.querySelector('#ca-unwatch') ? 'unwatch' : 'watch']]) {
        const a = document.querySelector(sel);
        if (!a) continue;
        const link = h('a', null, t(key));
        link.href = a.href;
        row.append(link);
      }
      if (row.childNodes.length || ui.marks) text.append(row);
    });

    const actions = h('div', 'wf-actions');
    ui.actions = actions;
    const bm = h('button', 'wf-chip wf-bm-chip', icon('bookmark'), h('span', null, t('save')));
    bm.type = 'button';
    bm.setAttribute('aria-pressed', 'false');
    bm.addEventListener('click', toggleBookmark);
    actions.append(bm);
    ui.bmChip = bm;
    const sum = h('button', 'wf-chip wf-sum-chip', icon('sparkles'), h('span', null, t('keyPoints')));
    sum.type = 'button';
    sum.setAttribute('aria-expanded', 'false');
    sum.addEventListener('click', toggleSummary);
    actions.append(sum);
    ui.sumChip = sum;
    const tl = h('button', 'wf-chip wf-tl-chip', icon('timeline'), h('span', null, t('timeline')));
    tl.type = 'button';
    tl.hidden = true; // shown once enough dated events were found
    tl.setAttribute('aria-expanded', 'false');
    tl.addEventListener('click', toggleTimeline);
    actions.append(tl);
    ui.tlChip = tl;
    if ('speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined') {
      const listen = h('button', 'wf-chip', icon('volume'), h('span', null, t('listen')));
      listen.type = 'button';
      listen.addEventListener('click', () => toggleListen(listen));
      actions.append(listen);
      ui.listen = listen;
    }
    const edit = h('a', 'wf-chip', icon('edit'), t('edit'));
    edit.href = location.origin + '/w/index.php?title=' + encodeURIComponent(title.replace(/ /g, '_')) + '&action=edit';
    actions.append(edit);
    text.append(actions);
    // a second, quieter row: Cite, then Highlights once the article has one. Kept out of the row above, which may wrap: a button
    // appearing there late would push the article down while it is being read.
    const cite = h('button', 'wf-src wf-cite-chip', icon('quote'), h('span', null, t('citeThis')));
    cite.type = 'button';
    cite.setAttribute('aria-expanded', 'false');
    cite.addEventListener('click', toggleCite);
    ui.citeChip = cite;
    const hl = h('button', 'wf-src wf-hl-chip', icon('edit'), h('span', null, t('highlights')));
    hl.type = 'button';
    hl.hidden = true; // shown once the article has a highlight
    hl.setAttribute('aria-expanded', 'false');
    ui.hlChip = hl;
    text.append(h('div', 'wf-tools', cite, hl));

    ui.heroGrid = grid;
    showFacts(facts, hasInfobox);
    return hero;
  }

  /* ---------------------------------------------------------------- panels: summary + timeline */

  const SUM = WF.summary;
  const TL = WF.timeline;
  let blocksCache = null;
  let tlEvents = [];
  const panels = { sum: null, tl: null, cite: null };

  function getBlocks() {
    if (!blocksCache) {
      const root = document.querySelector('#wf-root .wf-article .mw-parser-output');
      blocksCache = root ? TL.collectBlocks(root) : [];
    }
    return blocksCache;
  }

  function makePanel(cls, iconName, title, chip) {
    const el = h('section', 'wf-panel ' + cls);
    el.hidden = true;
    const sub = h('span', 'wf-panel-sub');
    const x = h('button', 'wf-panel-x', icon('x'));
    x.type = 'button';
    x.title = t('close');
    x.setAttribute('aria-label', t('close'));
    const body = h('div', 'wf-panel-body');
    el.append(h('div', 'wf-panel-head', icon(iconName), h('b', null, title), sub, x), body);
    const p = { el, body, sub, chip };
    x.addEventListener('click', () => setPanel(p, false));
    ui.panels.append(el);
    return p;
  }

  function setPanel(p, open) {
    p.el.hidden = !open;
    p.chip.setAttribute('aria-expanded', String(open));
    p.chip.classList.toggle('on', open);
  }

  /* ---- key points: the article's own sentences, in every language and browser; on request a summary by the browser's on-device AI ---- */

  const KP = WF.keypoints;

  function toggleSummary() {
    if (!panels.sum) {
      panels.sum = makePanel('wf-sum', 'sparkles', t('keyPoints'), ui.sumChip);
      buildKeyPoints(panels.sum);
    }
    setPanel(panels.sum, panels.sum.el.hidden);
  }

  /** "where it says so": jump to the sentence a point comes from. */
  function sourceButton(src, label) {
    if (!src || !src.el) return null;
    const b = h('button', 'wf-src', icon('quote'), h('span', null, label || src.section || t('intro')));
    b.type = 'button';
    b.title = t('whereItSays');
    b.setAttribute('aria-label', t('whereItSays') + ': ' + (src.section || t('intro')));
    b.addEventListener('click', () => jumpTo(src.el));
    return b;
  }

  function buildKeyPoints(p) {
    const blocks = getBlocks();
    const sections = [];
    for (const b of blocks) if (b.section && !TL.SKIP_SECTIONS.test(b.section) && !sections.includes(b.section)) sections.push(b.section);

    const list = h('ul', 'wf-kp');
    const ai = h('div', 'wf-ai');
    const note = h('p', 'wf-panel-note');
    const render = (section) => {
      const points = KP.pick(blocks, { title: pageBm ? pageBm.title : '', section, max: section == null ? 6 : 4 });
      list.replaceChildren(...points.map((x) => h('li', null, h('span', null, x.text), sourceButton(x))));
      note.textContent = t(points.length ? 'keyPointsNote' : 'keyPointsNone');
      offerAi(ai, section);
    };
    if (sections.length > 1) {
      const sel = h('select', 'wf-kp-scope', h('option', null, t('wholeArticle')), ...sections.map((x) => h('option', null, x)));
      sel.setAttribute('aria-label', t('keyPoints'));
      sel.addEventListener('change', () => render(sel.selectedIndex ? sections[sel.selectedIndex - 1] : undefined));
      p.sub.append(sel);
    }
    p.body.append(list, note, ai);
    render();
  }

  let aiRun = null; // cancels the AI summary of the previous scope

  /** A button only where the browser really has the feature: not a word about it anywhere else. */
  async function offerAi(box, section) {
    if (aiRun) aiRun.abort();
    const run = (aiRun = new AbortController());
    box.replaceChildren();
    const chk = await SUM.check(pageLang);
    if (run.signal.aborted || !['available', 'downloadable', 'downloading'].includes(chk.state)) return;
    const ready = chk.state === 'available';
    const go = h('button', 'wf-chip', icon(ready ? 'sparkles' : 'download'), t(ready ? 'summaryGo' : 'summaryDownloadGo'));
    go.type = 'button';
    // The model is several GB: never download it without an explicit click (which also provides the user activation the browser requires).
    go.addEventListener('click', () => summarize(box, chk, section, run.signal));
    box.append(...(ready ? [go] : [h('p', 'wf-panel-msg', t('summaryDownloadAsk')), go]));
  }

  async function summarize(box, chk, section, signal) {
    const blocks = getBlocks().filter((b) => section == null || b.section === section);
    const status = h('p', 'wf-panel-status', t('summaryLoading'));
    status.setAttribute('role', 'status');
    const out = h('ul', 'wf-kp wf-sum-out');
    out.lang = chk.opts.outputLanguage;
    out.dir = 'ltr'; // every language the model writes reads left to right
    box.replaceChildren(status, out);
    const show = (text, sources) =>
      out.replaceChildren(...SUM.mdToItems(text).map((x) => h('li', null, h('span', null, x.text), sources && sourceButton(KP.source(x.text, blocks), t('whereItSays')))));
    try {
      const text = await SUM.run(SUM.articleText(blocks, 24000), {
        opts: chk.opts,
        context: pageBm ? pageBm.title : '',
        signal,
        onProgress: (f) => { status.hidden = false; status.textContent = t('summaryDownloading', { p: Math.round((f || 0) * 100) }); },
        onChunk: (acc) => { status.hidden = true; show(acc); },
      });
      if (!text.trim()) throw new Error('empty');
      status.hidden = true;
      show(text, chk.opts.outputLanguage === SUM.baseLang(pageLang));
      box.append(h('p', 'wf-panel-note', t('summaryNote')));
    } catch (e) {
      if (signal.aborted) return;
      console.warn('[WikiLume] summary failed', e);
      out.remove();
      status.hidden = false;
      status.textContent = t('summaryFailed');
    }
  }

  /* ---- timeline (dated sentences picked from the text) ---- */

  let wdEvents = []; // dated facts about the subject from Wikidata (born, died, founded…), see src/wikidata.js

  function updateTlChip() {
    if (ui.tlChip && tlEvents.length >= 4) ui.tlChip.hidden = false;
  }

  /** Asked for when the timeline is first opened. Best effort: any failure leaves the timeline as the text heuristic made it. */
  async function loadWikidata() {
    const WD = WF.wikidata;
    const url = WD && facts && WD.entityUrl(facts.qid);
    if (!url) return;
    try {
      wdEvents = WD.parseEntity(await API.get(url), facts.qid);
    } catch (e) {
      /* offline, blocked or busy */
    }
  }

  function scheduleTimeline() {
    const go = () => {
      try {
        tlEvents = TL.extractEvents(getBlocks());
        updateTlChip();
      } catch (e) {
        console.warn('[WikiLume] timeline failed', e);
      }
    };
    if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(go);
    else setTimeout(go, 300);
  }

  /* ---- cite this article: five styles, pointing to the revision on screen ---- */

  const CITE_STYLES = [['apa', 'APA'], ['mla', 'MLA'], ['chicago', 'Chicago'], ['harvard', 'Harvard'], ['bibtex', 'BibTeX']];
  let citeStyle = 'apa';

  /** The revision id: from the page, else from the data the page asked for, else one small request when the panel is opened. */
  async function revisionId() {
    if (facts.revid) return facts.revid;
    try {
      const q = new URLSearchParams({ action: 'query', format: 'json', formatversion: '2', titles: pageBm.key, prop: 'revisions', rvprop: 'ids|timestamp' });
      const page = (((await API.get(location.origin + '/w/api.php?' + q.toString())).query || {}).pages || [])[0];
      const rev = page && page.revisions && page.revisions[0];
      if (rev) {
        facts.revid = String(rev.revid || '');
        if (!facts.modified) facts.modified = rev.timestamp || '';
      }
    } catch (e) {
      /* offline: the citation points to the article instead of the revision */
    }
    return facts.revid;
  }

  function renderCite(p) {
    const info = { title: pageBm.title, key: pageBm.key, host: location.hostname, revid: facts.revid, edited: facts.modified, accessed: new Date() };
    const seg = h('div', 'wf-seg wf-cite-seg');
    seg.setAttribute('role', 'group');
    seg.setAttribute('aria-label', t('citeStyle'));
    for (const [id, label] of CITE_STYLES) {
      const b = h('button', null, label);
      b.type = 'button';
      b.setAttribute('aria-pressed', String(citeStyle === id));
      b.addEventListener('click', () => {
        citeStyle = id;
        renderCite(p);
        p.body.querySelector('[aria-pressed="true"]').focus();
      });
      seg.append(b);
    }
    const text = WF.cite.cite(info, citeStyle);
    const out = h('pre', 'wf-cite-text', text);
    out.dir = 'ltr';
    out.tabIndex = 0;
    out.setAttribute('aria-label', t('cite'));
    const copy = h('button', 'wf-chip wf-chip-main', icon('copy'), h('span', null, t('copyCitation')));
    copy.type = 'button';
    copy.addEventListener('click', () => {
      navigator.clipboard.writeText(text).then(
        () => { copy.replaceChildren(icon('check'), h('span', null, t('copied'))); toast(t('copied')); },
        () => { const r = document.createRange(); r.selectNodeContents(out); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); } // no clipboard access: select it for Ctrl+C
      );
    });
    p.sub.textContent = facts.revid ? t('citeRevision', { id: facts.revid }) : '';
    p.body.replaceChildren(seg, out, copy, h('p', 'wf-panel-note', t(facts.revid ? 'citeNote' : 'citeNoRevision')));
  }

  async function toggleCite() {
    if (!panels.cite) panels.cite = makePanel('wf-cite', 'quote', t('cite'), ui.citeChip);
    const open = panels.cite.el.hidden;
    setPanel(panels.cite, open);
    if (!open) return;
    renderCite(panels.cite);
    if (!facts.revid) {
      await revisionId();
      if (!panels.cite.el.hidden) renderCite(panels.cite);
    }
  }

  /* ---- highlights and notes (src/highlights.js) ---- */

  function wireHighlights() {
    const article = ui.root.querySelector('.wf-article .mw-parser-output');
    if (!article || !WF.highlights || !pageBm) return;
    ui.hl = WF.highlights.init({
      root: ui.root, article, h, icon, t, dir: uiDir(), page: pageBm, makePanel, setPanel, jumpTo, toast, trapFocus, chip: ui.hlChip,
      enabled: () => settings.highlights !== false,
    });
  }

  /* ---- reading stats (src/stats.js): time spent actually reading, counted only while the page is in front and in use ---- */

  function wireStats() {
    if (!WF.stats || !pageBm) return;
    const TICK = 5000;
    const IDLE = 90000; // no scroll, key or pointer for this long: the reader stepped away
    let lastUse = Date.now();
    let pendingMs = 0;
    let pageMs = 0; // on this page today, so an article counts as read after half a minute
    let counted = false;
    const used = () => (lastUse = Date.now());
    for (const ev of ['scroll', 'keydown', 'pointermove', 'pointerdown', 'wheel', 'touchstart']) window.addEventListener(ev, used, { passive: true });
    // a window counts only while it has the focus (two windows side by side do not count twice), or while it reads aloud
    const speaking = () => !!(window.speechSynthesis && speechSynthesis.speaking);
    const reading = () => settings.stats !== false && document.visibilityState === 'visible'
      && ((document.hasFocus() && Date.now() - lastUse < IDLE) || speaking());
    const flush = () => {
      if (!pendingMs || settings.stats === false) return;
      const article = pageMs >= 30000 && !counted ? pageBm.host + '|' + pageBm.key : '';
      if (article) counted = true;
      const ms = pendingMs;
      pendingMs = 0;
      // the background writes the ticks of all tabs one after another; straight to storage only where it cannot be reached
      try {
        chrome.runtime.sendMessage({ type: 'wf-stat', ms, article }, (ok) => {
          if (chrome.runtime.lastError || ok !== true) WF.stats.add(ms, article).catch(() => {});
        });
      } catch (e) { /* the extension was updated or removed: this page is stale and its minutes are dropped */ }
    };
    setInterval(() => {
      if (!reading()) return;
      pendingMs += TICK;
      pageMs += TICK;
      if (pendingMs >= 30000 || (pageMs >= 30000 && !counted)) flush();
    }, TICK);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
    window.addEventListener('pagehide', flush);
  }

  let toastTimer = 0;
  /* After an update or removal the browser cuts this old copy of the script off from the extension: saving, highlighting and opening
     the library would fail without a word. Say so instead, once per click on one of our controls. */
  const alive = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch (e) { return false; } };
  window.addEventListener('click', (e) => {
    if (!alive() && e.target instanceof Element && e.target.closest('#wf-root :is(button, a.wf-chip, select, input)')) toast(t('updatedReload'));
  }, true);

  function toast(message) {
    if (!ui.toast) {
      ui.toast = h('div', 'wf-toast');
      ui.toast.setAttribute('role', 'status');
      ui.toast.dir = uiDir();
      ui.root.append(ui.toast);
    }
    ui.toast.textContent = message;
    ui.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 5000);
  }

  function jumpTo(el) {
    while (el && !el.getClientRects().length) el = el.parentElement; // inside a closed box: go to the box
    if (!el || !el.isConnected) return;
    travel(() => {
      const r = el.getBoundingClientRect();
      return Math.max(0, window.scrollY + r.top - Math.max(HEAD_OFFSET, (innerHeight - r.height) / 2));
    });
    el.classList.add('wf-flash');
    setTimeout(() => el.classList.remove('wf-flash'), 2200);
  }

  const dateLabel = (ev) =>
    ev.kind === 'decade' ? t('decade', { y: ev.year }) : ev.kind === 'range' ? ev.year + '–' + ev.end : ev.kind === 'bce' ? t('bce', { y: -ev.year }) : String(ev.year);

  function renderTimeline(p) {
    const events = WF.wikidata ? WF.wikidata.mergeEvents(tlEvents, wdEvents) : tlEvents;
    p.sub.textContent = t('timelineCount', { n: events.length });
    const ol = h('ol', 'wf-tl');
    for (const ev of events) {
      const wd = ev.source === 'wikidata';
      const btn = h('button', null, h('span', 'wf-tl-year', dateLabel(ev)), h('span', 'wf-tl-text', wd ? t(ev.label) : ev.text), wd ? h('small', 'wf-tl-sec', t('wdSource')) : ev.section ? h('small', 'wf-tl-sec', ev.section) : null);
      btn.type = 'button';
      btn.addEventListener('click', () => jumpTo(ev.el));
      ol.append(h('li', 'wf-tl-item', btn));
    }
    p.body.replaceChildren(ol, h('p', 'wf-panel-note', t('timelineNote')));
  }

  function toggleTimeline() {
    if (!panels.tl) {
      panels.tl = makePanel('wf-tlp', 'timeline', t('timeline'), ui.tlChip);
      renderTimeline(panels.tl);
      loadWikidata().then(() => wdEvents.length && renderTimeline(panels.tl));
    }
    setPanel(panels.tl, panels.tl.el.hidden);
  }

  /* ---------------------------------------------------------------- cover photo + image lightbox */

  const STD_SIZES = [1920, 1280, 960, 500]; // widths Wikimedia's thumbnailer serves

  /** A larger version of a Wikimedia thumbnail URL, never wider than the original file. */
  function scaleThumb(src, fileWidth) {
    const m = String(src).match(/^(.*\/thumb\/.+\/)(\d+)px-([^/]+)$/);
    const fw = Number(fileWidth);
    if (m && fw) {
      const size = STD_SIZES.find((s) => s <= fw);
      if (size && size > Number(m[2])) return m[1] + size + 'px-' + m[3];
    }
    return src;
  }

  function addCover(image) {
    if (!ui.panels || ui.panels.parentNode.querySelector('.wf-cover')) return;
    const fig = h('figure', 'wf-cover');
    const img = h('img');
    img.src = image.src;
    img.alt = '';
    img.addEventListener('click', () =>
      openLightbox([{ src: image.src, big: scaleThumb(image.src, image.width), caption: '', href: '', alt: '' }], 0)
    );
    fig.append(img);
    ui.panels.before(fig);
  }

  const lb = { el: null, items: [], i: 0, prevFocus: null };

  function lightboxItems() {
    const out = [];
    const sel = '#wf-root :is(.wf-article, .wf-aside) :is(a.image, a.mw-file-description)';
    document.querySelectorAll(sel).forEach((a) => {
      const img = a.querySelector('img');
      if (!img || a.closest('.navbox, .sidebar, .ambox, .mbox-small, .metadata, .noviewer')) return;
      const w = Number(img.getAttribute('width')) || img.naturalWidth || 0;
      if (w && w < 100) return; // icons, flags, bullets
      const box = a.closest('.thumb, figure, .gallerybox, .infobox-image, td');
      const cap = box && box.querySelector('.thumbcaption, figcaption, .gallerytext, .infobox-caption');
      out.push({
        a,
        src: img.currentSrc || img.src,
        big: scaleThumb(img.currentSrc || img.src, img.getAttribute('data-file-width')),
        caption: ((cap && cap.textContent) || img.alt || '').replace(/\s+/g, ' ').trim(),
        href: a.href,
        alt: img.alt || '',
      });
    });
    return out;
  }

  function ensureLightbox() {
    if (lb.el) return;
    const rtl = ui.root.dir === 'rtl';
    const el = h('div', 'wf-lb');
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    lb.img = h('img');
    lb.cap = h('figcaption');
    lb.cap.dir = 'auto';
    lb.counter = h('span');
    lb.link = h('a', null, icon('external'), t('fileDetails'));
    lb.link.target = '_blank';
    lb.link.rel = 'noopener';
    const fig = h('figure', 'wf-lb-fig', lb.img, lb.cap, h('div', 'wf-lb-meta', lb.counter, lb.link));
    const mk = (cls, ic, label, fn) => {
      const b = h('button', 'wf-lb-btn ' + cls, icon(ic));
      b.type = 'button';
      b.title = label;
      b.setAttribute('aria-label', label);
      b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
      return b;
    };
    lb.close = mk('wf-lb-x', 'x', t('close'), closeLightbox);
    // left/right buttons follow the reading direction of the page
    lb.left = mk('wf-lb-left', 'chevL', rtl ? t('lbNext') : t('lbPrev'), () => stepLb(rtl ? 1 : -1));
    lb.right = mk('wf-lb-right', 'chevR', rtl ? t('lbPrev') : t('lbNext'), () => stepLb(rtl ? -1 : 1));
    el.append(fig, lb.close, lb.left, lb.right);
    el.addEventListener('click', (e) => { if (e.target === el) closeLightbox(); });
    el.addEventListener('wheel', (e) => e.preventDefault(), { passive: false });
    el.setAttribute('aria-label', t('picture'));
    trapFocus(el);
    ui.root.append(el);
    lb.el = el;
  }

  function showLb() {
    const it = lb.items[lb.i];
    lb.img.onerror = () => { if (lb.img.getAttribute('src') !== it.src) lb.img.src = it.src; };
    lb.img.alt = it.alt || '';
    lb.img.src = it.big;
    lb.cap.textContent = it.caption;
    lb.cap.hidden = !it.caption;
    lb.link.hidden = !it.href;
    if (it.href) lb.link.href = it.href;
    const n = lb.items.length;
    lb.counter.textContent = n > 1 ? lb.i + 1 + ' / ' + n : '';
    lb.left.hidden = lb.right.hidden = n < 2;
  }

  function openLightbox(items, i) {
    ensureLightbox();
    lb.items = items;
    lb.i = i;
    lb.prevFocus = document.activeElement;
    hideCard();
    showLb();
    lb.el.hidden = false;
    lb.close.focus();
  }

  function stepLb(d) {
    const n = lb.items.length;
    if (n < 2) return;
    lb.i = (lb.i + d + n) % n;
    showLb();
  }

  function closeLightbox() {
    if (!lb.el || lb.el.hidden) return;
    lb.el.hidden = true;
    lb.img.removeAttribute('src');
    if (lb.prevFocus && lb.prevFocus.focus) lb.prevFocus.focus();
  }

  function wireLightbox() {
    ui.root.addEventListener(
      'click',
      (e) => {
        if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        const a = e.target.closest && e.target.closest('.wf-article a, .wf-aside a');
        if (!a || !a.querySelector('img')) return;
        const items = lightboxItems();
        const idx = items.findIndex((x) => x.a === a);
        if (idx < 0) return; // small or excluded image: let the link behave normally
        e.preventDefault();
        e.stopPropagation(); // also keeps Wikipedia's own media viewer from opening on top of ours
        openLightbox(items, idx);
      },
      true
    );
  }

  /* ---------------------------------------------------------------- formulas: a click offers the LaTeX source */

  function wireFormulas() {
    let tip = null;
    const drop = () => {
      if (tip) tip.remove();
      tip = null;
    };
    ui.root.addEventListener('click', (e) => {
      const math = e.target.closest && e.target.closest('.wf-article math');
      drop();
      if (!math || math.closest('a') || String(getSelection())) return;
      const tex = WF.wide.latexOf(math);
      if (!tex) return;
      const b = h('button', 'wf-chip wf-tex', icon('copy'), h('span', null, t('copyLatex')));
      b.type = 'button';
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        navigator.clipboard.writeText(tex).then(
          () => b.replaceChildren(icon('check'), h('span', null, t('copied'))),
          () => b.replaceChildren(h('code', null, tex)) // no clipboard access: show the source to select
        );
      });
      const r = math.getBoundingClientRect();
      b.style.top = Math.max(64, r.top + scrollY - 44) + 'px';
      b.style.left = Math.max(12, Math.min(e.clientX - 40, innerWidth - 200)) + 'px';
      ui.root.append(b);
      tip = b;
    });
    document.addEventListener('keydown', (e) => e.key === 'Escape' && drop());
  }

  /* ---------------------------------------------------------------- table of contents */

  function buildToc(headings) {
    const nav = h('nav', 'wf-toc');
    nav.setAttribute('aria-label', t('contents'));
    nav.append(h('div', 'wf-toc-title', t('contents')));
    const ul = h('ul');
    nav.append(ul);

    const items = []; // {el, li, parent}
    const introLi = h('li');
    const introA = h('a', null, t('intro'));
    introA.href = '#wf-top';
    introLi.append(introA);
    ul.append(introLi);
    items.push({ el: null, li: introLi, parent: null });

    let lastTop = null;
    for (const hd of headings) {
      const li = h('li');
      const a = h('a', null, hd.text);
      a.href = '#' + encodeURIComponent(hd.id).replace(/%3A/g, ':');
      li.append(a);
      if (hd.level === 2 || !lastTop) {
        ul.append(li);
        if (hd.level === 2) lastTop = { li, sub: null };
        items.push({ el: hd.el, li, parent: null });
      } else {
        if (!lastTop.sub) {
          lastTop.sub = h('ul');
          lastTop.li.append(lastTop.sub);
        }
        lastTop.sub.append(li);
        items.push({ el: hd.el, li, parent: lastTop.li });
      }
    }

    nav.addEventListener('click', (e) => {
      const a = e.target.closest('a');
      if (!a) return;
      if (a === introA) {
        e.preventDefault();
        travel(() => 0);
      } else {
        const item = items.find((x) => x.li.firstElementChild === a);
        if (item && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
          e.preventDefault();
          if (location.hash !== a.hash) history.pushState(null, '', a.hash);
          travel(() => window.scrollY + item.el.getBoundingClientRect().top - HEAD_OFFSET);
          item.el.tabIndex = -1; // the next Tab goes on from the section, as after a real #fragment jump
          item.el.focus({ preventScroll: true });
        }
      }
      closeDrawer();
    });

    return { el: nav, items };
  }

  let scrim = null;
  function toggleDrawer() {
    const nav = document.querySelector('#wf-root .wf-toc');
    if (!nav) return;
    if (nav.classList.contains('open')) return closeDrawer();
    nav.classList.add('open');
    ui.menuBtn.setAttribute('aria-expanded', 'true');
    scrim = h('div', 'wf-scrim');
    scrim.addEventListener('click', closeDrawer);
    ui.root.append(scrim);
    nav.querySelector('a').focus({ preventScroll: true });
  }
  function closeDrawer() {
    if (!scrim) return;
    const nav = document.querySelector('#wf-root .wf-toc');
    const inside = nav.contains(document.activeElement);
    nav.classList.remove('open');
    scrim.remove();
    scrim = null;
    ui.menuBtn.setAttribute('aria-expanded', 'false');
    if (inside) ui.menuBtn.focus({ preventScroll: true });
  }

  /** Keep the Tab key inside an open dialog. */
  function trapFocus(el, when) {
    el.addEventListener('keydown', (e) => {
      if (e.key !== 'Tab' || (when && !when())) return;
      const all = Array.from(el.querySelectorAll('a[href], button, input, select, textarea, [tabindex="0"]')).filter((x) => !x.hidden && !x.disabled && x.getClientRects().length);
      if (!all.length) return;
      const edge = e.shiftKey ? all[0] : all[all.length - 1];
      if (document.activeElement !== edge && el.contains(document.activeElement) && document.activeElement !== el) return;
      e.preventDefault();
      all[e.shiftKey ? all.length - 1 : 0].focus();
    });
  }

  /* ---------------------------------------------------------------- scroll: progress, scroll-spy, back-to-top */

  function wireScroll(toc) {
    let ticking = false;
    let activeKey = null;

    const spy = () => {
      if (!toc) return;
      let cur = 0;
      for (let i = 1; i < toc.items.length; i++) {
        if (toc.items[i].el.getBoundingClientRect().top <= HEAD_OFFSET + 8) cur = i;
        else break;
      }
      const it = toc.items[cur];
      if (activeKey === it) return;
      activeKey = it;
      toc.items.forEach((x) => x.li.classList.remove('active', 'open'));
      it.li.classList.add('active', 'open');
      if (it.parent) it.parent.classList.add('open');
      const a = it.li.firstElementChild;
      const nav = toc.el;
      const ar = a.getBoundingClientRect();
      const nr = nav.getBoundingClientRect();
      if (ar.top < nr.top + 30) nav.scrollTop -= nr.top + 30 - ar.top;
      else if (ar.bottom > nr.bottom - 30) nav.scrollTop += ar.bottom - (nr.bottom - 30);
    };

    const frame = () => {
      ticking = false;
      const max = document.documentElement.scrollHeight - innerHeight;
      const y = window.scrollY;
      if (ui.progress) ui.progress.style.width = (max > 0 ? Math.min(100, (y / max) * 100) : 0) + '%';
      ui.top.classList.toggle('show', y > 700);
      spy();
    };
    window.addEventListener(
      'scroll',
      () => {
        hideCard();
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(frame);
        }
      },
      { passive: true }
    );
    window.addEventListener('resize', () => requestAnimationFrame(frame));
    frame();
  }

  /* ---- the reader's place in the text (src/anchor.js), measured and found again ---- */

  let places = null;

  function wirePlaces() {
    let blocks = null;
    const getPlaces = () => blocks || (blocks = WF.anchor.collect(ui.root.querySelector('.wf-article')));
    const maxScroll = () => document.documentElement.scrollHeight - innerHeight;
    const pctNow = () => (maxScroll() > 0 ? WF.history.clampPct((window.scrollY / maxScroll()) * 100) : 0);

    /** The block under the header line: the blocks run down the page, so a binary search needs only a dozen measurements. */
    const placeNow = () => {
      const all = getPlaces();
      const i = WF.anchor.firstBelow(all.length, (k) => (all[k].el.getClientRects().length ? all[k].el.getBoundingClientRect().bottom : null), HEAD_OFFSET);
      if (i < 0) return null;
      const r = all[i].el.getBoundingClientRect();
      return WF.anchor.describe(all, i, r.height ? (HEAD_OFFSET - r.top) / r.height : 0);
    };
    /** Where a saved record points today, as a scroll position. Records from before 2.0 know only the percentage. */
    const positionOf = (rec) => {
      const hit = rec.anchor && WF.anchor.locate(getPlaces(), rec.anchor);
      if (!hit || !getPlaces()[hit.i].el.getClientRects().length) return (maxScroll() * rec.pct) / 100; // gone, or inside a closed box
      const r = getPlaces()[hit.i].el.getBoundingClientRect();
      return Math.max(0, window.scrollY + r.top + r.height * hit.f - HEAD_OFFSET);
    };
    places = { placeNow, positionOf, maxScroll, pctNow };

    // A new window width, font or size moves every line: put the paragraph being read back under the header.
    let here = null;
    const remember = debounce(() => {
      places.settle(); // a busy page may get here before the observer below: do not take the place the new layout left us at for the reader's
      here = window.scrollY > 40 ? placeNow() : null;
    }, 150);
    window.addEventListener('scroll', remember, { passive: true });
    const article = ui.root.querySelector('.wf-article');
    let shape = '';
    const shapeNow = () => article.clientWidth + '|' + getComputedStyle(article).font + getComputedStyle(article).lineHeight;
    shape = shapeNow();
    places.settle = () => {
      const now = shapeNow();
      if (now === shape) return;
      shape = now;
      if (here && !printing && !(ui.wide && ui.wide.isOpen())) window.scrollTo({ top: positionOf({ anchor: here, pct: pctNow() }), behavior: 'instant' });
    };
    new ResizeObserver(places.settle).observe(article);
  }

  /* ---- reading history: remember the article and how far you got; offer to continue next time ---- */

  async function wireHistory() {
    const HI = WF.history;
    if (!HI || !pageBm || !places || settings.history === false) return;
    let prev = null;
    try {
      prev = await HI.get(pageBm.host, pageBm.key);
    } catch (e) {
      return; // storage unavailable: no history, nothing else breaks
    }
    const { placeNow, positionOf, maxScroll, pctNow } = places;
    let last = prev ? prev.pct : 0;
    let lastY = 0;
    const save = (pct, anchor) => {
      if (settings.history === false) return; // switched off while this page is open
      last = pct;
      HI.record({ host: pageBm.host, key: pageBm.key, title: pageBm.title, pct, anchor }).catch(() => {});
    };
    save(last, prev && prev.anchor); // refreshes the timestamp and keeps the old position until the reader moves

    if (prev && prev.pct >= (prev.anchor ? 3 : 10) && prev.pct <= 95 && !location.hash && ui.actions) {
      const chip = h('button', 'wf-chip wf-continue-chip', icon('book'), h('span', null, t('continueReading', { n: prev.pct })));
      chip.type = 'button';
      chip.addEventListener('click', () => {
        chip.remove();
        travel(() => positionOf(prev));
      });
      ui.root.append(chip); // floats over the page: it arrives after the first paint and must not push the text
      ui.continueChip = chip;
    }

    let timer = 0;
    const flush = () => {
      clearTimeout(timer);
      const p = pctNow();
      if (ui.continueChip && p >= (prev ? prev.pct : 0) - 2) ui.continueChip.remove();
      const pending = ui.continueChip && ui.continueChip.isConnected; // keep the old position until the reader picks
      if (pending || window.scrollY <= 40 || Math.abs(window.scrollY - lastY) < 8) return; // never scrolled: the saved position stays
      lastY = window.scrollY;
      save(p, placeNow());
    };
    window.addEventListener('scroll', () => { clearTimeout(timer); timer = setTimeout(flush, 700); }, { passive: true });
    window.addEventListener('pagehide', flush);
  }

  function wireKeys() {
    document.addEventListener('keydown', (e) => {
      if (lb.el && !lb.el.hidden) {
        // the lightbox owns the keyboard while it is open
        if (e.key === 'Escape') closeLightbox();
        else if (e.key === 'ArrowLeft') stepLb(ui.root.dir === 'rtl' ? 1 : -1);
        else if (e.key === 'ArrowRight') stepLb(ui.root.dir === 'rtl' ? -1 : 1);
        else return;
        e.preventDefault();
        return;
      }
      const tag = (e.target.tagName || '').toLowerCase();
      const typing = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
      const plain = settings.keys !== false && !typing && !e.ctrlKey && !e.metaKey && !e.altKey;
      if (e.key === '/' && plain) {
        e.preventDefault();
        ui.search.focus();
        ui.search.select();
      } else if (e.key === 'Escape') {
        if (ui.wide && ui.wide.close()) return;
        if (ui.hl) ui.hl.hide();
        if (helpEl && !helpEl.hidden) return closeHelp();
        closePops();
        closeDrawer();
        hideCard(true);
      } else if (plain && e.key === 'b') {
        toggleBookmark();
      } else if (plain && e.key === 't') {
        cycleTheme();
      } else if (plain && e.key === 'f') {
        update({ focus: !settings.focus });
      } else if (plain && e.key === 'o') {
        goOriginal();
      } else if (plain && (e.key === 'h' || e.key === 'n') && ui.hl && ui.hl.key(e.key)) {
        e.preventDefault();
      } else if (plain && e.key === 'c') {
        toggleCite();
      } else if (plain && e.key === 's') {
        toggleSummary();
      } else if (plain && e.key === '?') {
        toggleHelp();
      }
    });
  }

  function cycleTheme() {
    update({ theme: TH.THEMES[(TH.THEMES.indexOf(settings.theme) + 1) % TH.THEMES.length] });
  }

  /** Reload the page without the reader (a pill then offers the way back). */
  function goOriginal() {
    try {
      sessionStorage.setItem(BYPASS_KEY, '1');
    } catch (e) {
      /* site data is blocked */
    }
    if (bypassed()) return location.reload();
    const u = new URL(location.href); // without the note a reload would only bring the reader back; addresses with an action are left alone
    u.searchParams.set('action', 'view');
    location.replace(u.href);
  }

  let helpEl = null;
  let helpFrom = null;
  function closeHelp() {
    if (!helpEl || helpEl.hidden) return;
    helpEl.hidden = true;
    if (helpFrom && helpFrom.isConnected) helpFrom.focus({ preventScroll: true });
  }
  function toggleHelp() {
    if (helpEl && !helpEl.hidden) return closeHelp();
    if (!helpEl) {
      const rows = [
        ['/', 'keySearch'], ['b', 'keyBookmark'], ['t', 'keyTheme'], ['f', 'focus'], ['s', 'keyPoints'], ['c', 'cite'], ['h', 'keyHighlight'], ['n', 'keyNote'], ['o', 'keyOriginal'], ['?', 'keyHelp'], ['Esc', 'keyClose'],
      ];
      const list = h('dl', 'wf-help-list');
      for (const [k, label] of rows) list.append(h('dt', null, h('kbd', null, k)), h('dd', null, t(label)));
      const close = h('button', 'wf-chip', t('closeHelp'));
      close.type = 'button';
      close.addEventListener('click', closeHelp);
      helpEl = h('div', 'wf-help', h('h2', null, t('shortcuts')), list, h('p', 'wf-panel-note', t('keysOffHint')), close);
      helpEl.setAttribute('role', 'dialog');
      helpEl.setAttribute('aria-modal', 'true');
      helpEl.setAttribute('aria-label', t('shortcuts'));
      helpEl.dir = uiDir();
      trapFocus(helpEl);
      ui.root.append(helpEl);
    }
    helpFrom = document.activeElement;
    helpEl.hidden = false;
    helpEl.querySelector('button').focus({ preventScroll: true });
  }

  /* ---------------------------------------------------------------- API metadata: description, hero image, languages, last edit */

  /** Old skins and odd pages may lack the structured data: ask the API for the same facts. */
  async function loadMeta(title, hasInfobox) {
    try {
      const q = new URLSearchParams({
        action: 'query', format: 'json', formatversion: '2', redirects: '1', titles: title,
        prop: 'langlinks|pageimages|description|revisions|pageprops', ppprop: 'wikibase_item', lllimit: 'max', llprop: 'url|autonym|langname',
        piprop: 'thumbnail', pithumbsize: '960', rvprop: 'timestamp|ids',
      });
      const page = (((await API.get(location.origin + '/w/api.php?' + q.toString())).query || {}).pages || [])[0];
      if (!page) return;
      const th = page.thumbnail || {};
      facts = {
        complete: true,
        description: page.description || '',
        modified: (page.revisions && page.revisions[0] && page.revisions[0].timestamp) || '',
        // the page's own "Permanent link" names the revision on screen; the API may already know a newer one
        revid: facts.revid || (page.revisions && page.revisions[0] && String(page.revisions[0].revid || '')) || '',
        qid: (page.pageprops && page.pageprops.wikibase_item) || '',
        thumb: th.source || '',
        image: WIKI.leadImage(th.source, th.width, th.height),
        langs: facts.langs.length ? facts.langs : page.langlinks || [],
      };
      showFacts(facts, hasInfobox);
    } catch (e) {
      /* offline: the page still works without the extras */
    }
  }

  function showFacts(f, hasInfobox) {
    ui.desc.textContent = f.description;
    if (f.modified) {
      let d = '';
      try {
        d = new Intl.DateTimeFormat(uiLang, { dateStyle: 'long' }).format(new Date(f.modified)); // UI language, so a Hebrew label is not followed by an English date
      } catch (e) {
        d = new Date(f.modified).toLocaleDateString();
      }
      ui.edited.replaceChildren(icon('calendar'), t('lastEdited', { date: d }));
      ui.edited.hidden = false;
    }
    if (f.image && f.image.kind === 'cover') addCover(f.image);
    else if (f.image && !hasInfobox && !ui.heroGrid.querySelector('.wf-hero-img')) {
      const img = h('img', 'wf-hero-img'); // portrait lead picture beside the title
      img.width = f.image.width;
      img.height = f.image.height;
      img.src = f.image.src;
      img.alt = '';
      ui.heroGrid.append(img);
    }
    ui.langs = f.langs;
    if (!ui.langMenu.querySelector('.wf-pop').hidden) renderLangs();
  }

  function renderLangs() {
    const list = ui.langList;
    if (!list) return;
    const q = ui.langInput.value.trim().toLowerCase();
    list.replaceChildren();
    const shown = ui.langs.filter(
      (l) => !q || (l.autonym || '').toLowerCase().includes(q) || (l.langname || '').toLowerCase().includes(q) || l.lang.toLowerCase().startsWith(q)
    );
    if (!shown.length) {
      list.append(h('li', 'wf-lang-empty', t('noLanguages')));
      return;
    }
    for (const l of shown) {
      const a = h('a', null, h('b', null, l.autonym || l.lang), h('span', null, l.title));
      a.href = l.url;
      a.hreflang = l.lang;
      list.append(h('li', null, a));
    }
  }

  function buildFooterNote(title) {
    const note = h('div', 'wf-footer-note');
    note.dir = uiDir();
    note.append(h('div', null, t('license')));
    const src = h('a', null, t('sourceArticle'));
    src.href = location.origin + '/wiki/' + encodeURIComponent(title.replace(/ /g, '_'));
    const hist = h('a', null, t('history'));
    hist.href = location.origin + '/w/index.php?title=' + encodeURIComponent(title.replace(/ /g, '_')) + '&action=history';
    note.append(h('div', null, src, hist));
    const address = h('div', 'wf-print-only', src.href);
    address.dir = 'ltr';
    note.append(address);
    return note;
  }

  /* ---------------------------------------------------------------- hover previews (links + citations) */

  let showT = 0;
  let hideT = 0;
  let curLink = null;

  let pinned = null; // the citation link whose note was opened with a click: it stays until closed
  function hideCard(force) {
    if (pinned && force !== true) return;
    clearTimeout(showT);
    clearTimeout(hideT);
    if (pinned) {
      const back = ui.card.contains(document.activeElement) ? pinned : null;
      pinned = null;
      ui.card.classList.remove('wf-pinned');
      ui.card.removeAttribute('role');
      ui.card.removeAttribute('aria-label');
      if (back && back.isConnected) back.focus({ preventScroll: true });
    }
    if (ui.card) ui.card.hidden = true;
    restoreTitle();
    curLink = null;
  }

  /** The text of a footnote, as a copy without back-links and ids. */
  function noteBox(ref) {
    const box = h('div', 'wf-card-ref');
    Array.from(ref.childNodes).forEach((n) => box.append(n.cloneNode(true)));
    box.querySelectorAll('.mw-cite-backlink, style').forEach((n) => n.remove());
    box.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    return box;
  }

  /** Click, Enter or tap on [1]: read the note here, instead of being thrown to the end of the page. */
  function pinNote(a, ref, e) {
    hideCard(true);
    pinned = a;
    const go = h('a', null, t('goToNote'));
    go.href = a.href;
    go.addEventListener('click', () => hideCard(true));
    const close = h('button', 'wf-panel-x', icon('x'));
    close.type = 'button';
    close.title = t('close');
    close.setAttribute('aria-label', t('close'));
    close.addEventListener('click', () => hideCard(true));
    const foot = h('div', 'wf-card-foot', go, close);
    foot.dir = uiDir();
    ui.card.replaceChildren(noteBox(ref), foot);
    ui.card.classList.add('wf-pinned');
    ui.card.setAttribute('role', 'dialog');
    ui.card.setAttribute('aria-label', t('note') + ' ' + a.textContent.trim());
    placeCard(e.clientY ? e : { clientY: a.getBoundingClientRect().top + 4 }, a);
    close.focus({ preventScroll: true });
    const y = window.scrollY;
    const onScroll = () => {
      if (pinned === a && Math.abs(window.scrollY - y) <= 160) return;
      window.removeEventListener('scroll', onScroll);
      if (pinned === a) hideCard(true);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  let strippedTitle = null;
  function stripTitle(a) {
    restoreTitle();
    if (a.hasAttribute('title')) {
      strippedTitle = [a, a.getAttribute('title')];
      a.removeAttribute('title');
    }
  }
  function restoreTitle() {
    if (strippedTitle) {
      strippedTitle[0].setAttribute('title', strippedTitle[1]);
      strippedTitle = null;
    }
  }

  function linkTitle(a) {
    const path = a.origin === location.origin && WIKI.parsePath(a.pathname);
    if (!path) return null;
    if (a.classList.contains('new') || a.classList.contains('image') || a.classList.contains('mw-selflink')) return null;
    if (a.pathname === location.pathname && a.hash) return null;
    return path.title;
  }

  function refTarget(a) {
    if (!a.hash || !a.closest('sup.reference')) return null;
    let el = null;
    try {
      el = document.getElementById(decodeURIComponent(a.hash.slice(1)));
    } catch (e) {
      return null;
    }
    return el && (el.querySelector('.reference-text, .mw-reference-text') || el);
  }

  const getSummary = (title) =>
    API.get(location.origin + '/api/rest_v1/page/summary/' + encodeURIComponent(title.replace(/ /g, '_'))).catch(() => null);

  function placeCard(e, a) {
    const card = ui.card;
    const rects = Array.from(a.getClientRects());
    const r = rects.find((x) => e.clientY >= x.top - 2 && e.clientY <= x.bottom + 2) || rects[0] || a.getBoundingClientRect();
    card.style.visibility = 'hidden';
    card.hidden = false;
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    let top = r.bottom + 8;
    if (top + ch > innerHeight - 8 && r.top - ch - 8 > 8) top = r.top - ch - 8;
    let left = r.left + r.width / 2 - cw / 2;
    left = Math.max(12, Math.min(left, innerWidth - cw - 12));
    card.style.top = Math.max(8, top) + 'px';
    card.style.left = left + 'px';
    card.style.visibility = '';
  }

  function wirePreviews() {
    const root = ui.root;
    const card = ui.card;

    root.addEventListener(
      'click',
      (e) => {
        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        const a = e.target.closest && e.target.closest('sup.reference a');
        const ref = a && !a.closest('.wf-card') && refTarget(a);
        if (ref) {
          e.preventDefault();
          e.stopPropagation();
          pinNote(a, ref, e);
        } else if (pinned && !card.contains(e.target)) hideCard(true);
      },
      true
    );

    card.addEventListener('mouseenter', () => clearTimeout(hideT));
    card.addEventListener('mouseleave', () => {
      clearTimeout(hideT);
      hideT = setTimeout(hideCard, 220);
    });

    root.addEventListener(
      'mouseover',
      (e) => {
        if (!settings.previews || pinned) return;
        const a = e.target.closest && e.target.closest('a');
        if (!a || !a.closest('.wf-article, .wf-aside')) return;

        const ref = refTarget(a);
        const title = ref ? null : linkTitle(a);
        if (!ref && !title) return;

        // We draw our own card, so keep Wikipedia's own page-preview popups (bound on the link itself) from also firing.
        e.stopPropagation();
        if (a === curLink) return;

        curLink = a;
        stripTitle(a);
        clearTimeout(hideT);
        clearTimeout(showT);
        showT = setTimeout(async () => {
          if (curLink !== a) return;
          if (ref) {
            card.replaceChildren(noteBox(ref));
            placeCard(e, a);
            return;
          }
          const j = await getSummary(title);
          if (curLink !== a || pinned || !j || !j.extract) return;
          card.replaceChildren();
          if (j.thumbnail && j.thumbnail.source) {
            const img = h('img', 'wf-card-img');
            img.src = j.thumbnail.source;
            img.alt = '';
            card.append(img);
          }
          const body = h('div', 'wf-card-body');
          if (j.dir) body.dir = j.dir;
          if (j.lang) body.lang = j.lang;
          body.append(h('h4', null, j.title || title));
          if (j.description) body.append(h('div', 'wf-card-desc', j.description));
          body.append(h('p', null, j.extract));
          card.append(body);
          placeCard(e, a);
        }, 320);
      },
      true
    );

    root.addEventListener(
      'mouseout',
      (e) => {
        const a = e.target.closest && e.target.closest('a');
        if (!a || a !== curLink) return;
        if (a.contains(e.relatedTarget)) return;
        clearTimeout(showT);
        clearTimeout(hideT);
        hideT = setTimeout(hideCard, 220);
      },
      true
    );
  }

  /* ---------------------------------------------------------------- text-to-speech */

  const tts = { active: false, paused: false, token: 0, items: [], i: 0, cur: null, voice: null };

  function speechText(el) {
    const c = el.cloneNode(true);
    c.querySelectorAll('sup.reference, .mw-editsection, style, script, .noprint, math, .mw-cite-backlink').forEach((n) => n.remove());
    return c.textContent.replace(/\s+/g, ' ').trim();
  }

  function chunkText(s) {
    const parts = s.match(/[^.!?。׃]+[.!?。׃]*\s*/g) || [s];
    const out = [];
    let buf = '';
    for (const p of parts) {
      if ((buf + p).length > 200 && buf) {
        out.push(buf.trim());
        buf = '';
      }
      buf += p;
    }
    if (buf.trim()) out.push(buf.trim());
    return out;
  }

  /** Voices for the language of the article. Browsers load the list late, so give it a moment the first time. */
  async function voicesFor(lang) {
    if (!speechSynthesis.getVoices().length) {
      await new Promise((r) => {
        speechSynthesis.addEventListener('voiceschanged', r, { once: true });
        setTimeout(r, 1500);
      });
    }
    return WF.voices.forLanguage(speechSynthesis.getVoices(), lang); // on-device voices only: the text stays here
  }

  function setListenUi(on) {
    const b = ui.listen;
    if (!b) return;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', String(on));
    b.replaceChildren(icon(on ? 'stop' : 'volume'), h('span', null, on ? t('stopListening') : t('listen')));
  }

  function stopTTS() {
    tts.active = tts.paused = false;
    tts.token++;
    speechSynthesis.cancel();
    if (tts.cur) tts.cur.classList.remove('wf-speaking');
    tts.cur = null;
    if (ui.player) ui.player.hidden = true;
    setListenUi(false);
  }

  /** Read block `i`, then the next ones. A new token makes whatever was still speaking give up. */
  function speakFrom(i) {
    const token = ++tts.token;
    speechSynthesis.cancel();
    if (tts.cur) tts.cur.classList.remove('wf-speaking');
    if (i >= tts.items.length) return stopTTS();
    tts.i = Math.max(0, i);
    tts.paused = false;
    syncPlayer();
    const el = (tts.cur = tts.items[tts.i]);
    const chunks = chunkText(speechText(el));
    el.classList.add('wf-speaking');
    const r = el.getBoundingClientRect();
    if (r.top < 90 || r.bottom > innerHeight - 100) el.scrollIntoView({ block: 'center', behavior: motion() });
    let n = 0;
    const run = () => {
      if (!tts.active || token !== tts.token) return;
      if (n >= chunks.length) return speakFrom(tts.i + 1);
      const u = new SpeechSynthesisUtterance(chunks[n++]);
      u.lang = (tts.voice && tts.voice.lang) || pageLang;
      if (tts.voice) u.voice = tts.voice;
      u.rate = settings.rate || 1;
      u.onend = run;
      u.onerror = (ev) => {
        if (ev.error !== 'interrupted' && ev.error !== 'canceled') run();
      };
      speechSynthesis.speak(u);
    };
    run();
  }

  /** Pausing stops the voice and remembers the paragraph: browsers drop a paused utterance after a while. */
  function togglePause() {
    if (tts.paused) return speakFrom(tts.i);
    tts.paused = true;
    tts.token++;
    speechSynthesis.cancel();
    syncPlayer();
  }

  function syncPlayer() {
    if (!ui.player) return;
    ui.playBtn.replaceChildren(icon(tts.paused ? 'play' : 'pause'));
    ui.playBtn.title = t(tts.paused ? 'resume' : 'pause');
    ui.playBtn.setAttribute('aria-label', ui.playBtn.title);
  }

  function buildPlayer(voices) {
    const rtl = ui.root.dir === 'rtl';
    const btn = (ic, label, fn) => {
      const b = h('button', 'wf-btn', icon(ic));
      b.type = 'button';
      b.title = t(label);
      b.setAttribute('aria-label', t(label));
      b.addEventListener('click', fn);
      return b;
    };
    const choose = (label, options, value, fn) => {
      const el = h('select', null, ...options.map(([v, l]) => Object.assign(h('option', null, l), { value: v })));
      el.setAttribute('aria-label', t(label));
      el.title = t(label);
      el.value = value;
      el.addEventListener('change', () => {
        fn(el.value);
        if (!tts.paused) speakFrom(tts.i);
      });
      return el;
    };
    ui.playBtn = btn('pause', 'pause', togglePause);
    const bar = h('div', 'wf-player',
      btn(rtl ? 'chevR' : 'chevL', 'prevParagraph', () => speakFrom(tts.i - 1)),
      ui.playBtn,
      btn(rtl ? 'chevL' : 'chevR', 'nextParagraph', () => speakFrom(tts.i + 1)),
      choose('speed', [0.75, 1, 1.25, 1.5, 1.75, 2].map((x) => [String(x), x + '×']), String(settings.rate || 1), (v) => update({ rate: Number(v) })),
      voices.length > 1
        ? choose('voice', voices.map((v) => [v.name, v.name.replace(/^(Microsoft|Google)\s+/, '').slice(0, 40)]), tts.voice.name, (name) => {
            tts.voice = voices.find((v) => v.name === name);
            update({ voice: name });
          })
        : null,
      btn('x', 'stopListening', stopTTS));
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', t('listen'));
    ui.root.append(bar);
    ui.player = bar;
  }

  async function toggleListen() {
    if (tts.active) return stopTTS();
    tts.active = true;
    setListenUi(true);
    const voices = await voicesFor(pageLang);
    if (!tts.active) return; // stopped while waiting
    if (!voices.length) {
      // an English voice reading Hebrew letters helps nobody
      stopTTS();
      return toast(t('noVoice'));
    }
    tts.voice = WF.voices.choose(voices, settings.voice);
    if (!ui.player) buildPlayer(voices);
    ui.player.hidden = false;
    tts.items = Array.from(document.querySelectorAll('#wf-root .wf-article .mw-parser-output :is(p, li, h2, h3)')).filter(
      (el) => !el.closest('table, .navbox, .infobox, .thumb, figure, .reflist, .references, .hatnote, .gallery') && el.textContent.trim().length > 1
    );
    const start = tts.items.findIndex((el) => el.getBoundingClientRect().bottom > 100);
    speakFrom(start < 0 ? 0 : start);
  }
  window.addEventListener('pagehide', () => {
    if (tts.active && 'speechSynthesis' in window) speechSynthesis.cancel();
  });

  /* ------------------------------------------------------------------ go */
  main();
})();
