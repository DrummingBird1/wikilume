// Measurements that run inside a page (as source strings for Runtime.evaluate). Shared by the e2e checks and `npm run canary`.
'use strict';

/**
 * Contrast of every visible text run in the article and the infobox against the colours painted behind it.
 * Returns { total, under2, under45, worst: [...] }. Text over a background image is skipped (it cannot be computed), and so are
 * disabled or clipped elements. Old-style CSS filters on ancestors are applied, so the legacy invert fallback is measured fairly.
 */
const CONTRAST = `(() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const cache = new Map();
  const parse = (c) => {
    if (cache.has(c)) return cache.get(c);
    const m = c.match(/^rgba?\\(([\\d.]+), ([\\d.]+), ([\\d.]+)(?:, ([\\d.]+))?\\)$/);
    let v;
    if (m) v = [+m[1], +m[2], +m[3], m[4] === undefined ? 1 : +m[4]];
    else { cx.clearRect(0, 0, 1, 1); cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; v = [d[0], d[1], d[2], d[3] / 255]; }
    cache.set(c, v); return v;
  };
  const over = (a, b) => [0, 1, 2].map((i) => a[i] * a[3] + b[i] * (1 - a[3])).concat(1);
  const lum = (c) => { const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  // invert(1) hue-rotate(180deg), the only filter the reader ever applies
  const inv = (c) => { const [r, g, b] = [255 - c[0], 255 - c[1], 255 - c[2]]; const m = [[-0.574, 1.43, 0.144], [0.426, 0.43, 0.144], [0.426, 1.43, -0.856]]; return m.map((w) => Math.max(0, Math.min(255, w[0] * r + w[1] * g + w[2] * b))).concat(1); };
  const info = new Map();
  const look = (el) => { let i = info.get(el); if (!i) { const s = getComputedStyle(el); i = { bg: parse(s.backgroundColor), img: s.backgroundImage !== 'none', inv: s.filter.includes('invert') }; info.set(el, i); } return i; };
  const page = parse(getComputedStyle(document.body).backgroundColor);
  let total = 0, under2 = 0, under45 = 0; const worst = [];
  for (const scope of document.querySelectorAll('#wf-root .wf-article, #wf-root .wf-aside-body, #wf-root .wf-hero')) {
    const tw = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    for (let n; (n = tw.nextNode());) {
      if (!n.data.trim()) continue;
      const el = n.parentElement;
      if (!el || el.closest('style, script, noscript, svg, annotation, [hidden], .mw-editsection')) continue;
      const cs = getComputedStyle(el);
      if (cs.visibility !== 'visible' || cs.display === 'none' || +cs.opacity === 0) continue;
      const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect();
      if (b.width < 2 || b.height < 2) continue;
      const chain = []; let skip = false, flips = 0;
      for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
        const i = look(e); chain.push(i); if (i.inv) flips++;
        if (i.img && i.bg[3] < 1) { skip = true; break; }
        if (i.bg[3] >= 1) break;
      }
      if (skip) continue;
      let bg = page; for (const i of chain.slice().reverse()) if (i.bg[3] > 0) bg = over(i.bg, bg);
      for (let e = el; e && e !== document.body; e = e.parentElement) if (look(e).inv && !chain.includes(look(e))) flips++;
      let fg = over(parse(cs.color), bg);
      if (flips % 2) { fg = inv(fg); bg = inv(bg); }
      const L1 = lum(fg), L2 = lum(bg), k = (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
      if (k === 1 && el.style.color) continue; // same colour on purpose: spacers such as the dots in German tables
      total++; if (k < 4.5) under45++;
      if (k < 2) under2++;
      if (k < 3) worst.push({ k: +k.toFixed(2), t: n.data.trim().slice(0, 40), fg: fg.slice(0, 3).map(Math.round).join(), bg: bg.slice(0, 3).map(Math.round).join(), at: (el.closest('table, .infobox, .navbox, figure, div[class]') || el).className.toString().slice(0, 60) + ' > ' + el.tagName + '.' + String(el.className).slice(0, 40) });
    }
  }
  worst.sort((a, b) => a.k - b.k);
  return { total, under2, under45, worst: worst.slice(0, 12) };
})()`;

/** Formulas wider than the article column, and the widest element that sticks out of the page. */
const OVERFLOW = `(() => {
  const art = document.querySelector('.wf-article').getBoundingClientRect();
  const scrolled = (el) => { for (let e = el.parentElement; e && !e.classList.contains('wf-article'); e = e.parentElement) if (/(auto|scroll|hidden)/.test(getComputedStyle(e).overflowX)) return true; return false; };
  const math = [...document.querySelectorAll('.wf-article math')].filter((m) => { const r = (m.firstElementChild || m).getBoundingClientRect(); return r.width && (r.right > art.right + 1 || r.left < art.left - 1) && !scrolled(m); }).length;
  return { math, page: document.documentElement.scrollWidth - innerWidth };
})()`;

module.exports = { CONTRAST, OVERFLOW };
