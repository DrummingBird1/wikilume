/* WikiLume – highlights and notes.
   A highlight is a piece of one paragraph (or list item, quote...) in an article, kept as the quoted text, a few characters before and
   after it, and the place of its paragraph (src/anchor.js). So it is found again after the article was edited, as long as the quoted words
   are still there. Storage: one chrome.storage.local key per highlight ("hl:<host>|<Title>|<id>"), so two tabs never overwrite each other.
   Only in this browser. The pure parts (toEntry, findQuote, locate, toMarkdown) are tested in test/notes.test.js. */
(function (global) {
  'use strict';

  const PREFIX = 'hl:';
  const LS_PREFIX = 'wikilume-hl:';
  const HOST_RE = /^[a-z0-9-]{2,30}\.wikipedia\.org$/;
  const COLORS = ['yellow', 'green', 'blue', 'pink'];
  const MAX_QUOTE = 600;
  const MAX_NOTE = 2000;
  const CONTEXT = 32; // characters kept before and after the quote

  const hasChrome = !!(global.chrome && chrome.storage && chrome.storage.local);
  const mem = new Map();
  const lsOrNull = () => { try { return global.localStorage || null; } catch (e) { return null; } };
  const listeners = new Set();
  const emit = (keys) => listeners.forEach((fn) => { try { fn(keys); } catch (e) { /* one broken listener must not break the others */ } });

  const store = hasChrome
    ? {
        async all() {
          const all = await chrome.storage.local.get(null);
          return Object.keys(all).filter((k) => k.startsWith(PREFIX)).map((k) => [k, all[k]]);
        },
        async set(obj) { await chrome.storage.local.set(obj); },
        async remove(keys) { await chrome.storage.local.remove(keys); },
      }
    : {
        async all() {
          const ls = lsOrNull();
          if (!ls) return Array.from(mem.entries());
          const out = [];
          for (let i = 0; i < ls.length; i++) {
            const k = ls.key(i);
            if (k && k.startsWith(LS_PREFIX)) {
              try { out.push([k.slice(LS_PREFIX.length), JSON.parse(ls.getItem(k))]); } catch (e) { /* skip corrupt */ }
            }
          }
          return out;
        },
        async set(obj) {
          const ls = lsOrNull();
          for (const k in obj) ls ? ls.setItem(LS_PREFIX + k, JSON.stringify(obj[k])) : mem.set(k, obj[k]);
          emit(Object.keys(obj));
        },
        async remove(keys) {
          const ls = lsOrNull();
          [].concat(keys).forEach((k) => (ls ? ls.removeItem(LS_PREFIX + k) : mem.delete(k)));
          emit([].concat(keys));
        },
      };

  function onChange(fn) {
    listeners.add(fn);
    if (hasChrome && listeners.size === 1) {
      chrome.storage.onChanged.addListener((changes, area) => {
        const keys = Object.keys(changes).filter((k) => k.startsWith(PREFIX));
        if (area === 'local' && keys.length) emit(keys);
      });
    }
    return () => listeners.delete(fn);
  }

  const normKey = (title) => String(title || '').trim().replace(/ /g, '_');
  const idOf = (e) => PREFIX + e.host + '|' + normKey(e.key) + '|' + e.id;
  const clip = (s, n) => String(s == null ? '' : s).slice(0, n);
  const oneLine = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  /** Clean entry or null. Stored data and backup files are untrusted; `strict` also requires a Wikipedia host. */
  function toEntry(raw, strict) {
    if (!raw || typeof raw !== 'object') return null;
    const host = String(raw.host || '').toLowerCase();
    const key = normKey(raw.key);
    const quote = clip(raw.quote, MAX_QUOTE);
    if (!host || !key || key.length > 255 || !quote.trim() || !/^[0-9a-z]{4,20}$/.test(String(raw.id || ''))) return null;
    if (strict && !HOST_RE.test(host)) return null;
    const created = Number(raw.created);
    const updated = Number(raw.updated);
    const now = Date.now();
    const anchor = global.WF && global.WF.anchor ? global.WF.anchor.clean(Object.assign({ f: 0 }, raw.anchor)) : null;
    return {
      host,
      key,
      id: String(raw.id),
      title: oneLine(raw.title || key.replace(/_/g, ' '), 200),
      color: COLORS.includes(raw.color) ? raw.color : COLORS[0],
      quote,
      prefix: clip(raw.prefix, CONTEXT),
      suffix: clip(raw.suffix, CONTEXT),
      note: clip(raw.note, MAX_NOTE).trim(),
      anchor: anchor ? { s: anchor.s, n: anchor.n, h: anchor.h } : null,
      created: Number.isFinite(created) && created > 0 ? Math.min(created, now) : now,
      updated: Number.isFinite(updated) && updated > 0 ? Math.min(updated, now) : now,
    };
  }

  /** Where `quote` is in `text`: the occurrence whose surroundings match the saved ones best. -1 when it is not there. */
  function findQuote(text, quote, prefix, suffix) {
    if (!quote) return -1;
    prefix = prefix || '';
    suffix = suffix || '';
    let best = -1;
    let bestScore = -1;
    for (let i = text.indexOf(quote); i >= 0; i = text.indexOf(quote, i + 1)) {
      let score = 0;
      const before = text.slice(Math.max(0, i - prefix.length), i);
      for (let k = 1; k <= before.length && before[before.length - k] === prefix[prefix.length - k]; k++) score++;
      const after = text.slice(i + quote.length, i + quote.length + suffix.length);
      for (let k = 0; k < after.length && after[k] === suffix[k]; k++) score++;
      if (score > bestScore) {
        best = i;
        bestScore = score;
      }
    }
    return best;
  }

  /** blocks: [{ s, text }] in document order. { i, start } of a highlight today, or null when its words are gone. The paragraph the
      anchor names is tried first, then every paragraph, nearest first. */
  function locate(blocks, e) {
    const A = global.WF.anchor;
    const order = blocks.map((b, i) => i);
    const hit = e.anchor && A.locate(blocks, Object.assign({ f: 0 }, e.anchor));
    if (hit) order.sort((a, b) => Math.abs(a - hit.i) - Math.abs(b - hit.i));
    for (const i of order) {
      const start = findQuote(blocks[i].text, e.quote, e.prefix, e.suffix);
      if (start >= 0) return { i, start };
    }
    return null;
  }

  /** What to save for a selection of text[start, end) in block `i`. */
  function describe(blocks, i, start, end) {
    const A = global.WF.anchor;
    const text = blocks[i].text;
    const a = A.describe(blocks, i, 0);
    const stop = Math.min(end, start + MAX_QUOTE); // a long selection is cut; the text after it is what follows the cut
    return {
      quote: text.slice(start, stop),
      prefix: text.slice(Math.max(0, start - CONTEXT), start),
      suffix: text.slice(stop, stop + CONTEXT),
      anchor: a ? { s: a.s, n: a.n, h: a.h } : null,
    };
  }

  const esc = (s) => String(s).replace(/([\\`*_[\]<>#])/g, '\\$1');

  /** Highlights and notes as Markdown, grouped by article, with the licence line Wikipedia's text asks for. */
  function toMarkdown(entries, heading) {
    const by = new Map();
    for (const e of entries) {
      const k = e.host + '|' + e.key;
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(e);
    }
    const parts = ['# ' + esc(heading)];
    for (const list of by.values()) {
      const e0 = list[0];
      const url = 'https://' + e0.host + '/wiki/' + encodeURIComponent(e0.key);
      parts.push('## [' + esc(e0.title) + '](' + url.replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29')) + ')');
      for (const e of list) {
        parts.push('> ' + esc(e.quote.replace(/\s+/g, ' ').trim()) + (e.note ? '\n\n' + e.note.split('\n').map((l) => esc(l)).join('  \n') : ''));
      }
    }
    return parts.join('\n\n') + '\n\nQuoted text: Wikipedia, CC BY-SA 4.0 (https://creativecommons.org/licenses/by-sa/4.0/). Authors: the history page of each article.\n';
  }

  /* ------------------------------------------------------------------ storage */

  async function list() {
    return (await store.all()).map(([, v]) => toEntry(v, false)).filter(Boolean).sort((a, b) => a.created - b.created);
  }

  async function listFor(host, key) {
    const k = normKey(key);
    return (await list()).filter((e) => e.host === host && e.key === k);
  }

  /** Save a new highlight or a change to one. Resolves with the clean entry. */
  async function save(raw) {
    const e = toEntry(Object.assign({ id: newId() }, raw, { updated: Date.now() }), false);
    if (!e) return null;
    await store.set({ [idOf(e)]: e });
    return e;
  }

  const remove = (e) => store.remove(idOf(e));

  /** Add highlights from a backup: a newer copy of the same highlight wins. Returns how many were taken. */
  async function merge(arr) {
    const have = new Map((await store.all()).map(([k, v]) => [k, Number(v && v.updated) || 0]));
    const batch = {};
    for (const raw of (Array.isArray(arr) ? arr : []).slice(0, 20000)) {
      const e = toEntry(raw, true);
      if (e && e.updated > Math.max(have.get(idOf(e)) || 0, batch[idOf(e)] ? batch[idOf(e)].updated : 0)) batch[idOf(e)] = e; // the newest copy, also within the file
    }
    const n = Object.keys(batch).length;
    if (n) await store.set(batch);
    return n;
  }

  async function clear() {
    const ids = (await store.all()).map(([k]) => k);
    if (ids.length) await store.remove(ids);
  }

  const matches = (e, q) => !q || (e.title + ' ' + e.quote + ' ' + e.note).toLowerCase().includes(q.toLowerCase());

  global.WF = global.WF || {};
  global.WF.notes = { PREFIX, normKey, COLORS, MAX_NOTE, toEntry, findQuote, locate, describe, toMarkdown, idOf, list, listFor, save, remove, merge, clear, matches, onChange };
})(typeof globalThis !== 'undefined' ? globalThis : window);
