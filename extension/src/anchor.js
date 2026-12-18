/* WikiLume – where the reader stopped, as a place in the text instead of a share of the page height.
   A place is { s: section id, n: block number inside the section, h: hash of the block's first words, f: how far into the block }.
   It survives another window width, font or text size, and most edits. Pure functions, see test/anchor.test.js. */
(function (global) {
  'use strict';

  // only the first 200 characters can matter (collect() keeps no more), so long paragraphs are cut before the regular expressions run
  const norm = (s) => String(s || '').slice(0, 200).replace(/\[[^\]]{1,24}\]/g, '').replace(/\s+/g, ' ').trim().slice(0, 48).toLowerCase();

  /** FNV-1a over the first 48 characters, as a short string. '' for a block without text. */
  function hash(text) {
    const s = norm(text);
    if (!s) return '';
    let x = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 0x01000193) >>> 0;
    return x.toString(36);
  }

  /** blocks: [{ s, text }] in document order. The place of block `i`, read to the fraction `f`. */
  function describe(blocks, i, f) {
    const b = blocks[i];
    if (!b) return null;
    let n = 0;
    for (let k = i - 1; k >= 0 && blocks[k].s === b.s; k--) n++;
    return { s: b.s, n, h: hash(b.text), f: Math.round(Math.max(0, Math.min(1, f || 0)) * 100) / 100 };
  }

  /** { i, f, exact } for a saved place, or null when not even its section is left. */
  function locate(blocks, a) {
    if (!a) return null;
    const same = []; // blocks of the saved section
    blocks.forEach((b, i) => b.s === a.s && same.push(i));
    if (a.h) {
      const hits = [];
      blocks.forEach((b, i) => {
        if (b.hash === undefined) b.hash = hash(b.text); // remembered on the block: a page with many highlights asks once per block
        if (b.hash === a.h) hits.push(i);
      });
      if (hits.length) {
        const home = same.length ? same[0] + a.n : 0;
        const inSection = hits.filter((i) => blocks[i].s === a.s);
        const i = (inSection.length ? inSection : hits).reduce((x, y) => (Math.abs(y - home) < Math.abs(x - home) ? y : x));
        return { i, f: a.f, exact: true };
      }
    }
    if (!same.length) return null;
    return { i: same[Math.min(a.n, same.length - 1)], f: 0, exact: false }; // the block was edited: its old number in the right section
  }

  /** Index of the first block whose bottom is below `line`, by binary search: the blocks run down the page. `bottom(i)` gives the bottom
      edge, or null for a hidden block (an empty paragraph, a closed box), which says nothing about where it would be. */
  function firstBelow(count, bottom, line) {
    let lo = 0;
    let hi = count - 1;
    let found = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      let i = mid;
      let b = null;
      while (i <= hi && (b = bottom(i)) === null) i++;
      if (b === null) hi = mid - 1; // nothing visible from mid to hi
      else if (b > line) {
        found = i;
        hi = mid - 1;
      } else lo = i + 1;
    }
    return found;
  }

  /** Stored data is never trusted: a clean place or null. */
  function clean(a) {
    if (!a || typeof a !== 'object') return null;
    const n = Number(a.n);
    const f = Number(a.f);
    if (typeof a.s !== 'string' || a.s.length > 300 || !Number.isInteger(n) || n < 0 || n > 1e5) return null;
    return { s: a.s, n, h: /^[0-9a-z]{0,8}$/.test(a.h) ? a.h : '', f: f >= 0 && f <= 1 ? f : 0 };
  }

  /** DOM: the blocks of an article, with the id of the section heading they follow. */
  function collect(root) {
    const out = [];
    let s = '';
    for (const el of root.querySelectorAll('h2, h3, h4, p, li, dd, blockquote, pre, table')) {
      if (el.closest('.navbox, .infobox, .hatnote, .metadata, .ambox, .toc, figure, .gallery') || (el.tagName !== 'TABLE' && el.closest('table'))) continue;
      if (/^H[234]$/.test(el.tagName)) s = el.id || s;
      else if (el.querySelector('li, p, dd')) continue; // its parts are blocks themselves
      out.push({ el, s, text: el.tagName === 'TABLE' ? '' : el.textContent.slice(0, 200) });
    }
    return out;
  }

  global.WF = global.WF || {};
  global.WF.anchor = { hash, describe, locate, firstBelow, clean, collect };
})(typeof globalThis !== 'undefined' ? globalThis : window);
