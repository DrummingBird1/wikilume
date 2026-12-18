/* WikiLume – dated facts about the article's subject from Wikidata (born, died, founded…).
   Wikidata is a Wikimedia project; the anonymous action API allows cross-origin reads with origin=*, so no host permission is needed.
   Pure functions only (see test/wikidata.test.js); the content script does the fetch and merges the result into the timeline. */
(function (global) {
  'use strict';

  // property id → i18n key of its label. A small fixed list on purpose: no extra label lookups, every label is translated by us.
  const PROPS = {
    P569: 'wdBorn',
    P570: 'wdDied',
    P571: 'wdFounded',
    P576: 'wdDissolved',
    P577: 'wdPublished',
    P580: 'wdStarted',
    P582: 'wdEnded',
    P585: 'wdEvent',
  };
  const QID_RE = /^Q[1-9]\d{0,11}$/;

  const isQid = (q) => QID_RE.test(String(q || ''));

  function entityUrl(qid) {
    if (!isQid(qid)) return null;
    const q = new URLSearchParams({ action: 'wbgetentities', format: 'json', origin: '*', props: 'claims', ids: qid });
    return 'https://www.wikidata.org/w/api.php?' + q.toString();
  }

  /** Wikidata time value ("+1815-12-10T00:00:00Z", precision 11 = day, 9 = year, 8 = decade) → { year, kind } like timeline.findYear, or
      null for anything vaguer. Years before the common era are negative ("-0044" is 44 BCE). */
  function dateOf(value) {
    const p = value && Number(value.precision);
    const m = value && typeof value.time === 'string' && value.time.match(/^([+-])0*(\d+)-/);
    if (!m || !(p >= 8)) return null;
    const year = Number(m[2]) * (m[1] === '-' ? -1 : 1);
    if (!year || year > 2099 || (p === 8 && year < 0)) return null;
    return p === 8 ? { year: Math.floor(year / 10) * 10, kind: 'decade' } : { year, kind: year < 0 ? 'bce' : 'year' };
  }

  /** wbgetentities JSON → [{ year, kind, label (i18n key), source: 'wikidata' }] sorted by year. Each fact is told once: when editors
      recorded several values for a property, the one they prefer counts, otherwise the most precise. */
  function parseEntity(json, qid) {
    const ent = json && json.entities && json.entities[qid];
    const claims = ent && ent.claims;
    if (!claims) return [];
    const out = [];
    for (const prop of Object.keys(PROPS)) {
      const dated = (claims[prop] || [])
        .filter((c) => c.rank !== 'deprecated' && c.mainsnak && c.mainsnak.snaktype === 'value' && c.mainsnak.datavalue)
        .map((c) => ({ date: dateOf(c.mainsnak.datavalue.value), weight: (c.rank === 'preferred' ? 100 : 0) + Number(c.mainsnak.datavalue.value.precision) }))
        .filter((x) => x.date);
      if (!dated.length) continue;
      const { date } = dated.reduce((a, b) => (b.weight > a.weight ? b : a));
      out.push(Object.assign({ label: PROPS[prop], source: 'wikidata' }, date));
    }
    return out.sort((a, b) => a.year - b.year);
  }

  /** Merge Wikidata facts into the text events, keeping chronological order (Wikidata first within the same year). */
  function mergeEvents(textEvents, wdEvents) {
    return (wdEvents || []).concat(textEvents || []).sort((a, b) => a.year - b.year || (a.source === 'wikidata' ? -1 : 0) - (b.source === 'wikidata' ? -1 : 0));
  }

  global.WF = global.WF || {};
  global.WF.wikidata = { PROPS, isQid, entityUrl, dateOf, parseEntity, mergeEvents };
})(typeof globalThis !== 'undefined' ? globalThis : window);
