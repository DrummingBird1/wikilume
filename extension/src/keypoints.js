/* WikiLume – key points without AI: the article's own most telling sentences, word for word, each with a way back to its place.
   Works in every language and browser. Ranks sentences by where they stand, how many of the article's frequent words they carry, and
   the words of the title; takes at most one per section. Pure (test/keypoints.test.js); blocks come from timeline.collectBlocks(). */
(function (global) {
  'use strict';

  const CJK = /[぀-ヿ㐀-鿿豈-﫿]/;
  const SKIP = () => global.WF.timeline.SKIP_SECTIONS;

  /** Words that can carry meaning: 4 letters and up (3 in Hebrew and Arabic), pairs of characters in Japanese and Chinese. */
  function tokens(text) {
    const s = String(text || '').toLowerCase();
    const out = [];
    for (const w of s.match(/[\p{L}\p{N}]+/gu) || []) {
      if (CJK.test(w)) for (let i = 0; i + 1 < w.length; i++) out.push(w.slice(i, i + 2));
      else if (w.length >= (/[֐-ۿ]/.test(w) ? 3 : 4) && !/^\d+$/.test(w)) out.push(w);
    }
    return out;
  }

  const visualLength = (s) => Array.from(s).reduce((n, c) => n + (CJK.test(c) ? 2.2 : 1), 0);

  /** [{ text, section, el }] in reading order, at most `max`. o.section limits the search to one section (several points from it). */
  function pick(blocks, o) {
    const max = (o && o.max) || 6;
    const only = o && o.section;
    const split = global.WF.timeline.splitSentences;
    const use = blocks.filter((b) => (only == null ? !SKIP().test(b.section || '') : b.section === only));

    const freq = new Map();
    for (const b of use) for (const w of new Set(tokens(b.text))) freq.set(w, (freq.get(w) || 0) + 1);
    const blocksSeen = use.length || 1;
    // words of every second paragraph say nothing about any of them (also drops most "which", "nicht", "avec")
    const weight = (w) => { const f = freq.get(w) || 0; return f < 2 || f > Math.max(6, blocksSeen * 0.5) ? 0 : Math.log(1 + f); };
    const title = new Set(tokens(o && o.title));

    const all = [];
    let order = 0;
    const nth = new Map();
    for (const b of use) {
      const p = nth.get(b.section) || 0;
      nth.set(b.section, p + 1);
      split(b.text).forEach((text, k) => {
        const len = visualLength(text);
        const here = order++;
        if (len < 40 || len > 340 || /[:;,]$/.test(text) || !/[\p{Lu}\p{Lo}\d"“«„(]/u.test(text[0])) return;
        const ws = tokens(text);
        if (ws.length < 4) return;
        let s = ws.reduce((n, w) => n + weight(w), 0) / Math.sqrt(ws.length);
        s += new Set(ws.filter((w) => title.has(w))).size * 0.8;
        if (k === 0) s += 1.2;
        if (p === 0) s += 1;
        if (!b.section) s += 1.5 - Math.min(1.5, p * 0.5);
        if (len > 240) s -= 1;
        all.push({ text, section: b.section || '', el: b.el || null, s, here, first: !b.section && p === 0 && k === 0 });
      });
    }
    const used = new Map();
    const chosen = [];
    for (const c of all.sort((a, b) => b.first - a.first || b.s - a.s)) {
      if (chosen.length >= max) break;
      const room = only != null ? max : c.section ? 1 : 2;
      if ((used.get(c.section) || 0) >= room) continue;
      used.set(c.section, (used.get(c.section) || 0) + 1);
      chosen.push(c);
    }
    return chosen.sort((a, b) => a.here - b.here).map(({ text, section, el }) => ({ text, section, el }));
  }

  /** The sentence of the article that a (model-written) line most likely rests on, or null when nothing is close. */
  function source(line, blocks) {
    const want = new Set(tokens(line));
    if (want.size < 2) return null;
    let best = null;
    for (const b of blocks) {
      for (const text of global.WF.timeline.splitSentences(b.text)) {
        const have = new Set(tokens(text));
        let both = 0;
        want.forEach((w) => have.has(w) && both++);
        const s = both / Math.sqrt(want.size * Math.max(6, have.size));
        if (both >= 2 && (!best || s > best.s)) best = { s, text, section: b.section || '', el: b.el || null };
      }
    }
    return best && best.s >= 0.3 ? best : null;
  }

  global.WF = global.WF || {};
  global.WF.keypoints = { tokens, pick, source };
})(typeof globalThis !== 'undefined' ? globalThis : window);
