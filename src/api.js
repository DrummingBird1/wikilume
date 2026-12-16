/* WikiLume – the one door to Wikimedia's APIs.
   Identifies the extension as Wikimedia's User-Agent policy asks (Api-User-Agent), keeps at most three requests in flight, remembers
   answers (never failures), joins identical requests, and stays quiet for as long as a 429 or 503 answer asks.
   create() takes its dependencies so that the behaviour is unit-tested without a network (test/api.test.js). */
(function (global) {
  'use strict';

  const ALLOWED = /^https:\/\/([a-z0-9-]+\.wikipedia\.org|www\.wikidata\.org)\//;

  /** Seconds or an HTTP date → milliseconds to wait, between 1 second and 10 minutes. */
  function retryAfterMs(value, now) {
    const n = Number(value);
    const ms = value && Number.isFinite(n) ? n * 1000 : Date.parse(value || '') - now;
    return Math.min(600000, Math.max(1000, Number.isFinite(ms) ? ms : 5000));
  }

  function create({ fetch, now, version, max = 3, size = 200 }) {
    const cache = new Map(); // url → JSON, least recently used first
    const inflight = new Map(); // url → { promise, users, abort }
    const queue = [];
    const quietUntil = new Map(); // host → timestamp
    let running = 0;

    const fail = (code, status) => Object.assign(new Error('api ' + code), { code, status });

    function pump() {
      while (running < max && queue.length) {
        const job = queue.shift();
        if (job.signal.aborted) { job.reject(fail('aborted')); continue; }
        running++;
        job.start().then(job.resolve, job.reject).finally(() => { running--; pump(); });
      }
    }

    async function request(url, signal) {
      const host = new URL(url).host;
      if ((quietUntil.get(host) || 0) > now()) throw fail('quiet', 429);
      let r;
      try {
        // no cookies: these are public data, so Wikimedia need not be told which account is reading
        r = await fetch(url, { signal, credentials: 'omit', headers: { accept: 'application/json', 'Api-User-Agent': 'WikiLume/' + version + ' (https://github.com/DrummingBird1/wikilume)' } });
      } catch (e) {
        throw fail(signal.aborted ? 'aborted' : 'network');
      }
      if (r.status === 429 || r.status === 503) quietUntil.set(host, now() + retryAfterMs(r.headers.get('retry-after'), now()));
      if (!r.ok) throw fail('http', r.status);
      const json = await r.json();
      cache.delete(url);
      cache.set(url, json);
      if (cache.size > size) cache.delete(cache.keys().next().value);
      return json;
    }

    /** JSON from `url`, or a rejection with .code: 'aborted' | 'network' | 'http' | 'quiet' | 'blocked'. */
    function get(url, opts) {
      const signal = opts && opts.signal;
      if (!(create.allow || ALLOWED).test(url)) return Promise.reject(fail('blocked'));
      if (signal && signal.aborted) return Promise.reject(fail('aborted'));
      if (cache.has(url)) {
        const hit = cache.get(url);
        cache.delete(url);
        cache.set(url, hit);
        return Promise.resolve(hit);
      }
      let job = inflight.get(url);
      if (!job) {
        const ctl = new AbortController();
        job = { users: 0, abort: () => ctl.abort() };
        job.promise = new Promise((resolve, reject) => {
          queue.push({ signal: ctl.signal, start: () => request(url, ctl.signal), resolve, reject });
        }).finally(() => inflight.get(url) === job && inflight.delete(url));
        job.promise.catch(() => {}); // every caller handles its own copy
        inflight.set(url, job);
        pump();
      }
      job.users++;
      if (!signal) return job.promise;
      // one caller leaving only cancels the request when nobody else waits for it
      return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => {
          if (--job.users === 0) {
            if (inflight.get(url) === job) inflight.delete(url); // the same address asked for again starts afresh
            job.abort();
          }
          reject(fail('aborted'));
        }, { once: true });
        job.promise.then(resolve, reject);
      });
    }

    return { get };
  }

  global.WF = global.WF || {};
  let version = '0';
  try {
    version = global.chrome.runtime.getManifest().version;
    // the end-to-end tests run the extension on a local mock site
    if (/^http:\/\/127\.0\.0\.1[:/]/.test(location.href)) create.allow = /^(https:\/\/([a-z0-9-]+\.wikipedia\.org|www\.wikidata\.org)|http:\/\/127\.0\.0\.1:\d+)\//;
  } catch (e) {
    /* unit tests, plain pages */
  }
  global.WF.api = Object.assign(create({ fetch: (...a) => global.fetch(...a), now: () => Date.now(), version }), { create, retryAfterMs });
})(typeof globalThis !== 'undefined' ? globalThis : window);
