// node --test deploy/hq  (CI: ci.yml "HQ Worker tests"). R-1187 HQ: storage line: the hourly check (room.js), the
// lines HQ shows and the public status the watch reads. KV and the gym server are stand-ins; nothing real is reached.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ROOM_ACTOR, ROOM_KEY, judgeRoom, roomAlert, roomDue, roomNotice, roomRecord, roomStatus, runRoom } from './room.js';
import worker, { everyMinute } from './worker.js';

const MB = 1024 * 1024;
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const T0 = Date.parse('2026-12-23T08:05:00.000Z'); // 1:35 pm India time
const iso = (ms) => new Date(ms).toISOString();

function fakeKv() {
  const data = new Map();
  return {
    data,
    async get(key, type) {
      if (!data.has(key)) return null;
      return type === 'json' ? JSON.parse(data.get(key)) : data.get(key);
    },
    async put(key, value) {
      data.set(key, value);
    },
  };
}
const brokenKv = { get: async () => { throw new Error('KV is down'); }, put: async () => { throw new Error('KV is down'); } };

const quietly = async (fn, lines = []) => {
  const keep = [console.log, console.warn, console.error];
  console.log = console.warn = console.error = (...a) => lines.push(a.join(' '));
  try {
    return await fn();
  } finally {
    [console.log, console.warn, console.error] = keep;
  }
};

/** HQ with a gym server that answers `sys()` (it may throw), and what was asked. */
function world(sys) {
  const kv = fakeKv();
  const asked = [];
  const env = { SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key', BACKUP: kv };
  const fetchImpl = async (url, init) => {
    asked.push({ fn: String(url).split('/').at(-1), args: JSON.parse(init.body) });
    const body = sys();
    return body instanceof Response ? body : new Response(JSON.stringify(body), { status: 200 });
  };
  const check = (ms) => quietly(() => runRoom(env, { fetchImpl, now: ms }));
  const record = () => (kv.data.has(ROOM_KEY) ? JSON.parse(kv.data.get(ROOM_KEY)) : null);
  return { kv, env, asked, fetchImpl, check, record };
}
/** The gym server's answer at `pct` percent (of 1,000 MB), and the pictures when given. */
const at = (pct, files) => ({ dbBytes: pct * 10 * MB, dbLimitBytes: 1000 * MB, ...(files === undefined ? {} : { fileBytes: files * 10 * MB, fileLimitBytes: 1000 * MB }) });
const refused = () => new Response('{"message":"no"}', { status: 500 });
const kinds = (list) => list.map((l) => (l.kind === 'blind' ? 'blind' : `${l.space} ${l.level}`));

test('40, 59.9, 60, 79.9 and 80 percent: the percent is rounded down and the level follows', async () => {
  for (const [pct, whole, level, lines] of [[40, 40, 0, []], [59.9, 59, 0, []], [60, 60, 60, ['store 60']], [79.9, 79, 60, ['store 60']], [80, 80, 80, ['store 80']]]) {
    const w = world(() => at(pct));
    await w.check(T0);
    const r = w.record();
    assert.equal(r.storePct, whole, `${pct}%`);
    assert.equal(r.storeLevel, level, `${pct}%`);
    assert.equal(r.storeAt, level ? iso(T0) : null, `${pct}%`);
    assert.deepEqual(kinds(judgeRoom(r, T0)), lines, `${pct}%`);
  }
  const w = world(() => at(60));
  await w.check(T0);
  assert.deepEqual(judgeRoom(w.record(), T0), [{ kind: 'full', space: 'store', level: 60, pct: 60, mb: 600, limitMb: 1000, since: null }]);
});

test('60, 59, 60 is one alarm; 57 ends it; a later 60 is a new alarm', async () => {
  let pct = 60;
  const w = world(() => at(pct));
  await w.check(T0);
  for (const [i, p] of [59, 60].entries()) {
    pct = p;
    await w.check(T0 + (i + 1) * HOUR);
    assert.equal(w.record().storeLevel, 60);
    assert.equal(w.record().storeAt, iso(T0), 'the level did not go up again');
  }
  pct = 57;
  await w.check(T0 + 3 * HOUR);
  assert.equal(w.record().storeLevel, 0);
  assert.equal(w.record().storeAt, null);
  assert.deepEqual(judgeRoom(w.record(), T0 + 3 * HOUR), []);
  assert.deepEqual(roomNotice(w.record(), T0 + 3 * HOUR), { look: false, urgent: false });
  pct = 60;
  await w.check(T0 + 500 * HOUR);
  assert.equal(w.record().storeAt, iso(T0 + 500 * HOUR));
  assert.deepEqual(roomNotice(w.record(), T0 + 500 * HOUR), { look: true, urgent: false });
});

test('80 goes down to 60 only from 78, and 60 to 80 moves the time', async () => {
  let pct = 60;
  const w = world(() => at(pct));
  await w.check(T0);
  for (const [i, p, level] of [[1, 80, 80], [2, 79, 80], [3, 78, 60]]) {
    pct = p;
    await w.check(T0 + i * HOUR);
    assert.equal(w.record().storeLevel, level, `${p}%`);
    assert.equal(w.record().storeAt, iso(T0 + HOUR));
  }
});

test('a level that goes DOWN to 60 sends no "new line" notice; a real rise later does', async () => {
  const sizes = { store: (pct) => at(pct, 40), files: (pct) => at(40, pct) };
  for (const [space, size] of Object.entries(sizes)) {
    let pct = 60;
    const w = world(() => size(pct));
    const step = async (p, hours) => {
      pct = p;
      await w.check(T0 + hours * HOUR);
      return roomNotice(w.record(), T0 + hours * HOUR);
    };
    assert.deepEqual(await step(60, 0), { look: true, urgent: false }, space);
    assert.deepEqual(await step(80, 1), { look: false, urgent: true }, space);
    assert.deepEqual(await step(70, 2), { look: false, urgent: false }, `${space}: down is not a new line`);
    assert.deepEqual(await step(71, 3), { look: false, urgent: false }, `${space}: nor an hour later`);
    assert.deepEqual(kinds(judgeRoom(w.record(), T0 + 3 * HOUR)), [`${space} 60`], 'the line in HQ stays');
    assert.deepEqual(await step(80, 4), { look: false, urgent: true }, `${space}: up again`);
    assert.deepEqual(await step(70, 5), { look: false, urgent: false }, space);
    assert.deepEqual(await step(40, 6), { look: false, urgent: false }, space);
    assert.deepEqual(await step(60, 7), { look: true, urgent: false }, `${space}: a real rise later`);
  }
});

test('one space went down, the other goes up: the notice comes for the one that went up', async () => {
  let sys = at(80, 40);
  const w = world(() => sys);
  await w.check(T0);
  sys = at(70, 60);
  await w.check(T0 + HOUR);
  assert.deepEqual(roomNotice(w.record(), T0 + HOUR), { look: true, urgent: false });
});

test('no record: nothing to show, no notice, and the check is due in the next minute', async () => {
  assert.deepEqual(judgeRoom(null, T0), []);
  assert.deepEqual(roomNotice(null, T0), { look: false, urgent: false });
  assert.equal(roomDue(null, T0 + 7 * MIN), true);
  const w = world(() => at(40));
  await w.check(T0 + 7 * MIN);
  assert.equal(w.asked.length, 1);
  assert.equal(roomDue(w.record(), T0 + 8 * MIN), false);
  assert.equal(roomDue(w.record(), T0 + HOUR), true, 'minute 5 of the next hour');
  const out = await w.check(T0 + 8 * MIN);
  assert.equal(out.calls, 0);
  assert.equal(w.asked.length, 1, 'not due: the gym server is not asked');
  assert.deepEqual(w.record(), { firstTryAt: iso(T0 + 7 * MIN), at: iso(T0 + 7 * MIN), failedAt: null, storePct: 40, storeMb: 400, storeLimitMb: 1000,
    storeLevel: 0, storeAt: null, storeDown: false, filePct: null, fileMb: null, fileLimitMb: null, fileLevel: 0, fileAt: null, fileDown: false });
});

test('the first try fails: nothing before 150 minutes, blind after; a good check ends it', async () => {
  let sys = refused;
  const w = world(() => sys());
  const out = await w.check(T0);
  assert.equal(out.calls, 1);
  assert.equal(w.record().firstTryAt, iso(T0));
  assert.equal(w.record().failedAt, iso(T0));
  assert.equal(roomDue(w.record(), T0 + MIN), false, 'due at minute 5, not each minute');
  await w.check(T0 + HOUR);
  await w.check(T0 + 2 * HOUR);
  assert.equal(w.record().firstTryAt, iso(T0));
  assert.deepEqual(judgeRoom(w.record(), T0 + 150 * MIN), []);
  assert.deepEqual(roomNotice(w.record(), T0 + 150 * MIN), { look: false, urgent: false });
  const [line] = judgeRoom(w.record(), T0 + 151 * MIN);
  assert.equal(line.kind, 'blind');
  assert.equal(line.since, iso(T0));
  assert.deepEqual(roomNotice(w.record(), T0 + 151 * MIN), { look: false, urgent: true });
  sys = () => at(40);
  await w.check(T0 + 3 * HOUR);
  assert.equal(w.record().failedAt, null);
  assert.deepEqual(judgeRoom(w.record(), T0 + 3 * HOUR), []);
  assert.deepEqual(roomNotice(w.record(), T0 + 3 * HOUR), { look: false, urgent: false });
});

test('an answer without a size is a failed check, never "0 percent"', async () => {
  for (const odd of [null, {}, { dbBytes: null, dbLimitBytes: 1000 * MB }, { dbBytes: 5, dbLimitBytes: 0 }, { dbBytes: 'x', dbLimitBytes: 1 }]) {
    const w = world(() => odd);
    await w.check(T0);
    assert.equal(w.record().at, null);
    assert.equal(w.record().failedAt, iso(T0));
  }
});

test('failed checks: at 80 the 80 line stays with the last good time and no blind line; at 60 the 60 line and blind', async () => {
  for (const [pct, lines] of [[80, ['store 80']], [60, ['store 60', 'blind']]]) {
    let sys = () => at(pct);
    const w = world(() => sys());
    await w.check(T0);
    sys = refused;
    await w.check(T0 + HOUR);
    await w.check(T0 + 2 * HOUR);
    const r = w.record();
    assert.equal(r.storeLevel, pct);
    assert.equal(r.storeMb, pct * 10);
    assert.equal(r.at, iso(T0));
    assert.equal(judgeRoom(r, T0 + 2 * HOUR)[0].since, null, 'not old yet');
    assert.deepEqual(kinds(judgeRoom(r, T0 + 2 * HOUR)), [`store ${pct}`]);
    assert.deepEqual(kinds(judgeRoom(r, T0 + 151 * MIN)), lines);
    assert.equal(judgeRoom(r, T0 + 151 * MIN)[0].since, iso(T0));
    assert.deepEqual(roomNotice(r, T0 + 151 * MIN), { look: false, urgent: true });
  }
});

test('look: 48 hours from the time that space went up; pictures count by themselves; never while urgent', async () => {
  let sys = () => at(60, 40);
  const w = world(() => sys());
  await w.check(T0);
  await w.check(T0 + 47 * HOUR);
  assert.deepEqual(roomNotice(w.record(), T0 + 48 * HOUR - 1), { look: true, urgent: false });
  assert.deepEqual(roomNotice(w.record(), T0 + 48 * HOUR), { look: false, urgent: false });
  const day3 = T0 + 72 * HOUR;
  await w.check(day3);
  assert.deepEqual(roomNotice(w.record(), day3), { look: false, urgent: false }, 'after 48 hours');
  assert.deepEqual(kinds(judgeRoom(w.record(), day3)), ['store 60'], 'the line stays');
  sys = () => at(60, 60);
  await w.check(day3 + HOUR);
  assert.deepEqual(kinds(judgeRoom(w.record(), day3 + HOUR)), ['store 60', 'files 60']);
  assert.deepEqual(roomNotice(w.record(), day3 + HOUR), { look: true, urgent: false });
  sys = () => at(80, 60);
  await w.check(day3 + 2 * HOUR);
  assert.deepEqual(roomNotice(w.record(), day3 + 2 * HOUR), { look: false, urgent: true });
});

test('pictures without a size today: no picture line', async () => {
  const w = world(() => at(80));
  await w.check(T0);
  assert.equal(w.record().fileMb, null);
  assert.deepEqual(kinds(judgeRoom(w.record(), T0)), ['store 80']);
});

test('the gym server is asked hq_system with a fixed address as the name', async () => {
  const w = world(() => at(40));
  await w.check(T0);
  assert.deepEqual(w.asked, [{ fn: 'hq_system', args: { p_actor: ROOM_ACTOR } }]);
  // The same rule as _hq_actor (supabase 0026): anything else is refused with NO_ACTOR.
  assert.match(ROOM_ACTOR, /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/);
});

test('/room/status: public, two yes or no values and nothing else; no KV answer = 503', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: T0 }); // the Worker reads the real clock here
  const ask = (BACKUP) => quietly(() => worker.fetch(new Request('https://hq.mettleup.fit/room/status'), { BACKUP }, {}));
  const kv = fakeKv();
  const first = await ask(kv);
  assert.equal(first.status, 200);
  assert.match(first.headers.get('Content-Security-Policy'), /default-src 'self'/);
  assert.deepEqual(await first.json(), { look: false, urgent: false });
  const w = world(() => at(80));
  await quietly(() => runRoom(w.env, { fetchImpl: w.fetchImpl, now: T0 }));
  assert.equal(await (await ask(w.kv)).text(), '{"look":false,"urgent":true}');
  for (const bad of [brokenKv, undefined]) {
    const res = await ask(bad);
    assert.equal(res.status, 503);
    assert.deepEqual(await res.json(), { error: true });
  }
  assert.equal((await quietly(() => roomStatus({ BACKUP: brokenKv }))).status, 503);
});

test('no KV or a broken KV: one log line that starts with [room], no call, never throws', async () => {
  for (const BACKUP of [undefined, brokenKv]) {
    const w = world(() => at(40));
    const lines = [];
    const out = await quietly(() => runRoom({ ...w.env, BACKUP }, { fetchImpl: w.fetchImpl, now: T0 }), lines);
    assert.equal(out.calls, 0);
    assert.equal(w.asked.length, 0);
    assert.equal(lines.length, 1);
    assert.match(lines[0], /^\[room\]/);
    assert.deepEqual(await quietly(() => roomAlert({ BACKUP }, new Date(T0))), BACKUP ? [{ kind: 'unreadable' }] : null, 'the urgent e-mail has a line in HQ');
    assert.equal(await quietly(() => roomRecord({ BACKUP })), null);
  }
  assert.equal(await roomAlert({ BACKUP: fakeKv() }, new Date(T0)), null, 'no record yet is not unreadable');
});

test('the every-minute run checks at minute 5 of the hour, and only then once there is a record', async () => {
  const w = world(() => at(60));
  const minute = (ms) => quietly(() => everyMinute(w.env, { fetchImpl: w.fetchImpl, now: () => ms }));
  const checks = () => w.asked.filter((a) => a.fn === 'hq_system').length;
  await minute(T0 + 2 * MIN);
  assert.equal(checks(), 1, 'no record yet: at once');
  await minute(T0 + 4 * MIN);
  assert.equal(checks(), 1);
  await minute(T0 + HOUR);
  assert.equal(checks(), 2);
  assert.equal(w.record().at, iso(T0 + HOUR));
});
