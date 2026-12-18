/* WikiLume – shared strings + settings helpers (used by the content script and the popup). */
(function (global) {
  'use strict';

  const STRINGS = {}; // filled by src/strings/<code>.js

  /** Interface languages: [code, name in its own language]. The store listings cover the same eight. */
  const UI_LANGS = [['en', 'English'], ['he', 'עברית'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['pt-BR', 'Português (Brasil)'], ['ru', 'Русский'], ['ja', '日本語']];
  const dirOf = (lang) => (lang === 'he' ? 'rtl' : 'ltr');

  const DEFAULTS = {
    enabled: true,
    theme: 'auto', // auto | light | sepia | dark | black | wiki (as chosen on Wikipedia)
    font: 'serif', // serif | sans
    size: 18, // px
    width: 'medium', // narrow | medium | wide
    previews: true,
    cover: true, // wide cover photo above the article when the lead image is landscape
    searchLangs: [], // extra Wikipedia language codes to search alongside the current one
    uiLang: 'auto', // auto or a code from UI_LANGS
    line: 'normal', // compact | normal | relaxed
    justify: false,
    focus: false, // hide the contents and the facts box
    navboxes: true, // the link tables at the end of articles
    keys: true, // single-key shortcuts
    rate: 1, // reading-aloud speed
    voice: '', // reading-aloud voice (its name), '' = the browser's choice
    history: true, // remember articles and scroll position on this device (never leaves the browser)
    highlights: true, // offer "highlight" and "note" when text in an article is selected
    stats: true, // count reading time on this device for the reading stats (never leaves the browser)
    goal: 0, // daily reading goal in minutes, 0 = none (one of WF.stats.GOALS)
  };

  /** Languages offered for multi-language search: [code, name in its own language]. */
  const SEARCH_LANGS = [
    ['en', 'English'], ['he', 'עברית'], ['ar', 'العربية'], ['ru', 'Русский'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'],
    ['it', 'Italiano'], ['pt', 'Português'], ['nl', 'Nederlands'], ['pl', 'Polski'], ['uk', 'Українська'], ['tr', 'Türkçe'], ['fa', 'فارسی'],
    ['ja', '日本語'], ['zh', '中文'], ['ko', '한국어'], ['sv', 'Svenska'], ['cs', 'Čeština'], ['hu', 'Magyar'], ['ro', 'Română'],
    ['el', 'Ελληνικά'], ['fi', 'Suomi'], ['da', 'Dansk'], ['no', 'Norsk'], ['bg', 'Български'], ['sr', 'Српски'], ['hr', 'Hrvatski'],
    ['ca', 'Català'], ['id', 'Bahasa Indonesia'], ['vi', 'Tiếng Việt'], ['th', 'ไทย'], ['hi', 'हिन्दी'], ['simple', 'Simple English'],
  ];

  /** A browser or page language ("pt-PT", "iw") → one of UI_LANGS, or null. */
  function uiLangFor(tag) {
    const base = String(tag || '').toLowerCase().split('-')[0].replace(/^iw$/, 'he');
    const hit = UI_LANGS.find(([code]) => code.toLowerCase().split('-')[0] === base);
    return hit ? hit[0] : null;
  }

  /** Resolve 'auto' to a concrete UI language: the browser's, else the page's, else English. A Hebrew article brings the Hebrew
      interface to English browsers too, because most Hebrew readers in Israel use one. */
  function resolveLang(pref, pageLang) {
    if (UI_LANGS.some(([code]) => code === pref)) return pref;
    const nav = uiLangFor((global.navigator && navigator.language) || '');
    const page = uiLangFor(pageLang);
    if (nav && nav !== 'en') return nav;
    if (page === 'he') return 'he';
    return nav || page || 'en';
  }

  function makeT(lang) {
    const table = STRINGS[lang] || STRINGS.en;
    return function t(key, vars) {
      let s = table[key] != null ? table[key] : STRINGS.en[key] != null ? STRINGS.en[key] : key;
      if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
      return s;
    };
  }

  /* ---- settings storage: chrome.storage.sync, with a localStorage fallback (for plain-page testing) ---- */
  const hasChromeStorage = !!(global.chrome && chrome.storage && chrome.storage.sync);

  function loadSettings() {
    if (hasChromeStorage) {
      return chrome.storage.sync.get(DEFAULTS).then((s) => Object.assign({}, DEFAULTS, s));
    }
    try {
      const raw = JSON.parse(localStorage.getItem('wikilume-settings') || '{}');
      return Promise.resolve(Object.assign({}, DEFAULTS, raw));
    } catch (e) {
      return Promise.resolve(Object.assign({}, DEFAULTS));
    }
  }

  const CHOICES = { theme: ['auto', 'light', 'sepia', 'dark', 'black', 'wiki'], font: ['serif', 'sans'], width: ['narrow', 'medium', 'wide'], line: ['compact', 'normal', 'relaxed'] };

  /** Only known settings with values of the right kind (for backups, which are untrusted). */
  function cleanSettings(raw) {
    const out = {};
    for (const k of Object.keys(DEFAULTS)) {
      if (!raw || typeof raw[k] !== typeof DEFAULTS[k] || Array.isArray(raw[k]) !== Array.isArray(DEFAULTS[k])) continue;
      if (CHOICES[k] && !CHOICES[k].includes(raw[k])) continue;
      out[k] = k === 'searchLangs' ? raw[k].filter((c) => SEARCH_LANGS.some(([l]) => l === c)) : typeof raw[k] === 'string' ? raw[k].slice(0, 100) : raw[k];
    }
    if ('size' in out) out.size = Math.min(28, Math.max(14, Math.round(out.size) || DEFAULTS.size));
    if ('rate' in out) out.rate = Math.min(2, Math.max(0.5, out.rate || 1));
    if ('goal' in out && ![0, 10, 15, 20, 30, 45, 60].includes(out.goal)) delete out.goal;
    return out;
  }

  function saveSettings(patch) {
    if (hasChromeStorage) return chrome.storage.sync.set(patch);
    try {
      const cur = JSON.parse(localStorage.getItem('wikilume-settings') || '{}');
      localStorage.setItem('wikilume-settings', JSON.stringify(Object.assign(cur, patch)));
    } catch (e) {
      /* ignore */
    }
    return Promise.resolve();
  }

  /** cb(changesObject) – only called with keys that belong to DEFAULTS. */
  function onSettingsChanged(cb) {
    if (!hasChromeStorage) return;
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'sync') return;
      const out = {};
      let any = false;
      for (const k in changes) {
        // Firefox may also report keys that were written with the value they already had
        if (!(k in DEFAULTS)) continue;
        const value = (v) => (v === undefined ? DEFAULTS[k] : v);
        if (JSON.stringify(value(changes[k].newValue)) !== JSON.stringify(value(changes[k].oldValue))) {
          out[k] = value(changes[k].newValue);
          any = true;
        }
      }
      if (any) cb(out);
    });
  }

  global.WF = { STRINGS, UI_LANGS, dirOf, DEFAULTS, SEARCH_LANGS, resolveLang, makeT, loadSettings, cleanSettings, saveSettings, onSettingsChanged };
})(typeof globalThis !== 'undefined' ? globalThis : window);
