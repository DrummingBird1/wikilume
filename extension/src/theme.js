/* WikiLume – colour themes and Wikipedia's own night mode.
   Wikipedia's current skins carry the reader's colour preference as a class on <html> (skin-theme-clientpref-day | -night | -os) and the
   templates ship night colours for it. The reader switches that class to match its own theme, so tables, boxes and charts use the colours
   their authors chose. The class on the page is all that changes: the reader's saved Wikipedia preference (a cookie) is never touched.
   Skins without night mode (Monobook, Timeless, legacy Vector) fall back to the old invert filter, see isNative(). Pure functions, see
   test/theme.test.js. */
(function (global) {
  'use strict';

  const PREFIX = 'skin-theme-clientpref-';
  const PREFS = ['day', 'night', 'os'];
  const THEMES = ['auto', 'light', 'sepia', 'dark', 'black', 'wiki'];
  const DARK = new Set(['dark', 'black']);

  const isDark = (theme) => DARK.has(theme);

  /** The preference in a class list ("day", "night", "os"), or null when the skin has none. */
  function prefOf(classes) {
    for (const c of classes) if (c.startsWith(PREFIX) && PREFS.includes(c.slice(PREFIX.length))) return c.slice(PREFIX.length);
    return null;
  }

  /** The theme to paint: 'auto' follows the system, 'wiki' follows the colour preference chosen on Wikipedia itself. */
  function resolve(setting, systemDark, wikiPref) {
    if (setting === 'wiki') {
      if (wikiPref === 'night') return 'dark';
      if (wikiPref === 'os') return systemDark ? 'dark' : 'light';
      return 'light';
    }
    if (setting === 'light' || setting === 'sepia' || isDark(setting)) return setting;
    return systemDark ? 'dark' : 'light';
  }

  /** The classes to remove from and add to <html> so that Wikipedia's own colours match `theme`. */
  function classPatch(classes, theme) {
    const want = PREFIX + (isDark(theme) ? 'night' : 'day');
    const list = Array.from(classes);
    return {
      remove: PREFS.map((p) => PREFIX + p).filter((c) => c !== want && list.includes(c)),
      add: list.includes(want) ? [] : [want],
    };
  }

  /** "#101418", "#fff", "rgb(16, 20, 24)", "rgba(0, 0, 0, 0.5)" → [r, g, b, alpha], or null when it cannot be read. */
  function parseColour(colour) {
    const s = String(colour || '').trim();
    let m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
    if (m) {
      const x = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
      return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)).concat(1);
    }
    m = s.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)$/i);
    return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])] : null;
  }

  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1);

  /** Relative luminance from 0 to 1 of a colour (string or parsed), or null when it cannot be read. */
  function luminance(colour) {
    const rgb = Array.isArray(colour) ? colour : parseColour(colour);
    if (!rgb) return null;
    const f = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : Math.pow((v / 255 + 0.055) / 1.055, 2.4));
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
  }

  /** Does the skin really turn dark with the night class on? `base` is the computed --background-color-base of the page. */
  function isNative(base) {
    const l = luminance(base);
    return l !== null && l < 0.2;
  }

  const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const INK = { dark: luminance('#101418'), light: luminance('#f1f3f5') };

  /** Text of luminance `fg` on `bg`: null when it can be read (3:1 or better), otherwise the ink to use instead ('dark' or 'light'). */
  function inkFor(fg, bg) {
    if (fg === null || bg === null || contrast(fg, bg) >= 3) return null;
    return contrast(INK.dark, bg) >= contrast(INK.light, bg) ? 'dark' : 'light';
  }

  /**
   * Editors hard-code colours that no night mode can know about (navy text, pastel table cells). Walk the text in idle slices and give
   * the unreadable runs a readable ink (class wf-ink-dark / wf-ink-light). All reads first, all writes at the end, so nothing is forced
   * to lay out twice. Returns a function that cancels the walk and removes the classes.
   */
  function repair(roots, pageBg) {
    const marks = [];
    let dead = false;
    const base = parseColour(pageBg) || [255, 255, 255, 1];
    const bgs = new WeakMap();
    /** The colour painted behind an element's text, half see-through layers included. null: an image or gradient, unknowable. */
    const bgAt = (el) => {
      if (!el || roots.includes(el)) return base;
      if (bgs.has(el)) return bgs.get(el);
      const cs = getComputedStyle(el);
      const own = parseColour(cs.backgroundColor);
      let bg = null;
      if (own && own[3] >= 1) bg = own;
      else if (cs.backgroundImage === 'none') {
        const under = bgAt(el.parentElement);
        bg = under && own && own[3] > 0 ? over(own, under) : under;
      }
      bgs.set(el, bg);
      return bg;
    };
    const walkers = roots.map((r) => document.createTreeWalker(r, NodeFilter.SHOW_TEXT));
    const seen = new WeakSet();
    const idle = global.requestIdleCallback ? (f) => global.requestIdleCallback(f, { timeout: 1500 }) : (f) => setTimeout(() => f(null), 30);
    const step = () => {
      if (dead) return;
      const end = performance.now() + 8;
      while (walkers.length) {
        const n = walkers[0].nextNode();
        if (!n) { walkers.shift(); continue; }
        const el = n.parentElement;
        if (!el || seen.has(el) || !n.data.trim()) continue;
        seen.add(el);
        if (/^(STYLE|SCRIPT|ANNOTATION)$/i.test(el.tagName)) continue;
        const fg = parseColour(getComputedStyle(el).color);
        const bg = bgAt(el);
        if (!fg || !bg) continue;
        if (fg.slice(0, 3).join() === bg.slice(0, 3).join() && el.style.color) continue; // hidden on purpose (spacers)
        const ink = inkFor(luminance(over(fg, bg)), luminance(bg));
        if (ink) marks.push([el, 'wf-ink-' + ink]);
        if (performance.now() > end) return void idle(step);
      }
      marks.forEach(([el, c]) => el.classList.add(c));
    };
    idle(step);
    return () => {
      dead = true;
      marks.forEach(([el, c]) => el.classList.remove(c));
    };
  }

  global.WF = global.WF || {};
  global.WF.theme = { THEMES, PREFIX, isDark, prefOf, resolve, classPatch, parseColour, luminance, isNative, inkFor, repair };
})(typeof globalThis !== 'undefined' ? globalThis : window);
