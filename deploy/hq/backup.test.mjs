// node --test deploy/hq  (CI: ci.yml "HQ Worker tests"). The nightly backup (backup.js), 3 Nov 2026.
// Supabase and KV are stand-ins; nothing real is reached.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FRESH_HOURS, KEEP_SECONDS, MAX_PIECES, PIECE_TRIES, backupStatus, dbWhy, indiaDay, keyDay, oldestKept, oldestStoredDay, readParts, runBackup, streamParts } from './backup.js';
import worker from './worker.js';

const HQ_KEY = 'sb_secret_test_hq_key_never_shown';
const NIGHT = new Date('2026-11-03T21:30:00Z'); // 03:00 on 4 Nov, India

/** A KV namespace in memory, with the options each put was given. */
function fakeKv({ failPut = false } = {}) {
  const data = new Map();
  const opts = new Map();
  return {
    data,
    opts,
    async get(key, type) {
      if (!data.has(key)) return null;
      const v = data.get(key);
      return type === 'json' ? JSON.parse(typeof v === 'string' ? v : new TextDecoder().decode(v)) : v;
    },
    async put(key, value, o) {
      if (failPut) throw new Error('KV down');
      data.delete(key); // so the order of the keys is the order of the last writes
      data.set(key, value);
      opts.set(key, o);
    },
  };
}

/** The gym server, answering hq_backup_snapshot with `body` (a string), in chunks of `chunk` bytes. */
function fakeDb(body, { status = 200, chunk = 7, calls = [] } = {}) {
  return async (url, init) => {
    calls.push({ url, init });
    if (status !== 200) return new Response(body, { status });
    const bytes = new TextEncoder().encode(body);
    const stream = new ReadableStream({
      start(c) {
        for (let i = 0; i < bytes.length; i += chunk) c.enqueue(bytes.slice(i, i + chunk));
        c.close();
      },
    });
    return new Response(stream, { status: 200 });
  };
}

const env = (extra = {}) => ({ SUPABASE_URL: 'https://db.example', SUPABASE_HQ_KEY: HQ_KEY, ...extra });
/** A night on a gym server without migration 0188: the old way, one call. Every test above "R-1229" uses it. */
const NOT_THERE = '{"code":"PGRST202","message":"Could not find the function public.hq_backup_make"}';
const runWhole = (e, { fetchImpl, ...o } = {}) => runBackup(e, { ...o, fetchImpl: async (url, init) => (/hq_backup_make$/.test(url) ? new Response(NOT_THERE, { status: 404 }) : fetchImpl(url, init)) });
const quiet = async (fn) => {
  const was = [console.warn, console.error, console.log];
  console.warn = console.error = console.log = () => {};
  try {
    return await fn();
  } finally {
    [console.warn, console.error, console.log] = was;
  }
};
const join = (kv, day, n) => {
  const chunks = [];
  for (let i = 0; i < n; i++) chunks.push(...kv.data.get(`snap/${day}/part/${i}`));
  return new TextDecoder().decode(new Uint8Array(chunks));
};

test('a night: one call with the HQ key, the copy stored byte for byte, kept 7 days, status written last', async () => {
  const snap = JSON.stringify({ format: 'mettleup-backup-1', counts: { gyms: 1 }, tables: { gyms: [{ name: 'Iron "Temple" ₹' }] } });
  const calls = [];
  const kv = fakeKv();
  const out = await quiet(() => runWhole(env({ BACKUP: kv }), { fetchImpl: fakeDb(snap, { calls }), now: NIGHT }));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://db.example/rest/v1/rpc/hq_backup_snapshot');
  assert.equal(calls[0].init.headers.apikey, HQ_KEY);
  assert.equal(out.ok, true);
  assert.equal(out.day, '2026-11-04');
  assert.equal(join(kv, '2026-11-04', out.parts), snap);
  const meta = JSON.parse(kv.data.get('snap/2026-11-04/meta'));
  assert.equal(meta.bytes, new TextEncoder().encode(snap).length);
  assert.equal(kv.opts.get('snap/2026-11-04/part/0').expirationTtl, KEEP_SECONDS);
  assert.equal(kv.opts.get('snap/2026-11-04/meta').expirationTtl, KEEP_SECONDS);
  assert.equal(KEEP_SECONDS, 7 * 86400); // never past the 7 days the privacy page promises
  assert.deepEqual([...kv.data.keys()].at(-1), 'status');
  const status = JSON.parse(kv.data.get('status'));
  assert.equal(status.ok, true);
  assert.equal(status.lastGoodDay, '2026-11-04');
  assert.equal(JSON.stringify(status).includes(HQ_KEY), false);
});

test('a big copy is split into parts that join back exactly', async () => {
  const body = new TextEncoder().encode(`{"x":"${'a'.repeat(95)}"}`);
  const stream = new ReadableStream({ start(c) { c.enqueue(body.slice(0, 33)); c.enqueue(body.slice(33)); c.close(); } });
  const { parts, total } = await readParts(stream, 40);
  assert.equal(total, body.length);
  assert.deepEqual(parts.map((p) => p.length), [40, 40, body.length - 80]);
  assert.deepEqual(new Uint8Array(parts.flatMap((p) => [...p])), body);
  // An empty answer is one empty part (and is then refused as incomplete).
  assert.equal((await readParts(new Response('').body, 40)).parts.length, 1);
});

test('failures: never throw, keep the last good copy, say why in status', async () => {
  const kv = fakeKv();
  await quiet(() => runWhole(env({ BACKUP: kv }), { fetchImpl: fakeDb('{"format":"mettleup-backup-1","tables":{}}'), now: NIGHT }));
  const good = JSON.parse(kv.data.get('status')).lastGoodAt;
  const cases = [
    [fakeDb('{"code":"PGRST202","message":"not found"}', { status: 404 }), /NOT_READY/],
    [fakeDb('oops', { status: 500 }), /answered 500/],
    [fakeDb('{"format":"mettleup-backup-1","tables":{"gyms":[{'), /incomplete/],
    [async () => { throw new Error('network'); }, /unreachable/],
  ];
  for (const [fetchImpl, why] of cases) {
    const out = await quiet(() => runWhole(env({ BACKUP: kv }), { fetchImpl, now: new Date(NIGHT.getTime() + 86400000) }));
    assert.equal(out.ok, false);
    assert.match(out.error, why);
    const s = JSON.parse(kv.data.get('status'));
    assert.equal(s.ok, false);
    assert.equal(s.lastGoodAt, good);
  }
  assert.equal(kv.data.has('snap/2026-11-05/meta'), false, 'no meta for a failed night');
  // KV itself down: still no throw.
  const down = await quiet(() => runWhole(env({ BACKUP: fakeKv({ failPut: true }) }), { fetchImpl: fakeDb('{"a":1,"b":"cdefghijklmnop"}'), now: NIGHT }));
  assert.equal(down.ok, false);
  // Not set up (no KV namespace yet): nothing is called.
  const calls = [];
  assert.deepEqual(await quiet(() => runWhole(env(), { fetchImpl: fakeDb('{}', { calls }), now: NIGHT })), { ok: false, error: 'NOT_SET_UP' });
  assert.equal(calls.length, 0);
});

// F463 (21 Dec 2026): from 18 Dec every night logged only "gym server answered 500"; the database's reason (the Data
// API's 8 s limit, code 57014) was thrown away. The log and the status now carry the code and the message.
test('F463: a refused copy says the database reason (code and message), never its details', async () => {
  const kv = fakeKv();
  // details first and long (as PostgREST may send them): the reason is still read whole, the details never kept.
  const body = JSON.stringify({ code: '57014', details: `row (Asha, 9800000000) ${'x'.repeat(700)}`, hint: null, message: 'canceling statement due to statement timeout' });
  const logged = [];
  const was = console.error;
  console.error = (...a) => logged.push(a.join(' '));
  let out;
  try {
    out = await runWhole(env({ BACKUP: kv }), { fetchImpl: fakeDb(body, { status: 500 }), now: NIGHT });
  } finally {
    console.error = was;
  }
  assert.equal(out.ok, false);
  assert.equal(out.error, 'gym server answered 500 (57014: canceling statement due to statement timeout)');
  assert.equal(JSON.parse(kv.data.get('status')).error, out.error);
  assert.ok(logged.some((l) => l.includes('[backup] failed:') && l.includes('57014: canceling statement due to statement timeout')), 'the Worker log says why');
  assert.ok(!JSON.stringify([...kv.data.values()]).includes('Asha') && !logged.join(' ').includes('Asha'), 'details (row values) never kept');
});

test('F463: dbWhy reads the Data API answer, a gateway page, or nothing', () => {
  assert.equal(dbWhy('{"code":"54000","message":"total size of jsonb object elements exceeds the maximum of 268435455 bytes","details":null}'), '54000: total size of jsonb object elements exceeds the maximum of 268435455 bytes');
  assert.equal(dbWhy('{"message":"only a message"}'), 'only a message');
  assert.equal(dbWhy('<html><body><h1>502 Bad Gateway</h1>\n<p>upstream</p></body></html>'), '502 Bad Gateway upstream');
  assert.equal(dbWhy('<html><head><title>504 Gateway Time-out</title><style>body{x}</style></head><body>long</body></html>'), '504 Gateway Time-out');
  assert.equal(dbWhy('<html><style>h1{color:red}</style><script>var a=1</script><h1>Error</h1></html>'), 'Error');
  // Cut short or broken JSON: only code and message, never the details (which come first and can hold row values).
  const cut = JSON.stringify({ code: 'XX000', details: `row Asha 9800000000 ${'x'.repeat(600)}`, hint: null, message: 'internal error' }).slice(0, 400);
  assert.equal(dbWhy(cut), 'XX000');
  assert.equal(dbWhy(cut).includes('Asha'), false);
  assert.equal(dbWhy('{"details":"Asha 9800000000","code":"53200","message":"out of memory"'), '53200: out of memory');
  assert.equal(dbWhy('{"details":"Asha'), '');
  assert.equal(dbWhy(''), '');
  assert.equal(dbWhy('x'.repeat(500)).length, 80);
  assert.equal(dbWhy(JSON.stringify({ code: '57014', message: 'a\n  b'.repeat(100) })).length, 160);
});

test('/backup/status: public, only fresh or not and when; no good night on record = an alarm', async () => {
  assert.deepEqual(await (await backupStatus(env(), NIGHT)).json(), { setUp: false, fresh: false });
  const kv = fakeKv();
  assert.equal((await (await backupStatus(env({ BACKUP: kv }), NIGHT)).json()).fresh, false, 'no night on record');
  const later = new Date(NIGHT.getTime() + (FRESH_HOURS + 1) * 3600000);
  await quiet(() => runWhole(env({ BACKUP: kv }), { fetchImpl: fakeDb('{"format":"mettleup-backup-1","tables":{}}'), now: later }));
  const after = await (await backupStatus(env({ BACKUP: kv }), new Date(later.getTime() + 3600000))).json();
  assert.deepEqual(Object.keys(after).sort(), ['fresh', 'how', 'lastGoodAt', 'lastRunOk', 'setUp']);
  assert.equal(after.fresh, true);
  assert.equal(after.lastRunOk, true);
  assert.equal(after.how, 'whole', 'this test server has no pieces: the old way (R-1266)');
  // After a failed night: the same fields, no reason in public.
  const next = new Date(later.getTime() + 24 * 3600000);
  await quiet(() => runWhole(env({ BACKUP: kv }), { fetchImpl: async () => new Response('{"code":"57014","message":"canceling statement"}', { status: 500 }), now: next }));
  const failed = await (await backupStatus(env({ BACKUP: kv }), next)).json();
  assert.deepEqual(Object.keys(failed).sort(), ['fresh', 'how', 'lastGoodAt', 'lastRunOk', 'setUp']);
  assert.equal(failed.lastRunOk, false);
  assert.equal(failed.lastGoodAt, after.lastGoodAt, 'the last good copy stays');
  // Through the Worker, signed out, with the strict headers.
  const res = await worker.fetch(new Request('https://hq.mettleup.fit/backup/status'), env({ BACKUP: kv }), {});
  assert.equal(res.status, 200);
  assert.match(res.headers.get('Content-Security-Policy'), /default-src 'self'/);
  assert.equal(typeof (await res.json()).fresh, 'boolean');
});

test('/backup/status says the same with and without the entry of the outage alarm in the same store (R-1228)', async () => {
  const kv = fakeKv();
  await quiet(() => runWhole(env({ BACKUP: kv }), { fetchImpl: fakeDb('{"format":"mettleup-backup-1","tables":{}}'), now: NIGHT }));
  const ask = async () => (await backupStatus(env({ BACKUP: kv }), NIGHT)).json();
  const before = await ask();
  assert.equal(before.fresh, true);
  const entry = JSON.stringify({ parts: { app: { since: NIGHT.toISOString(), bad: 2 } } });
  await kv.put('alarm/outage', entry);
  assert.deepEqual(await ask(), before);
  assert.equal(await kv.get('alarm/outage'), entry, 'the look leaves the entry alone');
});

test('F566: a public look never writes the note: when it cannot be read for a moment, the last good night stays on record', async () => {
  const kv = fakeKv();
  await quiet(() => runWhole(env({ BACKUP: kv }), { fetchImpl: fakeDb('{"format":"mettleup-backup-1","tables":{}}'), now: NIGHT }));
  const before = await kv.get('status');
  const real = kv.get;
  let writes = 0;
  const put = kv.put;
  kv.put = async (...a) => { writes += 1; return put.call(kv, ...a); };
  kv.get = async () => { throw new Error('KV down'); };
  const res = await quiet(() => backupStatus(env({ BACKUP: kv }), NIGHT));
  assert.equal(res.status, 503);
  assert.equal((await res.json()).fresh, false);
  kv.get = async (k, ...a) => (k === 'status' ? null : real.call(kv, k, ...a)); // KV says "nothing here" by mistake
  assert.equal((await (await backupStatus(env({ BACKUP: kv }), NIGHT)).json()).fresh, false);
  kv.get = real;
  assert.equal(writes, 0);
  assert.equal(await kv.get('status'), before);
});

test('F566: the night cannot read its note: it does not write "started" over it', async () => {
  const kv = fakeKv();
  await quiet(() => runWhole(env({ BACKUP: kv }), { fetchImpl: fakeDb('{"format":"mettleup-backup-1","tables":{}}'), now: NIGHT }));
  const real = kv.get;
  const put = kv.put;
  const notes = [];
  kv.get = async (k, ...a) => { if (k === 'status') throw new Error('KV down'); return real.call(kv, k, ...a); };
  kv.put = async (k, v, ...a) => { if (k === 'status') notes.push(JSON.parse(v)); return put.call(kv, k, v, ...a); };
  await quiet(() => runWhole(env({ BACKUP: kv }), { fetchImpl: fakeDb('{"format":"mettleup-backup-1","tables":{}}'), now: new Date(NIGHT.getTime() + 24 * 3600000) }));
  assert.equal(notes.length, 1, 'only the result at the end');
  assert.equal(notes[0].ok, true);
});

test('the Cron Trigger at 03:00 runs the backup first, then the clean-up', async () => {
  const order = [];
  const fetchImpl = async (url) => {
    order.push(url.split('/rpc/')[1]);
    if (url.endsWith('hq_backup_make')) return new Response(NOT_THERE, { status: 404 });
    if (url.endsWith('hq_backup_snapshot')) return new Response('{"format":"mettleup-backup-1","tables":{}}');
    return new Response('{"ok":true}');
  };
  const realFetch = globalThis.fetch;
  globalThis.fetch = fetchImpl;
  try {
    const waits = [];
    await worker.scheduled({ cron: '30 21 * * *' }, env({ BACKUP: fakeKv(), HQ_ALLOWED_EMAIL: 'o@example.com' }), { waitUntil: (p) => waits.push(p) });
    await quiet(() => Promise.all(waits));
  } finally {
    globalThis.fetch = realFetch;
  }
  assert.deepEqual(order, ['hq_backup_make', 'hq_backup_snapshot', 'hq_nightly_cleanup', 'hq_purge_qa_gyms', 'hq_ai_purge_old', 'hq_door_punch_purge', 'hq_keep_rules_run', 'hq_plan_changes_due']); // then old AI requests (R-477), then old door punches (R-631 D7), then the plan changes that are due (R-1221), also without BILLING
  assert.equal(indiaDay(new Date('2026-11-03T18:29:00Z')), '2026-11-03');
  assert.equal(indiaDay(new Date('2026-11-03T18:31:00Z')), '2026-11-04');
});

// ---------------------------------------------------------------- R-844 (9 Dec 2026)
const R2_ENV = { BACKUP_R2_ACCOUNT: 'acc2', BACKUP_R2_BUCKET: 'mettleup-backups', BACKUP_R2_KEY_ID: 'KID', BACKUP_R2_SECRET: 'SEC' };

/** The gym server AND the second account's R2, in memory. `failPutAt`: the n-th R2 PUT (0-based) is refused. */
function fakeWorld(snapBody, { r2 = new Map(), failPutAt = -1, chunk = 5, log = [], time = { now: 0 }, putMs = 0, dbMs = 0 } = {}) {
  let puts = 0;
  const db = fakeDb(snapBody, { chunk });
  const fetchImpl = async (url, init) => {
    if (url.includes('/rpc/')) {
      log.push('db');
      time.now += dbMs;
      return db(url, init);
    }
    const u = new URL(url);
    const key = decodeURIComponent(u.pathname.split('/').slice(2).join('/'));
    if (init.method === 'PUT') {
      if (puts++ === failPutAt) return new Response('<Error><Code>InternalError</Code></Error>', { status: 500 });
      const body = typeof init.body === 'string' ? new TextEncoder().encode(init.body) : new Uint8Array(init.body);
      r2.set(key, body);
      time.now += putMs;
      log.push(`put ${key}`);
      return new Response('', { status: 200 });
    }
    if (init.method === 'DELETE') {
      r2.delete(key);
      log.push(`del ${key}`);
      return new Response(null, { status: 204 });
    }
    if (init.method === 'GET' && u.searchParams.get('list-type') === '2') {
      const pre = u.searchParams.get('prefix');
      const keys = [...r2.keys()].filter((k) => k.startsWith(pre));
      return new Response(`<ListBucketResult><IsTruncated>false</IsTruncated>${keys.map((k) => `<Contents><Key>${k}</Key></Contents>`).join('')}</ListBucketResult>`);
    }
    return new Response('', { status: 404 });
  };
  return { fetchImpl, r2, log };
}

/** A D1 database in memory: { table: rows }. `fail`: every read throws. */
function fakeD1(tables, { fail = false } = {}) {
  const db = {
    batches: 0,
    prepare(sql) {
      return {
        sql,
        async all() {
          if (fail) throw new Error('D1 down');
          if (/sqlite_master/.test(sql)) return { results: Object.keys(tables).map((name) => ({ name })) };
          const name = /FROM "([^"]+)"/.exec(sql)[1];
          return { results: tables[name] };
        },
      };
    },
    async batch(list) {
      if (fail) throw new Error('D1 down');
      db.batches++;
      return Promise.all(list.map((q) => q.all()));
    },
  };
  return db;
}

test('streamParts hands each part over as soon as it fills, before the rest of the answer arrives', async () => {
  const seen = [];
  let sent = 0;
  const body = new TextEncoder().encode(`{"x":"${'b'.repeat(60)}"}`);
  const stream = new ReadableStream({
    pull(c) {
      if (sent >= body.length) return c.close();
      c.enqueue(body.slice(sent, sent + 10));
      sent += 10;
    },
  });
  const out = await streamParts(stream, 25, async (bytes, i) => {
    seen.push({ i, len: bytes.length, sentWhenPut: sent });
  });
  assert.equal(out.total, body.length);
  assert.equal(out.last, '}');
  assert.deepEqual(seen.map((s) => s.len), [25, 25, body.length - 50]);
  assert.ok(seen[0].sentWhenPut < body.length, 'part 0 was stored before the answer finished');
});

test('R2 on: the copy goes to the second account part by part, meta last, web copy beside it; KV keeps only the status', async () => {
  const snap = JSON.stringify({ format: 'mettleup-backup-1', counts: { gyms: 1 }, tables: { gyms: [{ name: 'Iron ₹ Temple', pad: 'z'.repeat(80) }] } });
  // The database takes 450 ms; each upload 300 ms. Read time = 450: uploads are not the database's time (G2).
  const time = { now: 1000 };
  const world = fakeWorld(snap, { time, putMs: 300, dbMs: 450 });
  const kv = fakeKv();
  const web = fakeD1({ billing_payments: [{ id: 'p1', amount: 999 }], leads: [{ id: 1 }, { id: 2 }] });
  const out = await quiet(() => runWhole(env({ BACKUP: kv, WEB: web, ...R2_ENV }), { fetchImpl: world.fetchImpl, now: NIGHT, partBytes: 40, clock: () => time.now }));
  assert.equal(out.ok, true);
  assert.equal(out.store, 'r2');
  const snapKeys = world.log.filter((l) => l.startsWith('put snap/'));
  assert.equal(snapKeys.at(-1), 'put snap/2026-11-04/meta', 'meta written last');
  assert.ok(snapKeys.length >= 4, 'several parts');
  const parts = [...world.r2.keys()].filter((k) => k.includes('/part/')).sort((a, b) => Number(a.split('/').pop()) - Number(b.split('/').pop()));
  const joined = new TextDecoder().decode(new Uint8Array(parts.flatMap((k) => [...world.r2.get(k)])));
  assert.equal(joined, snap);
  const webCopy = JSON.parse(new TextDecoder().decode(world.r2.get('web/2026-11-04.json')));
  assert.equal(webCopy.format, 'mettleup-web-1');
  assert.deepEqual(webCopy.counts, { billing_payments: 1, leads: 2 });
  assert.deepEqual([...kv.data.keys()], ['status'], 'no copy left in KV');
  const status = JSON.parse(kv.data.get('status'));
  assert.equal(status.store, 'r2');
  assert.equal(status.readMs, 450);
  assert.deepEqual(status.web, { ok: true, bytes: world.r2.get('web/2026-11-04.json').length, tables: 2, rows: 3 });
  assert.equal(status.oldestDay, '2026-11-04');
  assert.ok(!JSON.stringify(status).includes('SEC') && !JSON.stringify(status).includes('Iron'), 'no secret, no gym data in status');
});

test('R2 refuses part 2: no meta, the night fails, the last good copy is still named', async () => {
  const snap = JSON.stringify({ format: 'mettleup-backup-1', counts: {}, tables: { t: ['x'.repeat(200)] } });
  const kv = fakeKv();
  kv.data.set('status', JSON.stringify({ ok: true, lastGoodAt: '2026-11-03T21:30:00.000Z', lastGoodDay: '2026-11-04', bytes: 10 }));
  const world = fakeWorld(snap, { failPutAt: 2 });
  const out = await quiet(() => runWhole(env({ BACKUP: kv, ...R2_ENV }), { fetchImpl: world.fetchImpl, now: new Date(NIGHT.getTime() + 86400000), partBytes: 40 }));
  assert.equal(out.ok, false);
  assert.match(out.error, /not stored.*R2 answered 500/);
  assert.equal(world.r2.has('snap/2026-11-05/meta'), false);
  const s = JSON.parse(kv.data.get('status'));
  assert.equal(s.ok, false);
  assert.equal(s.lastGoodDay, '2026-11-04');
});

test('R2: the Worker never deletes (the bucket lock and lifecycle do); it records the oldest stored day for HQ', async () => {
  const r2 = new Map();
  const old = ['snap/2026-10-28/meta', 'snap/2026-10-28/part/0', 'web/2026-10-20.json', 'snap/2026-11-01/meta'];
  for (const k of old) r2.set(k, new Uint8Array([1]));
  r2.set('notes/readme', new Uint8Array([1])); // not ours: never read as a day
  const world = fakeWorld('{"format":"mettleup-backup-1","tables":{}}', { r2 });
  const kv = fakeKv();
  await quiet(() => runWhole(env({ BACKUP: kv, ...R2_ENV }), { fetchImpl: world.fetchImpl, now: NIGHT }));
  for (const k of old) assert.ok(r2.has(k), `kept ${k}: deleting is the second account's job`);
  assert.equal(world.log.filter((l) => l.startsWith('del ')).length, 0, 'no delete call at all');
  assert.equal(JSON.parse(kv.data.get('status')).oldestDay, '2026-10-20');
  assert.equal(await oldestStoredDay({ kind: 'kv' }), null);
  assert.equal(oldestKept(NIGHT), '2026-10-29');
  assert.equal(keyDay('web/2026-10-28.json'), '2026-10-28');
  assert.equal(keyDay('status'), null);
});

test('the web copy is read in ONE batch (one moment), and before the gym copy', async () => {
  const kv = fakeKv();
  const order = [];
  const web = fakeD1({ pay_requests: [{ id: 'r1' }], leads: [{ id: 1 }] });
  const batch = web.batch;
  web.batch = async (l) => { order.push('web'); return batch(l); };
  const db = fakeDb('{"format":"mettleup-backup-1","tables":{}}');
  const fetchImpl = async (...a) => { order.push('gym'); return db(...a); };
  const out = await quiet(() => runWhole(env({ BACKUP: kv, WEB: web }), { fetchImpl, now: NIGHT }));
  assert.equal(out.ok, true);
  assert.equal(web.batches, 1);
  assert.deepEqual(order.slice(0, 2), ['web', 'gym']);
});

// R-1224 (F552): the panel's sign-in codes live 10 minutes; their hashes have no place in a copy that is kept 7 days.
test('the web copy leaves out the sign-in codes, never reads them, and names the three tables', async () => {
  const kv = fakeKv();
  const web = fakeD1({ leads: [{ id: 1 }], phone_code_asks: [{ at: 1, phone_key: 'ask-in-no-copy' }], phone_codes: [{ id: 'c1', code_hash: 'code-in-no-copy' }], phone_inbound: [{ id: 'i1', code_hash: 'inbound-in-no-copy' }] });
  const read = [];
  const prepare = web.prepare;
  web.prepare = (sql) => { read.push(sql); return prepare(sql); };
  const out = await quiet(() => runBackup(env({ BACKUP: kv, WEB: web }), { fetchImpl: fakeDb('{"format":"mettleup-backup-1","tables":{}}'), now: NIGHT }));
  assert.equal(out.ok, true);
  const text = new TextDecoder().decode(await new Response(kv.data.get('web/2026-11-04.json')).arrayBuffer());
  const copy = JSON.parse(text);
  assert.equal(copy.format, 'mettleup-web-1', 'the format name stays');
  assert.deepEqual(copy.leftOut, ['phone_code_asks', 'phone_codes', 'phone_inbound']);
  assert.deepEqual(copy.counts, { leads: 1 });
  assert.deepEqual(Object.keys(copy.tables), ['leads']);
  assert.ok(!text.includes('in-no-copy'), 'no hash of a code or of a number that asked for one');
  assert.ok(!read.some((sql) => /FROM "phone_(code|inbound)/.test(sql)), 'the three tables are not even read');
  const status = JSON.parse(kv.data.get('status'));
  assert.equal(status.web.tables, 1);
  assert.equal(status.web.rows, 1);
});

test('R-1196 still works: the nightly backup: with 3,000 emails and 4 million letters, all that HQ keeps, the web copy is made, with all its tables', async () => {
  const kv = fakeKv();
  const mails = Array.from({ length: 3000 }, (_, i) => ({ id: i + 1, at: NIGHT.toISOString(), source: 'email', status: 'mail', ip_hash: `mail:${'a'.repeat(64)}`, device: 'a'.repeat(200), text: '\u{1f600}'.repeat(1334) })); // the biggest letters: 4 bytes each
  const web = fakeD1({ feedback: mails, leads: [{ id: 1 }], pay_requests: [{ id: 'r1' }] });
  const out = await quiet(() => runWhole(env({ BACKUP: kv, WEB: web }), { fetchImpl: fakeDb('{"format":"mettleup-backup-1","tables":{}}'), now: NIGHT }));
  assert.equal(out.ok, true);
  const text = new TextDecoder().decode(await new Response(kv.data.get('web/2026-11-04.json')).arrayBuffer());
  assert.deepEqual(JSON.parse(text).counts, { feedback: 3000, leads: 1, pay_requests: 1 });
  assert.ok(new TextEncoder().encode(text).length < 25 * 1024 * 1024, 'one KV value holds 25 MB');
});

test('a failed night names the failed copy and keeps last night web size', async () => {
  const kv = fakeKv();
  kv.data.set('status', JSON.stringify({ ok: true, web: { ok: true, bytes: 5000 } }));
  await quiet(() => runWhole(env({ BACKUP: kv, WEB: fakeD1({}, { fail: true }) }), { fetchImpl: fakeDb('{"format":"mettleup-backup-1","tables":{}}'), now: NIGHT }));
  const s = JSON.parse(kv.data.get('status'));
  assert.deepEqual(s.failed, ['web']);
  assert.equal(s.web.bytes, 5000);
});

test('the web copy is taken when the gym copy fails, and the gym copy when the web copy fails; both say so', async () => {
  const kv = fakeKv();
  const web = fakeD1({ leads: [{ id: 1 }] });
  const a = await quiet(() => runWhole(env({ BACKUP: kv, WEB: web }), { fetchImpl: fakeDb('oops', { status: 500 }), now: NIGHT }));
  assert.equal(a.ok, false);
  assert.equal(a.web.ok, true);
  assert.ok(kv.data.has('web/2026-11-04.json'), 'web copy stored in KV while R2 is off');
  assert.equal(kv.opts.get('web/2026-11-04.json').expirationTtl, KEEP_SECONDS);
  const kv2 = fakeKv();
  const b = await quiet(() => runWhole(env({ BACKUP: kv2, WEB: fakeD1({}, { fail: true }) }), { fetchImpl: fakeDb('{"format":"mettleup-backup-1","tables":{}}'), now: NIGHT }));
  assert.equal(b.ok, false);
  assert.match(b.error, /web database copy failed/);
  assert.ok(kv2.data.has('snap/2026-11-04/meta'), 'the gym copy is whole');
  assert.equal(JSON.parse(kv2.data.get('status')).lastGoodDay, null, 'a night is good only when both copies are');
});

test('R2 off (any of the four values missing): KV exactly as before, nothing sent to R2', async () => {
  const world = fakeWorld('{"format":"mettleup-backup-1","tables":{}}');
  const kv = fakeKv();
  const out = await quiet(() => runWhole(env({ BACKUP: kv, ...R2_ENV, BACKUP_R2_SECRET: '' }), { fetchImpl: world.fetchImpl, now: NIGHT }));
  assert.equal(out.store, 'kv');
  assert.equal(world.r2.size, 0);
  assert.ok(kv.data.has('snap/2026-11-04/meta'));
});

// ---------------------------------------------------------------- R-1229 (24 Dec 2026): the copy in pieces (0188)
const DOC = JSON.stringify({ format: 'mettleup-backup-2', counts: { gyms: 1 }, tables: { gyms: [{ name: 'Iron "Temple" ₹ आशा', pad: 'z'.repeat(60) }] } });

/**
 * The gym server with 0188, and the store (R2) that refuses to write a key two times, as the live bucket lock does.
 * `on(name, times, init)` may answer a call itself (a Response, or throw); undefined = the normal answer. `cut` = bytes a piece.
 */
function piecesWorld({ doc = DOC, cut = 40, on = () => undefined, failPut = () => false, start = Date.parse('2026-11-03T21:30:00Z') } = {}) {
  const bytes = new TextEncoder().encode(doc);
  const pieces = [];
  for (let i = 0; i < bytes.length; i += cut) pieces.push(bytes.slice(i, i + cut));
  const time = { now: start };
  const calls = [];
  const sleeps = [];
  const times = {};
  const r2 = new Map();
  const answer = () => ({ takenAt: new Date(start + 2000).toISOString(), bytes: bytes.length, dbBytes: 55_000_000, sizes: pieces.map((p) => p.length) });
  const json = (j, status = 200) => new Response(JSON.stringify(j), { status, headers: { 'Content-Type': 'application/json' } });
  const text = (b, status = 200) => new Response(b, { status, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  const fetchImpl = async (url, init) => {
    if (!url.includes('/rpc/')) {
      const u = new URL(url);
      const key = decodeURIComponent(u.pathname.split('/').slice(2).join('/'));
      calls.push(init.method === 'PUT' ? `put ${key}` : 'list');
      if (init.method !== 'PUT') return new Response('<ListBucketResult><IsTruncated>false</IsTruncated></ListBucketResult>');
      if (r2.has(key)) return new Response('<Error><Code>ObjectLocked</Code></Error>', { status: 403 });
      if (failPut(key)) return new Response('<Error><Code>InternalError</Code></Error>', { status: 500 });
      r2.set(key, typeof init.body === 'string' ? new TextEncoder().encode(init.body) : new Uint8Array(init.body));
      return new Response('', { status: 200 });
    }
    const name = url.split('/rpc/')[1];
    calls.push(name);
    times[name] = (times[name] || 0) + 1;
    assert.equal(init.headers.apikey, HQ_KEY);
    const own = await on(name, times[name], init, { answer, json, text, pieces, time });
    if (own) return own;
    if (name === 'hq_backup_make') {
      time.now += 3000;
      return json(answer());
    }
    if (name === 'hq_backup_ready') return json(answer());
    if (name === 'hq_backup_piece') {
      assert.equal(init.headers.Accept, 'text/plain');
      return text(pieces[JSON.parse(init.body).p_n - 1]);
    }
    if (name === 'hq_backup_snapshot') return new Response(doc);
    return new Response(null, { status: 204 });
  };
  const kv = fakeKv();
  const run = (o = {}) => quiet(() => runBackup(env({ BACKUP: kv, ...R2_ENV }), { fetchImpl, now: NIGHT, partBytes: 100, clock: () => time.now, sleep: async (ms) => { sleeps.push(ms); time.now += ms; }, ...o }));
  const status = () => JSON.parse(kv.data.get('status'));
  const stored = () => {
    const meta = JSON.parse(new TextDecoder().decode(r2.get('snap/2026-11-04/meta')));
    const all = [];
    for (let i = 0; i < meta.parts; i++) all.push(...r2.get(`snap/2026-11-04/part/${i}`));
    return new TextDecoder().decode(new Uint8Array(all));
  };
  return { run, calls, sleeps, r2, kv, status, stored, pieces, count: (n) => calls.filter((c) => c === n).length };
}
const reset = async () => { throw new Error('socket closed'); };

test('R-1229: a night in pieces stores the same bytes, meta after the parts, and empties the side table', async () => {
  const w = piecesWorld();
  const out = await w.run();
  assert.equal(out.ok, true);
  assert.ok(w.pieces.length > 3);
  assert.equal(w.stored(), DOC);
  assert.equal(w.count('hq_backup_piece'), w.pieces.length);
  assert.equal(w.count('hq_backup_snapshot'), 0);
  assert.deepEqual(w.calls.filter((c) => /meta|clear|ready/.test(c)), ['hq_backup_ready', 'put snap/2026-11-04/meta', 'hq_backup_clear']);
  assert.ok(w.calls.indexOf('put snap/2026-11-04/part/0') < w.calls.lastIndexOf('hq_backup_piece'), 'a full part is stored before the last piece is read');
  const s = w.status();
  assert.deepEqual([s.ok, s.how, s.pieces, s.makeMs, s.piecesSince, s.why], [true, 'pieces', w.pieces.length, 3000, '2026-11-04', undefined]);
  assert.deepEqual([s.bytes, s.dbBytes], [new TextEncoder().encode(DOC).length, 55_000_000]);
});

test('R-1229: without 0188 the night takes the old way at once: no waiting, no clear; the status says why', async () => {
  const w = piecesWorld({ on: (n) => (n === 'hq_backup_make' ? new Response(NOT_THERE, { status: 404 }) : undefined) });
  assert.equal((await w.run()).ok, true);
  assert.equal(w.stored(), DOC);
  assert.deepEqual([w.sleeps, w.count('hq_backup_clear'), w.count('hq_backup_ready')], [[], 0, 0]);
  assert.deepEqual([w.status().how, w.status().why, w.status().piecesSince], ['whole', 'migration 0188 not applied', null]);
});

test('R-1229: the database refuses (time limit, no room): the old way at once, and the status says why', async () => {
  for (const [body, why] of [['{"code":"57014","message":"canceling statement due to statement timeout"}', /57014/], ['{"code":"P0001","message":"NO_ROOM: database 300 MB, last copy 90 MB"}', /NO_ROOM/]]) {
    const w = piecesWorld({ on: (n) => (n === 'hq_backup_make' ? new Response(body, { status: 500 }) : undefined) });
    w.kv.data.set('status', JSON.stringify({ ok: true, piecesSince: '2026-11-01' }));
    assert.equal((await w.run()).ok, true);
    assert.equal(w.stored(), DOC);
    assert.deepEqual([w.sleeps.length, w.status().how, w.status().piecesSince], [0, 'whole', '2026-11-01']);
    assert.match(w.status().why, why);
  }
});

test('R-1229: the answer of the make call is lost: asked up to 3 times, only pieces of this night count', async () => {
  for (const lost of [reset, async () => new Response('<title>520</title>', { status: 520 }), async () => new Response('{"message":"The upstream server is timing out"}', { status: 504 })]) {
    const w = piecesWorld({ on: (n, t, _i, h) => (n === 'hq_backup_make' ? lost() : n === 'hq_backup_ready' && t < 3 ? h.json({}) : undefined) });
    assert.equal((await w.run()).ok, true);
    assert.deepEqual([w.stored(), w.sleeps, w.status().how], [DOC, [20000, 20000, 20000], 'pieces']);
    assert.equal(w.status().makeMs, 60000, 'at most this long: the watch can warn');
  }
  // Pieces of the night before are not taken; the old way is.
  const old = piecesWorld({ on: (n, _t, _i, h) => (n === 'hq_backup_make' ? reset() : n === 'hq_backup_ready' ? h.json({ ...h.answer(), takenAt: '2026-11-02T21:30:05.000Z' }) : undefined) });
  assert.equal((await old.run()).ok, true);
  assert.deepEqual([old.count('hq_backup_ready'), old.count('hq_backup_piece'), old.status().how], [3, 0, 'whole']);
  assert.match(old.status().why, /no answer/);
});

test('R-1229: a bad piece is tried again; a short one and a wrong type are bad too', async () => {
  const bad = [reset, async () => new Response('oops', { status: 502 }), async (h) => h.text(h.pieces[1].slice(0, 5)), async (h) => new Response(h.pieces[1], { headers: { 'Content-Type': 'application/json' } })];
  for (const answer of bad) {
    const w = piecesWorld({ on: (n, t, _i, h) => (n === 'hq_backup_piece' && t === 2 ? answer(h) : undefined) });
    assert.equal((await w.run()).ok, true);
    assert.deepEqual([w.stored(), w.sleeps, w.status().how], [DOC, [5000], 'pieces']);
  }
});

test('R-1229: a piece that never comes: at most 3 tries in one night; the old way only while nothing is stored', async () => {
  // Nothing stored yet (the whole copy fits in one part): the old way takes it.
  const small = piecesWorld({ on: (n, t) => (n === 'hq_backup_piece' && t > 2 ? reset() : undefined) });
  assert.equal((await small.run({ partBytes: 1000 })).ok, true);
  assert.deepEqual([small.stored(), small.sleeps.length, small.count('hq_backup_piece'), small.status().how], [DOC, PIECE_TRIES, 3 + PIECE_TRIES, 'whole']);
  assert.match(small.status().why, /piece 3 of \d+ did not arrive/);
  // One part is stored already: the night fails, no meta, no second try over a locked part.
  const big = piecesWorld({ on: (n, t) => (n === 'hq_backup_piece' && t > 3 ? reset() : undefined) });
  const out = await big.run();
  assert.equal(out.ok, false);
  assert.match(out.error, /piece 4 of/);
  assert.deepEqual([big.r2.has('snap/2026-11-04/part/0'), big.r2.has('snap/2026-11-04/meta'), big.count('hq_backup_snapshot'), big.count('hq_backup_clear')], [true, false, 0, 1]);
  assert.deepEqual([big.status().ok, big.status().how, big.status().failed], [false, 'pieces', ['gym']]);
});

test('R-1229: a new copy began while this one was read: nothing of the mix is stored under this night', async () => {
  const w = piecesWorld({ on: (n, _t, _i, h) => (n === 'hq_backup_ready' ? h.json({ ...h.answer(), takenAt: '2026-11-03T21:31:00.000Z' }) : undefined) });
  assert.equal((await w.run({ partBytes: 1000 })).ok, true);
  assert.deepEqual([w.stored(), w.status().how], [DOC, 'whole']);
  assert.match(w.status().why, /changed while they were read/);
  const cut = piecesWorld({ doc: DOC.slice(0, -2) });
  const out = await cut.run({ partBytes: 1000 });
  assert.equal(out.ok, false);
  assert.match(out.error, /incomplete/);
  assert.equal(cut.r2.has('snap/2026-11-04/meta'), false);
});

test('R-1229: the last question about the pieces gets no answer: asked again, the stored parts are not lost', async () => {
  const w = piecesWorld({ on: (n, t) => (n === 'hq_backup_ready' && t < 3 ? (t === 1 ? reset() : new Response('oops', { status: 502 })) : undefined) });
  assert.equal((await w.run()).ok, true);
  assert.deepEqual([w.stored(), w.sleeps, w.status().how], [DOC, [5000, 5000], 'pieces']);
  const never = piecesWorld({ on: (n) => (n === 'hq_backup_ready' ? reset() : undefined) });
  assert.equal((await never.run()).ok, false);
  assert.deepEqual([never.sleeps.length, never.r2.has('snap/2026-11-04/meta')], [PIECE_TRIES, false]);
});

test('R-1229: KV refuses the second write inside one second: the result is written a moment later', async () => {
  const w = piecesWorld();
  const put = w.kv.put;
  let n = 0;
  w.kv.put = async (...a) => { if ((n += 1) === 2) throw new Error('429'); return put(...a); };
  assert.equal((await w.run()).ok, true);
  assert.deepEqual([w.status().ok, w.sleeps], [true, [1100]]);
});

test('R-1229: a store that refuses a part fails the night; the old way does not write over it', async () => {
  const w = piecesWorld({ failPut: (k) => k.endsWith('part/1') });
  assert.equal((await w.run()).ok, false);
  assert.deepEqual([w.count('hq_backup_snapshot'), w.r2.has('snap/2026-11-04/meta')], [0, false]);
});

test('R-1229: too many pieces fail the night out loud, before anything is read', async () => {
  const doc = JSON.stringify({ pad: 'x'.repeat(400) });
  const w = piecesWorld({ doc, cut: 20 });
  const out = await w.run();
  assert.equal(out.ok, false);
  assert.match(out.error, new RegExp(`copy too big: ${w.pieces.length} pieces, ${MAX_PIECES} is the most`));
  assert.deepEqual([w.count('hq_backup_piece'), w.count('hq_backup_snapshot'), w.r2.size], [0, 0, 0]);
});

test('R-1229: the worst good night stays under the free plan, with room for the 7 calls after it', async () => {
  // The most pieces, every try used, the first answer lost, 5 parts of the store, the old-day lists.
  const doc = JSON.stringify({ pad: 'x'.repeat(MAX_PIECES * 25 - 20) });
  const w = piecesWorld({ doc, cut: 25, on: (n, t, _i, h) => (n === 'hq_backup_make' ? reset() : n === 'hq_backup_ready' && t < 3 ? h.json({}) : n === 'hq_backup_piece' && [2, 4, 6].includes(t) ? reset() : undefined) });
  assert.equal(w.pieces.length, MAX_PIECES);
  assert.equal((await w.run({ partBytes: 81 })).ok, true);
  assert.ok(w.calls.length + 7 < 50, `${w.calls.length} calls + 7 (clean-ups, billing, Monday)`);
});

test('R-1229: the start is written first; a run stopped in the middle keeps the last good day', async () => {
  let seen = null;
  const w = piecesWorld({ on: (n) => { if (n === 'hq_backup_make') seen = w.status(); } });
  w.kv.data.set('status', JSON.stringify({ ok: true, at: '2026-11-02T21:30:00.000Z', lastGoodDay: '2026-11-03' }));
  await w.run();
  assert.deepEqual([seen.started, seen.ok, seen.at, seen.lastGoodDay], [NIGHT.toISOString(), true, '2026-11-02T21:30:00.000Z', '2026-11-03']);
});

test('R-1229: the clear call fails: the night is still good', async () => {
  const w = piecesWorld({ on: (n) => (n === 'hq_backup_clear' ? reset() : undefined) });
  assert.equal((await w.run()).ok, true);
  assert.equal(w.status().how, 'pieces');
});
