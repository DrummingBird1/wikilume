/* WikiLume – bookmarks (saved articles).
   Storage: one chrome.storage.local key per bookmark ("bm:<host>|<Title>"), so saving from two tabs at once never
   overwrites each other and there is no size cap beyond the browser's local quota (10 MB, tens of thousands of entries).
   Falls back to localStorage / memory when chrome.storage is missing (plain-page testing, unit tests).
   Shared by the content script, the toolbar popup and the library page. */
(function (global) {
  'use strict';

  const PREFIX = 'bm:';
  const LATER = 'later'; // the read-later queue; every other list name is a collection the reader made
  const LS_PREFIX = 'wikilume-bm:';
  const HOST_RE = /^[a-z0-9-]{2,30}\.wikipedia\.org$/;
  const THUMB_RE = /^https:\/\/(upload|thumb)\.wikimedia\.org\//; // thumbnails moved to thumb.wikimedia.org in 2026

  const hasChrome = !!(global.chrome && chrome.storage && chrome.storage.local);
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => { try { fn(); } catch (e) { /* a broken listener must not break the others */ } });

  /* ------------------------------------------------------------------ storage backends */

  let store;
  if (hasChrome) {
    store = {
      async all() {
        const all = await chrome.storage.local.get(null);
        return Object.keys(all).filter((k) => k.startsWith(PREFIX)).map((k) => [k, all[k]]);
      },
      async set(obj) { await chrome.storage.local.set(obj); },
      async remove(key) { await chrome.storage.local.remove(key); },
    };
  } else {
    const mem = new Map();
    const ls = () => {
      try { return global.localStorage || null; } catch (e) { return null; }
    };
    store = {
      async all() {
        const s = ls();
        if (!s) return Array.from(mem.entries());
        const out = [];
        for (let i = 0; i < s.length; i++) {
          const k = s.key(i);
          if (k && k.startsWith(LS_PREFIX)) {
            try { out.push([k.slice(LS_PREFIX.length), JSON.parse(s.getItem(k))]); } catch (e) { /* skip corrupt */ }
          }
        }
        return out;
      },
      async set(obj) {
        const s = ls();
        for (const k in obj) s ? s.setItem(LS_PREFIX + k, JSON.stringify(obj[k])) : mem.set(k, obj[k]);
        emit();
      },
      async remove(key) {
        const s = ls();
        s ? s.removeItem(LS_PREFIX + key) : mem.delete(key);
        emit();
      },
    };
  }

  let subscribed = false;
  function onChange(fn) {
    listeners.add(fn);
    if (!subscribed) {
      subscribed = true;
      if (hasChrome) {
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area === 'local' && Object.keys(changes).some((k) => k.startsWith(PREFIX))) emit();
        });
      } else if (global.addEventListener) {
        global.addEventListener('storage', (e) => { if (e.key && e.key.startsWith(LS_PREFIX)) emit(); });
      }
    }
    return () => listeners.delete(fn);
  }

  /* ------------------------------------------------------------------ data model */

  const normKey = (title) => String(title || '').trim().replace(/ /g, '_');
  const idFor = (host, key) => PREFIX + host + '|' + normKey(key);
  const idOf = (e) => idFor(e.host, e.key);
  const clip = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n);

  /** Turn any object into a clean entry, or null if it can't be one. `strict` also checks the host is a Wikipedia. */
  function toEntry(raw, strict) {
    if (!raw || typeof raw !== 'object') return null;
    const host = String(raw.host || '').toLowerCase();
    const key = normKey(raw.key);
    if (!host || !key || key.length > 255) return null;
    if (strict && !HOST_RE.test(host)) return null;
    let thumb = '';
    if (typeof raw.thumb === 'string') {
      try { thumb = new URL(raw.thumb, 'https://x.invalid/').href; } catch (e) { thumb = ''; }
      if (!THUMB_RE.test(thumb)) thumb = '';
    }
    const added = Number(raw.added);
    const lists = Array.isArray(raw.lists) ? Array.from(new Set(raw.lists.map((l) => clip(l, 40)).filter(Boolean))).slice(0, 20) : [];
    const done = Number(raw.done);
    const order = Number(raw.order);
    return Object.assign({
      host, key,
      title: clip(raw.title || key.replace(/_/g, ' '), 200),
      desc: clip(raw.desc, 300),
      thumb,
      added: Number.isFinite(added) && added > 0 ? added : Date.now(),
    }, lists.length ? { lists } : {}, // entries without lists look exactly as they did in version 1
    Number.isFinite(done) && done > 0 ? { done } : {}, // marked as read
    Number.isFinite(order) && lists.includes(LATER) ? { order } : {}); // place in the read-later queue
  }

  const urlFor = (e) => 'https://' + e.host + '/wiki/' + encodeURIComponent(e.key);

  /* ------------------------------------------------------------------ operations */

  async function list() {
    const rows = await store.all();
    return rows.map(([, v]) => toEntry(v, false)).filter(Boolean).sort((a, b) => b.added - a.added);
  }

  async function has(id) {
    const rows = await store.all();
    return rows.some(([k]) => k === id);
  }

  async function add(raw) {
    const e = toEntry(raw, false);
    if (!e) return null;
    await store.set({ [idOf(e)]: e });
    return e;
  }

  const remove = (id) => store.remove(id);

  /** Change one stored bookmark. Reads what is stored first, so a change made in another tab is not undone. */
  async function change(id, fn) {
    const rows = await store.all();
    const row = rows.find(([k]) => k === id);
    const e = row && toEntry(row[1], false);
    if (!e) return null;
    const next = toEntry(fn(Object.assign({}, e), rows.map(([, v]) => toEntry(v, false)).filter(Boolean)), false);
    await store.set({ [id]: next });
    return next;
  }

  /** Put a saved article on a list ('later' is "read later") or take it off. An article put on the read-later list goes to its end. */
  const setList = (id, name, on) => change(id, (e, all) => {
    const lists = new Set(e.lists || []);
    if (on && name === LATER && !lists.has(LATER)) e.order = queue(all).reduce((m, x) => Math.max(m, x.order || 0), 0) + 1;
    on ? lists.add(name) : lists.delete(name);
    e.lists = Array.from(lists);
    return e;
  });
  const onList = (e, name) => (e.lists || []).includes(name);

  /** The collections an article is in (every list but read-later), and every collection in use, sorted. */
  const collectionsOf = (e) => (e.lists || []).filter((l) => l !== LATER);
  const allCollections = (entries) => Array.from(new Set(entries.flatMap(collectionsOf))).sort((a, b) => a.localeCompare(b));
  /** Replace an article's collections; its place in the read-later queue stays. */
  const setCollections = (id, names) => change(id, (e) => {
    const clean = Array.from(new Set(names.map((n) => clip(n, 40)).filter((n) => n && n !== LATER))).slice(0, 19);
    e.lists = (onList(e, LATER) ? [LATER] : []).concat(clean);
    return e;
  });

  /** Mark an article as read, or as not read yet. */
  const setDone = (id, on) => change(id, (e) => {
    if (on) e.done = Date.now();
    else delete e.done;
    return e;
  });

  /** The read-later queue in its order: by the place the reader gave it, then oldest first. */
  const queue = (entries) => entries.filter((e) => onList(e, LATER)).sort((a, b) => (a.order || 0) - (b.order || 0) || a.added - b.added);

  /** New places for the queue after moving one article up (-1) or down (+1): [[id, order]] for every article in it. */
  function reorder(entries, id, step) {
    const q = queue(entries);
    const i = q.findIndex((e) => idOf(e) === id);
    const j = i + step;
    if (i < 0 || j < 0 || j >= q.length) return [];
    [q[i], q[j]] = [q[j], q[i]];
    return q.map((e, k) => [idOf(e), k + 1]);
  }

  async function move(id, step) {
    const all = await list();
    const places = new Map(reorder(all, id, step));
    if (!places.size) return;
    const batch = {};
    for (const e of all) if (places.has(idOf(e)) && e.order !== places.get(idOf(e))) batch[idOf(e)] = toEntry(Object.assign({}, e, { order: places.get(idOf(e)) }), false);
    if (Object.keys(batch).length) await store.set(batch);
  }

  function exportJSON(entries) {
    return JSON.stringify({ app: 'WikiLume', version: 2, exported: new Date().toISOString(), bookmarks: entries }, null, 2);
  }

  /** Merge a previously exported file. Existing bookmarks are kept; the file is untrusted, so every entry is re-validated. */
  async function importJSON(text) {
    let data;
    try { data = JSON.parse(text); } catch (e) { throw new Error('invalid'); }
    const arr = Array.isArray(data) ? data : data && Array.isArray(data.bookmarks) ? data.bookmarks : null;
    if (!arr) throw new Error('invalid');
    const stored = new Map((await store.all()).map(([k, v]) => [k, toEntry(v, false)]).filter(([, v]) => v));
    let last = Math.max(0, ...[...stored.values()].map((x) => x.order || 0));
    const batch = {};
    let skipped = 0;
    let updated = 0;
    for (const raw of arr.slice(0, 20000)) {
      const e = toEntry(raw, true);
      if (!e) { skipped++; continue; }
      const id = idOf(e);
      if (batch[id] && !stored.has(id)) { skipped++; continue; }
      const had = batch[id] || stored.get(id);
      if (!had) { batch[id] = e; continue; }
      // already saved here: keep this copy, and add the file's collections, queue place and read mark to it
      skipped++;
      const lists = [...new Set([...(had.lists || []), ...(e.lists || [])])];
      const queued = lists.includes(LATER) && !(had.lists || []).includes(LATER);
      const merged = toEntry(Object.assign({}, had, { lists, done: Math.max(had.done || 0, e.done || 0) || undefined,
        order: queued ? ++last : had.order }), false);
      if (JSON.stringify(merged) !== JSON.stringify(had)) {
        if (!batch[id]) updated++;
        batch[id] = merged;
      }
    }
    const added = Object.keys(batch).length - updated;
    if (Object.keys(batch).length) await store.set(batch);
    return { added, skipped, updated };
  }

  /* ------------------------------------------------------------------ small DOM helpers (page + popup) */

  function download(filename, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type: type || 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  /** Opens the file chooser (must be called from a click handler) and resolves with the file's text. */
  function pickFile() {
    return new Promise((resolve, reject) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.style.display = 'none';
      input.addEventListener('change', () => {
        const f = input.files && input.files[0];
        input.remove();
        if (!f) return reject(new Error('cancelled'));
        if (f.size > 20 * 1024 * 1024) return reject(new Error('invalid'));
        f.text().then(resolve, reject);
      });
      document.body.appendChild(input);
      input.click();
    });
  }

  const matches = (e, q) => !q || (e.title + ' ' + (e.desc || '') + ' ' + e.host).toLowerCase().includes(q.toLowerCase());

  /** Fill `container` (a <ul>) with the bookmark rows. opts: { t, onRemove(entry), newTab, extra(entry) → one more control } */
  function renderList(container, entries, opts) {
    container.replaceChildren();
    for (const e of entries) {
      const li = document.createElement('li');
      li.className = 'wf-bm-item';

      const a = document.createElement('a');
      a.className = 'wf-bm-link';
      a.href = urlFor(e);
      if (opts.newTab) { a.target = '_blank'; a.rel = 'noopener'; }

      const th = document.createElement('div');
      th.className = 'wf-bm-th';
      if (e.thumb) th.style.backgroundImage = 'url("' + e.thumb.replace(/"/g, '%22') + '")';
      else th.textContent = Array.from(e.title)[0] || ''; // no lead image: show the initial instead of an empty box

      const text = document.createElement('div');
      text.className = 'wf-bm-text';
      const b = document.createElement('b');
      b.textContent = e.title;
      b.dir = 'auto';
      const d = document.createElement('span');
      d.textContent = e.desc;
      d.dir = 'auto';
      text.append(b, d);

      const badge = document.createElement('small');
      badge.className = 'wf-bm-lang';
      badge.textContent = e.host.split('.')[0];

      a.append(th, text, badge);

      const rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'wf-bm-rm';
      rm.textContent = '×';
      rm.title = opts.t('bmRemove');
      rm.setAttribute('aria-label', opts.t('bmRemove') + ': ' + e.title);
      rm.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); opts.onRemove(e); });

      li.append(a, ...(opts.extra ? [opts.extra(e)] : []), rm);
      container.append(li);
    }
  }

  global.WF = global.WF || {};
  global.WF.bookmarks = { LATER, idFor, idOf, urlFor, toEntry, list, has, add, remove, setList, onList, collectionsOf, allCollections, setCollections, setDone, queue, reorder, move, onChange, exportJSON, importJSON, download, pickFile, matches, renderList };
})(typeof globalThis !== 'undefined' ? globalThis : window);
