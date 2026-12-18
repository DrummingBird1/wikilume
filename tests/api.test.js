// Run with: node --test tests/*.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
require('../extension/src/api.js');
const { create, retryAfterMs } = globalThis.WF.api;

const U = (n) => 'https://en.wikipedia.org/w/api.php?n=' + n;
const answer = (body, status = 200, headers = {}) => ({ ok: status < 400, status, headers: { get: (k) => headers[k] ?? null }, json: async () => body });
const tick = () => new Promise((r) => setTimeout(r, 0));

function rig(handler, over = {}) {
  const calls = [];
  const clock = { t: 1e6 };
  const api = create({ fetch: (url, o) => { calls.push({ url, o }); return Promise.resolve(handler(url, o, calls.length)); }, now: () => clock.t, version: '9.9', ...over });
  return { api, calls, clock };
}

test('every request says who is asking', async () => {
  const { api, calls } = rig(() => answer({ a: 1 }));
  assert.deepEqual(await api.get(U(1)), { a: 1 });
  assert.match(calls[0].o.headers['Api-User-Agent'], /^WikiLume\/9\.9 \(https:\/\/github\.com\//);
});

test('only Wikipedia and Wikidata are reachable', async () => {
  const { api, calls } = rig(() => answer({}));
  for (const u of ['https://example.org/x', 'http://en.wikipedia.org/x', 'https://en.wikipedia.org.evil.com/x']) await assert.rejects(api.get(u), { code: 'blocked' });
  assert.equal(calls.length, 0);
});

test('answers are remembered, failures are not', async () => {
  let ok = false;
  const { api, calls } = rig(() => (ok ? answer({ v: 2 }) : answer({}, 500)));
  await assert.rejects(api.get(U(1)), { code: 'http', status: 500 });
  ok = true;
  assert.deepEqual(await api.get(U(1)), { v: 2 });
  assert.deepEqual(await api.get(U(1)), { v: 2 });
  assert.equal(calls.length, 2);
});

test('identical requests share one fetch and at most three run at once', async () => {
  let open = [];
  const { api, calls } = rig(() => new Promise((r) => open.push(() => r(answer({})))));
  const all = [U(1), U(1), U(2), U(3), U(4), U(5)].map((u) => api.get(u));
  await tick();
  assert.equal(calls.length, 3);
  while (open.length) { open.splice(0).forEach((f) => f()); await tick(); await tick(); }
  await Promise.all(all);
  assert.equal(calls.length, 5);
});

test('a 429 keeps the client quiet for as long as it asks', async () => {
  let busy = true;
  const { api, calls, clock } = rig(() => (busy ? answer({}, 429, { 'retry-after': '20' }) : answer({ ok: 1 })));
  await assert.rejects(api.get(U(1)), { code: 'http', status: 429 });
  busy = false;
  await assert.rejects(api.get(U(2)), { code: 'quiet' });
  assert.equal(calls.length, 1);
  clock.t += 20001;
  assert.deepEqual(await api.get(U(2)), { ok: 1 });
});

test('aborting: one of two callers leaves the other alone, the last one cancels', async () => {
  const { api, calls } = rig((u, o) => new Promise((res, rej) => { o.signal.addEventListener('abort', () => rej(new Error('x'))); setTimeout(() => res(answer({ n: 1 })), 20); }));
  const a = new AbortController();
  const p1 = api.get(U(1), { signal: a.signal });
  const p2 = api.get(U(1));
  a.abort();
  await assert.rejects(p1, { code: 'aborted' });
  assert.deepEqual(await p2, { n: 1 });
  const b = new AbortController();
  const p3 = api.get(U(2), { signal: b.signal });
  await tick();
  b.abort();
  await assert.rejects(p3, { code: 'aborted' });
  assert.equal(calls[1].o.signal.aborted, true);
});

test('asking again for an address that was just cancelled starts a new request', async () => {
  const { api, calls } = rig((u, o) => new Promise((res, rej) => { o.signal.addEventListener('abort', () => rej(new Error('x'))); setTimeout(() => res(answer({ n: 2 })), 10); }));
  const a = new AbortController();
  const first = api.get(U(1), { signal: a.signal });
  await tick();
  a.abort();
  const again = api.get(U(1), { signal: new AbortController().signal });
  await assert.rejects(first, { code: 'aborted' });
  assert.deepEqual(await again, { n: 2 });
  assert.equal(calls.length, 2);
});

test('requests carry no cookies', async () => {
  let seen = null;
  const { api } = rig((u, o) => { seen = o; return answer({}); });
  await api.get(U(9));
  assert.equal(seen.credentials, 'omit');
});

test('the memory is bounded and drops the least recently used answer', async () => {
  const { api, calls } = rig((u) => answer({ u }), { size: 2 });
  await api.get(U(1)); await api.get(U(2)); await api.get(U(1)); await api.get(U(3));
  await api.get(U(1));
  assert.equal(calls.length, 3);
  await api.get(U(2));
  assert.equal(calls.length, 4);
});

test('retryAfterMs reads seconds and dates, within bounds', () => {
  assert.equal(retryAfterMs('30', 0), 30000);
  assert.equal(retryAfterMs(new Date(60000).toUTCString(), 0), 60000);
  assert.equal(retryAfterMs(null, 0), 5000);
  assert.equal(retryAfterMs('999999', 0), 600000);
  assert.equal(retryAfterMs('0', 0), 1000);
});
