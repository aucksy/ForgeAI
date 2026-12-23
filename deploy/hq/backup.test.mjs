// node --test deploy/hq  (CI: ci.yml "HQ Worker tests"). The nightly backup (backup.js), 3 Nov 2026.
// Supabase and KV are stand-ins; nothing real is reached.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { FRESH_HOURS, KEEP_SECONDS, backupStatus, dbWhy, indiaDay, keyDay, oldestKept, oldestStoredDay, readParts, runBackup, streamParts } from './backup.js';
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
  const out = await quiet(() => runBackup(env({ BACKUP: kv }), { fetchImpl: fakeDb(snap, { calls }), now: NIGHT }));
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
  await quiet(() => runBackup(env({ BACKUP: kv }), { fetchImpl: fakeDb('{"format":"mettleup-backup-1","tables":{}}'), now: NIGHT }));
  const good = JSON.parse(kv.data.get('status')).lastGoodAt;
  const cases = [
    [fakeDb('{"code":"PGRST202","message":"not found"}', { status: 404 }), /NOT_READY/],
    [fakeDb('oops', { status: 500 }), /answered 500/],
    [fakeDb('{"format":"mettleup-backup-1","tables":{"gyms":[{'), /incomplete/],
    [async () => { throw new Error('network'); }, /unreachable/],
  ];
  for (const [fetchImpl, why] of cases) {
    const out = await quiet(() => runBackup(env({ BACKUP: kv }), { fetchImpl, now: new Date(NIGHT.getTime() + 86400000) }));
    assert.equal(out.ok, false);
    assert.match(out.error, why);
    const s = JSON.parse(kv.data.get('status'));
    assert.equal(s.ok, false);
    assert.equal(s.lastGoodAt, good);
  }
  assert.equal(kv.data.has('snap/2026-11-05/meta'), false, 'no meta for a failed night');
  // KV itself down: still no throw.
  const down = await quiet(() => runBackup(env({ BACKUP: fakeKv({ failPut: true }) }), { fetchImpl: fakeDb('{"a":1,"b":"cdefghijklmnop"}'), now: NIGHT }));
  assert.equal(down.ok, false);
  // Not set up (no KV namespace yet): nothing is called.
  const calls = [];
  assert.deepEqual(await quiet(() => runBackup(env(), { fetchImpl: fakeDb('{}', { calls }), now: NIGHT })), { ok: false, error: 'NOT_SET_UP' });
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
    out = await runBackup(env({ BACKUP: kv }), { fetchImpl: fakeDb(body, { status: 500 }), now: NIGHT });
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

test('/backup/status: public, only fresh or not and when; waits 30 h for the first night, then alarms', async () => {
  assert.deepEqual(await (await backupStatus(env(), NIGHT)).json(), { setUp: false, fresh: false });
  const kv = fakeKv();
  const first = await (await backupStatus(env({ BACKUP: kv }), NIGHT)).json();
  assert.equal(first.fresh, true, 'just deployed: no alarm yet');
  const later = new Date(NIGHT.getTime() + (FRESH_HOURS + 1) * 3600000);
  assert.equal((await (await backupStatus(env({ BACKUP: kv }), later)).json()).fresh, false, 'no night ever ran');
  await quiet(() => runBackup(env({ BACKUP: kv }), { fetchImpl: fakeDb('{"format":"mettleup-backup-1","tables":{}}'), now: later }));
  const after = await (await backupStatus(env({ BACKUP: kv }), new Date(later.getTime() + 3600000))).json();
  assert.deepEqual(Object.keys(after).sort(), ['fresh', 'lastGoodAt', 'lastRunOk', 'setUp']);
  assert.equal(after.fresh, true);
  assert.equal(after.lastRunOk, true);
  // After a failed night: the same four fields, no reason in public.
  const next = new Date(later.getTime() + 24 * 3600000);
  await quiet(() => runBackup(env({ BACKUP: kv }), { fetchImpl: async () => new Response('{"code":"57014","message":"canceling statement"}', { status: 500 }), now: next }));
  const failed = await (await backupStatus(env({ BACKUP: kv }), next)).json();
  assert.deepEqual(Object.keys(failed).sort(), ['fresh', 'lastGoodAt', 'lastRunOk', 'setUp']);
  assert.equal(failed.lastRunOk, false);
  assert.equal(failed.lastGoodAt, after.lastGoodAt, 'the last good copy stays');
  // Through the Worker, signed out, with the strict headers.
  const res = await worker.fetch(new Request('https://hq.mettleup.fit/backup/status'), env({ BACKUP: kv }), {});
  assert.equal(res.status, 200);
  assert.match(res.headers.get('Content-Security-Policy'), /default-src 'self'/);
  assert.equal(typeof (await res.json()).fresh, 'boolean');
});

test('the Cron Trigger at 03:00 runs the backup first, then the clean-up', async () => {
  const order = [];
  const fetchImpl = async (url) => {
    order.push(url.split('/rpc/')[1]);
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
  assert.deepEqual(order, ['hq_backup_snapshot', 'hq_nightly_cleanup', 'hq_purge_qa_gyms', 'hq_ai_purge_old', 'hq_door_punch_purge', 'hq_keep_rules_run', 'hq_plan_changes_due']); // then old AI requests (R-477), then old door punches (R-631 D7), then the plan changes that are due (R-1221), also without BILLING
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
  const out = await quiet(() => runBackup(env({ BACKUP: kv, WEB: web, ...R2_ENV }), { fetchImpl: world.fetchImpl, now: NIGHT, partBytes: 40, clock: () => time.now }));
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
  const out = await quiet(() => runBackup(env({ BACKUP: kv, ...R2_ENV }), { fetchImpl: world.fetchImpl, now: new Date(NIGHT.getTime() + 86400000), partBytes: 40 }));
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
  await quiet(() => runBackup(env({ BACKUP: kv, ...R2_ENV }), { fetchImpl: world.fetchImpl, now: NIGHT }));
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
  const out = await quiet(() => runBackup(env({ BACKUP: kv, WEB: web }), { fetchImpl, now: NIGHT }));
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

test('a failed night names the failed copy and keeps last night web size', async () => {
  const kv = fakeKv();
  kv.data.set('status', JSON.stringify({ ok: true, web: { ok: true, bytes: 5000 } }));
  await quiet(() => runBackup(env({ BACKUP: kv, WEB: fakeD1({}, { fail: true }) }), { fetchImpl: fakeDb('{"format":"mettleup-backup-1","tables":{}}'), now: NIGHT }));
  const s = JSON.parse(kv.data.get('status'));
  assert.deepEqual(s.failed, ['web']);
  assert.equal(s.web.bytes, 5000);
});

test('the web copy is taken when the gym copy fails, and the gym copy when the web copy fails; both say so', async () => {
  const kv = fakeKv();
  const web = fakeD1({ leads: [{ id: 1 }] });
  const a = await quiet(() => runBackup(env({ BACKUP: kv, WEB: web }), { fetchImpl: fakeDb('oops', { status: 500 }), now: NIGHT }));
  assert.equal(a.ok, false);
  assert.equal(a.web.ok, true);
  assert.ok(kv.data.has('web/2026-11-04.json'), 'web copy stored in KV while R2 is off');
  assert.equal(kv.opts.get('web/2026-11-04.json').expirationTtl, KEEP_SECONDS);
  const kv2 = fakeKv();
  const b = await quiet(() => runBackup(env({ BACKUP: kv2, WEB: fakeD1({}, { fail: true }) }), { fetchImpl: fakeDb('{"format":"mettleup-backup-1","tables":{}}'), now: NIGHT }));
  assert.equal(b.ok, false);
  assert.match(b.error, /web database copy failed/);
  assert.ok(kv2.data.has('snap/2026-11-04/meta'), 'the gym copy is whole');
  assert.equal(JSON.parse(kv2.data.get('status')).lastGoodDay, null, 'a night is good only when both copies are');
});

test('R2 off (any of the four values missing): KV exactly as before, nothing sent to R2', async () => {
  const world = fakeWorld('{"format":"mettleup-backup-1","tables":{}}');
  const kv = fakeKv();
  const out = await quiet(() => runBackup(env({ BACKUP: kv, ...R2_ENV, BACKUP_R2_SECRET: '' }), { fetchImpl: world.fetchImpl, now: NIGHT }));
  assert.equal(out.store, 'kv');
  assert.equal(world.r2.size, 0);
  assert.ok(kv.data.has('snap/2026-11-04/meta'));
});
