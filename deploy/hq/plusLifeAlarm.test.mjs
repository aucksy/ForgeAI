// node --test deploy/hq/plusLifeAlarm.test.mjs  (CI: ci.yml "HQ Worker tests"). R-1405: HQ rings one time when 180 places of
// MettleUp Plus for life are given, and one time when all are. KV, the mail box, the phone and the gym server are stand-ins.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';

import { withPhone } from './alarmPhoneFixture.mjs';
import { PLUS_LIFE_KEY, plusLifeDue, plusLifeMail, plusLifeOn, runPlusLifeAlarm } from './plusLifeAlarm.js';
import { everyMinute } from './worker.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const T0 = Date.UTC(2026, 11, 28, 9, 36); // 15:06 India time
const NIGHT = Date.UTC(2026, 11, 28, 18, 6); // 23:36 India time
mock.timers.enable({ apis: ['Date'], now: T0 });

const quietly = async (fn) => {
  const keep = [console.log, console.warn, console.error];
  console.log = console.warn = console.error = () => {};
  try {
    return await fn();
  } finally {
    [console.log, console.warn, console.error] = keep;
  }
};

function hq(taken = 0) {
  const w = { data: new Map(), mails: [], asked: 0, taken, places: 200, mailFails: false, kvFails: false, answer: null };
  w.env = {
    SUPABASE_URL: 'https://db.test',
    SUPABASE_HQ_KEY: 'k',
    BACKUP: {
      get: async (k, type) => {
        if (w.kvFails && k === PLUS_LIFE_KEY) throw new Error('KV get failed');
        return w.data.has(k) ? (type === 'json' ? JSON.parse(w.data.get(k)) : w.data.get(k)) : null;
      },
      put: async (k, v) => w.data.set(k, v),
      delete: async (k) => w.data.delete(k),
      list: async () => ({ keys: [] }),
    },
    ALARM_MAIL: {
      send: async (m) => {
        if (w.mailFails) throw Object.assign(new Error('refused'), { code: 'E_LIMIT' });
        w.mails.push(m);
      },
    },
  };
  w.fetchImpl = async (url) => {
    if (!String(url).endsWith('/rpc/hq_plus_life')) return new Response('null');
    w.asked += 1;
    return w.answer ? w.answer() : new Response(JSON.stringify({ places: w.places, taken: w.taken, on: true, changedAt: null }));
  };
  w.look = (now = T0) => quietly(() => runPlusLifeAlarm(w.env, { fetchImpl: w.fetchImpl, now }));
  w.subjects = () => w.mails.map((m) => m.subject);
  return w;
}
const AT_180 = 'Plus for life: 180 of 200 places are given';
const AT_200 = 'Plus for life: all 200 places are given';

test('up to 179 places: nothing is sent or written', async () => {
  for (const taken of [0, 1, 179]) {
    const w = hq(taken);
    await w.look();
    assert.deepEqual([w.asked, w.mails.length, w.data.size], [1, 0, 0]);
  }
});

test('180 places at day: the email and the ring, one time only', async () => {
  const w = hq(180);
  const rings = await withPhone(w);
  await w.look();
  assert.deepEqual(w.subjects(), [AT_180]);
  assert.match(w.mails[0].text, /20 places are left\. Change the reel and the posts soon\./);
  assert.equal(rings.length, 1);
  assert.equal(w.data.get(PLUS_LIFE_KEY), '180');
  w.taken = 185;
  await w.look(T0 + 10 * MIN);
  await w.look(T0 + 24 * HOUR);
  assert.equal(w.mails.length, 1);
  assert.equal(rings.length, 1);
});

test('180 places at night: after 08:00', async () => {
  const w = hq(180);
  await w.look(NIGHT);
  await w.look(Date.UTC(2026, 11, 29, 2, 26)); // 07:56
  assert.deepEqual([w.mails.length, w.data.size], [0, 0]);
  await w.look(Date.UTC(2026, 11, 29, 2, 36)); // 08:06
  assert.deepEqual(w.subjects(), [AT_180]);
});

test('200 places: at once, also at night, then HQ asks nothing any more', async () => {
  const w = hq(180);
  await w.look();
  w.taken = 200;
  await w.look(NIGHT);
  assert.deepEqual(w.subjects(), [AT_180, AT_200]);
  assert.match(w.mails[1].text, /New members do not get it any more\. Take the offer out of the reel and the posts\./);
  await w.look(NIGHT + 10 * MIN);
  assert.deepEqual([w.asked, w.mails.length], [2, 2]);
});

test('from 150 to 200 between two checks: only the alert for 200', async () => {
  const w = hq(150);
  await w.look();
  w.taken = 200;
  await w.look(T0 + 10 * MIN);
  await w.look(T0 + 20 * MIN);
  assert.deepEqual(w.subjects(), [AT_200]);
});

test('the numbers in the words are those of the gym server', () => {
  assert.equal(plusLifeMail({ places: 200, taken: 187 }, 0).subject, 'Plus for life: 187 of 200 places are given');
  assert.match(plusLifeMail({ places: 200, taken: 187 }, 0).text, /^13 places are left\./);
  assert.match(plusLifeMail({ places: 200, taken: 199 }, 0).text, /^1 place is left\./);
  assert.equal(plusLifeMail({ places: 300, taken: 300 }, 180).subject, 'Plus for life: all 300 places are given');
  for (const bad of [{}, { places: 0, taken: 0 }, { places: '200', taken: '200' }]) assert.equal(plusLifeMail(bad, 0), null);
});

test('not sent: not written, and the next check tries again', async () => {
  const w = hq(180);
  w.mailFails = true;
  await w.look();
  assert.equal(w.data.has(PLUS_LIFE_KEY), false);
  w.mailFails = false;
  await w.look(T0 + 10 * MIN);
  assert.deepEqual(w.subjects(), [AT_180]);
});

test('the gym server or the store fails: no email, and it never throws', async () => {
  const w = hq(200);
  for (const answer of [() => { throw new Error('down'); }, () => new Response('{}', { status: 500 }), () => new Response('null')]) {
    w.answer = answer;
    await w.look();
  }
  w.answer = null;
  w.kvFails = true;
  await w.look();
  assert.equal(w.mails.length, 0);
  assert.equal(plusLifeOn({}), false);
  await quietly(() => runPlusLifeAlarm({}));
});

test('the every-minute run: at :06, :16 ... only; still works: the run ends well when this check fails', async () => {
  assert.equal(plusLifeDue(T0), true);
  assert.equal(plusLifeDue(T0 + 10 * MIN), true);
  for (let m = 1; m < 10; m += 1) assert.equal(plusLifeDue(T0 + m * MIN), false);
  const w = hq(180);
  const minute = (now) => quietly(() => everyMinute(w.env, { fetchImpl: w.fetchImpl, now: () => now }));
  await minute(T0 + MIN);
  assert.equal(w.asked, 0);
  await minute(T0);
  assert.deepEqual(w.subjects(), [AT_180]);
  const before = hq(180);
  const usual = await quietly(() => everyMinute(before.env, { fetchImpl: before.fetchImpl, now: () => T0 + MIN }));
  w.answer = () => { throw new Error('down'); };
  assert.deepEqual(await minute(T0 + 10 * MIN), usual);
});
