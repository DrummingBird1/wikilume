/* WikiLume – reading stats and a daily goal, only in this browser.
   Storage: one chrome.storage.local key per day ("stat:YYYY-MM-DD", the reader's own calendar day) holding { ms, a: [article ids] }:
   the time spent reading and which articles were read that day. Days older than KEEP_DAYS are dropped. Nothing else is kept and nothing
   is sent anywhere. The reader can switch it off (setting "stats") and clear it in the library. Pure parts: test/stats.test.js. */
(function (global) {
  'use strict';

  const PREFIX = 'stat:';
  const KEEP_DAYS = 400; // a full calendar year back, for the yearly summary
  const MAX_ARTICLES = 300; // per day
  const MIN_DAY_MS = 60 * 1000; // a day counts for the streak from one minute of reading
  const GOALS = [0, 10, 15, 20, 30, 45, 60]; // minutes a day; 0 = no goal

  const hasChrome = !!(global.chrome && chrome.storage && chrome.storage.local);
  const mem = new Map();
  const listeners = new Set();
  const emit = () => listeners.forEach((fn) => { try { fn(); } catch (e) { /* ignore */ } });
  const store = hasChrome
    ? {
        async all() {
          const all = await chrome.storage.local.get(null);
          return Object.keys(all).filter((k) => k.startsWith(PREFIX)).map((k) => [k, all[k]]);
        },
        async get(id) { return (await chrome.storage.local.get(id))[id]; },
        async set(obj) { await chrome.storage.local.set(obj); },
        async remove(keys) { await chrome.storage.local.remove(keys); },
      }
    : {
        async all() { return Array.from(mem.entries()); },
        async get(id) { return mem.get(id); },
        async set(obj) { for (const k in obj) mem.set(k, obj[k]); emit(); },
        async remove(keys) { [].concat(keys).forEach((k) => mem.delete(k)); emit(); },
      };

  function onChange(fn) {
    listeners.add(fn);
    if (hasChrome && listeners.size === 1) {
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && Object.keys(changes).some((k) => k.startsWith(PREFIX))) emit();
      });
    }
    return () => listeners.delete(fn);
  }

  const pad = (n) => String(n).padStart(2, '0');
  /** The reader's calendar day of a date, as "YYYY-MM-DD". */
  const dayKey = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  /** Noon of a day key, so adding days never trips over a change to or from summer time. */
  const dateOf = (k) => new Date(Number(k.slice(0, 4)), Number(k.slice(5, 7)) - 1, Number(k.slice(8, 10)), 12);
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);

  /** A stored day, cleaned (storage and backups are untrusted). */
  function cleanDay(v) {
    const ms = Number(v && v.ms);
    const a = Array.isArray(v && v.a) ? Array.from(new Set(v.a.filter((x) => typeof x === 'string' && x.length <= 300))).slice(0, MAX_ARTICLES) : [];
    return { ms: Number.isFinite(ms) && ms > 0 ? Math.min(ms, 864e5) : 0, a };
  }

  /** A day with `ms` more reading, and the article among those read when given. */
  function addTo(day, ms, article) {
    const d = cleanDay(day);
    d.ms = Math.min(864e5, d.ms + Math.max(0, ms || 0));
    if (article && !d.a.includes(article) && d.a.length < MAX_ARTICLES) d.a.push(article);
    return d;
  }

  /** The first day (Monday) of the week a date is in. */
  function weekStart(d) {
    return addDays(d, -((d.getDay() + 6) % 7));
  }

  /**
   * days: { "YYYY-MM-DD": { ms, a } }. Everything the stats page shows, for the day `now` falls on.
   * { today: { ms, articles }, week: { ms, articles }, weeks: [{ start, ms, articles }] (the last 8, oldest first),
   *   streak, best, year: { ms, articles, days } }
   */
  function summarize(days, now, goalMin) {
    const get = (k) => (days[k] ? cleanDay(days[k]) : { ms: 0, a: [] });
    const todayK = dayKey(now);
    const span = (from, n) => {
      const ids = new Set();
      let ms = 0;
      for (let i = 0; i < n; i++) {
        const d = get(dayKey(addDays(from, i)));
        ms += d.ms;
        d.a.forEach((x) => ids.add(x));
      }
      return { ms, articles: ids.size };
    };
    const ws = weekStart(now);
    const weeks = [];
    for (let w = 7; w >= 0; w--) {
      const start = addDays(ws, -7 * w);
      weeks.push(Object.assign({ start: dayKey(start) }, span(start, 7)));
    }
    // streak: days in a row with a minute of reading, up to today (or up to yesterday while today has none yet)
    const counts = (k) => get(k).ms >= MIN_DAY_MS;
    let streak = 0;
    let d = counts(todayK) ? now : addDays(now, -1);
    while (counts(dayKey(d))) {
      streak++;
      d = addDays(d, -1);
    }
    let best = 0;
    let run = 0;
    let prev = null;
    for (const k of Object.keys(days).filter((x) => /^\d{4}-\d\d-\d\d$/.test(x) && counts(x)).sort()) {
      run = prev && dayKey(addDays(dateOf(prev), 1)) === k ? run + 1 : 1;
      best = Math.max(best, run);
      prev = k;
    }
    const y = String(now.getFullYear());
    const yearIds = new Set();
    let yearMs = 0;
    let yearDays = 0;
    for (const k of Object.keys(days)) {
      if (!k.startsWith(y + '-')) continue;
      const v = get(k);
      yearMs += v.ms;
      if (v.ms >= MIN_DAY_MS) yearDays++;
      v.a.forEach((x) => yearIds.add(x));
    }
    const today = get(todayK);
    const goal = GOALS.includes(goalMin) ? goalMin : 0;
    return {
      today: { ms: today.ms, articles: today.a.length },
      goal: goal ? { min: goal, pct: Math.min(100, Math.round((today.ms / (goal * 60000)) * 100)) } : null,
      week: span(ws, 7),
      weeks,
      streak,
      best: Math.max(best, streak),
      year: { ms: yearMs, articles: yearIds.size, days: yearDays },
    };
  }

  /** Day keys to delete: older than KEEP_DAYS before `now`. */
  function tooOld(keys, now) {
    const limit = dayKey(addDays(now, -KEEP_DAYS));
    return keys.filter((k) => k.slice(PREFIX.length) < limit);
  }

  /* ------------------------------------------------------------------ storage */

  /** Add reading time for today. Called by the reader every few seconds of active reading, at most every half minute. */
  async function add(ms, article, now) {
    const k = PREFIX + dayKey(now || new Date());
    const before = await store.get(k);
    await store.set({ [k]: addTo(before, ms, article) });
    if (before === undefined) {
      const drop = tooOld((await store.all()).map(([id]) => id), now || new Date());
      if (drop.length) await store.remove(drop);
    }
  }

  async function all() {
    const out = {};
    for (const [k, v] of await store.all()) out[k.slice(PREFIX.length)] = cleanDay(v);
    return out;
  }

  /** Days from a backup: for each day the record with more reading time wins. */
  async function merge(days) {
    const have = await all();
    const batch = {};
    for (const k of Object.keys(days).slice(0, 2000)) {
      if (!/^\d{4}-\d\d-\d\d$/.test(k) || k > dayKey(addDays(new Date(), 1))) continue; // a day in the future would never age out
      const d = cleanDay(days[k]);
      if (d.ms > ((have[k] && have[k].ms) || 0)) batch[PREFIX + k] = d;
    }
    if (Object.keys(batch).length) await store.set(batch);
  }

  async function clear() {
    const ids = (await store.all()).map(([k]) => k);
    if (ids.length) await store.remove(ids);
  }

  global.WF = global.WF || {};
  global.WF.stats = { GOALS, MIN_DAY_MS, KEEP_DAYS, dayKey, addTo, weekStart, summarize, tooOld, add, all, merge, clear, onChange };
})(typeof globalThis !== 'undefined' ? globalThis : window);
