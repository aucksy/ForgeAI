// node --test deploy/hq/outageAlarm.test.mjs. F559 (R-1228): when a part of MettleUp stops, an email tells the owner.
// KV, the five parts and the email sender are stand-ins; nothing real is reached. One test for each row of design.md A1.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { mock, test } from 'node:test';

import { OUTAGE_CALLS, OUTAGE_KEY, outageAlarmDue, outageAlarmOn, outageMail, outageState, partStep, runOutageAlarm } from './outageAlarm.js';
import { RING_CALLS } from './alarmPhones.js';
import { withPhone } from './alarmPhoneFixture.mjs';
import { needsLines, needsRose, needsTotal } from '../../apps/hq/public/logic.js';
import { everyMinute } from './worker.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const T0 = Date.UTC(2026, 11, 23, 5, 18, 0); // 23 Dec 2026, 10:48 am India time
mock.timers.enable({ apis: ['Date'], now: T0 }); // the code under test sees the same day as the tests (TF-097)
const at = (n) => T0 + n * 10 * MIN; // the n-th check

const PAGES = {
  'https://mettleup.fit/': ['site', '<!doctype html><html></html>'],
  'https://app.mettleup.fit/': ['panel', '<html><div id="root"></div></html>'],
  'https://app.mettleup.fit/sb/rest/v1/gyms?select=gym_id&limit=1': ['data', '[]'],
  'https://app.mettleup.fit/sb/auth/v1/health': ['signin', '{"name":"GoTrue"}'],
  // The panel's own answer for a code that no gym has: a 404 page that says "no such gym" (deploy/panel/worker.js joinPage).
  'https://app.mettleup.fit/j/000000': ['join', '<html><script>window.__GYM__=null;</script></html>', 404],
};

const logged = async (fn) => {
  const keep = [console.log, console.warn, console.error];
  const lines = [];
  console.log = console.warn = console.error = (...a) => lines.push(a.join(' '));
  try {
    return { result: await fn(), lines };
  } finally {
    [console.log, console.warn, console.error] = keep;
  }
};

// The every-minute run also holds the hourly storage check (R-1187, room.js). With a record it asks only at minute 5.
const ROOM = ['room/last', JSON.stringify({ firstTryAt: '2026-12-23T00:05:00.000Z', at: '2026-12-23T05:05:00.000Z', storeLevel: 0, fileLevel: 0 })];

/** HQ with a KV store that takes one write a second for a key, five parts, and a mail box. */
function hq() {
  const w = { data: new Map([ROOM]), writes: 0, mails: [], down: new Set(), kvRefuses: false, mailFails: false, asked: [], waits: [], lastWrite: new Map(), clock: 0 }; // lastWrite: for each key, as the real store
  const change = (fn) => async (...a) => {
    if (w.kvRefuses) throw new Error('KV put failed');
    if (w.clock - (w.lastWrite.get(a[0]) ?? -Infinity) < 1000) throw new Error('KV PUT failed: 429 Too Many Requests');
    w.lastWrite.set(a[0], w.clock);
    w.writes += 1;
    fn(...a);
  };
  w.env = {
    PANEL_ORIGIN: 'https://app.mettleup.fit',
    BACKUP: {
      get: async (k, type) => {
        if (w.kvRefuses) throw new Error('KV get failed');
        return w.data.has(k) ? (type === 'json' ? JSON.parse(w.data.get(k)) : w.data.get(k)) : null;
      },
      put: change((k, v) => w.data.set(k, v)),
      delete: change((k) => w.data.delete(k)),
    },
    ALARM_MAIL: {
      send: async (m) => {
        if (w.mailFails) throw Object.assign(new Error('refused'), { code: 'E_LIMIT' });
        w.mails.push(m);
      },
    },
  };
  w.fetchImpl = async (url, init) => {
    const [key, text, status = 200] = PAGES[String(url)] ?? [];
    w.asked.push({ key, init });
    if (!key) throw new Error(`unknown address ${url}`);
    if (w.down.has(key)) return new Response('bad gateway', { status: 502 });
    return new Response(text, { status });
  };
  const wait = async (ms) => {
    w.waits.push(ms);
    w.clock += ms;
  };
  /** One check at `now`, with the parts named in `down` not answering. */
  w.check = async (now, ...down) => {
    w.down = new Set(down);
    w.clock += 600_000;
    const { lines } = await logged(() => runOutageAlarm(w.env, { fetchImpl: w.fetchImpl, now, wait }));
    w.lines = lines;
    return w.mails.map((m) => m.subject);
  };
  w.entry = () => (w.data.has(OUTAGE_KEY) ? JSON.parse(w.data.get(OUTAGE_KEY)) : null);
  return w;
}

/** The rows of one part over a list of results ("b" or "g"), 10 minutes apart. */
function walk(results, start = null) {
  let row = start;
  const mails = [];
  [...results].forEach((r, i) => {
    const s = partStep(row, r === 'g', at(i));
    row = s.row;
    if (s.mail) mails.push(`${i}:${s.mail}`);
  });
  return { row, mails };
}

// ------------------------------------------------------------------ table A1, one part

test('no row: good stays nothing, bad starts a row', () => {
  assert.deepEqual(partStep(null, true, T0), { row: null, mail: null });
  assert.deepEqual(partStep(null, false, T0), { row: { last: 'b', badSince: T0, goodSince: null, told: false, mailedAt: null }, mail: null });
});

test('two bad in a row tell; one bad and then good never does, and the row goes away', () => {
  assert.deepEqual(walk('bb').mails, ['1:down']);
  assert.deepEqual(walk('bb').row, { last: 'bb', badSince: T0, goodSince: null, told: true, mailedAt: at(1) });
  assert.deepEqual(walk('bggggg').mails, []);
  assert.notEqual(walk('bggggg').row, null);
  assert.deepEqual(walk('bgggggg'), { row: null, mails: [] });
});

test('3 bad of the 6 newest tell at the third, also when they are never two in a row', () => {
  assert.deepEqual(walk('bgbgb').mails, ['4:down']);
  assert.deepEqual(walk('bggbgg').mails, []);
});

test('it stays broken: one reminder after 24 hours, not one each check', () => {
  assert.deepEqual(walk('b'.repeat(150)).mails, ['1:down', '145:still']);
});

test('works again after 2 good in a row, counted to the first good check; one good check alone says nothing', () => {
  assert.deepEqual(walk('bbg').mails, ['1:down']);
  assert.deepEqual(walk('bbg').row.goodSince, at(2));
  assert.deepEqual(walk('bbgb').row.goodSince, null);
  const back = walk('bbgg');
  assert.deepEqual(back.mails, ['1:down', '3:back']);
  assert.deepEqual(back.row, { last: '', badSince: null, goodSince: null, told: false, mailedAt: at(1) });
});

test('a second stop within 2 hours waits until the 2 hours are over; a later one is told after 2 bad checks', () => {
  assert.deepEqual(walk(`bbgg${'b'.repeat(12)}`).mails, ['1:down', '3:back', '13:down']); // at(1) + 2 hours = at(13)
  assert.deepEqual(walk(`bbgg${'g'.repeat(12)}bb`).mails, ['1:down', '3:back', '17:down']);
  assert.equal(walk(`bbgg${'g'.repeat(12)}`).row, null); // nothing is kept after the quiet time
});

// ------------------------------------------------------------------ the words

test('the words: one part, two parts, a reminder, minutes and hours', () => {
  const row = { badSince: T0 - 24 * MIN };
  assert.deepEqual(outageMail({ down: { panel: row }, still: {}, back: {} }), {
    subject: 'MettleUp is down: the gym panel',
    text: 'Since 23 Dec 2026, 10:24 am (India time) this does not answer: the gym panel. Members or gyms may not be able to use it now. Tell Claude: outage, panel. You get one more email when it works again.',
    alert: 'The gym panel has not answered since 23 Dec, 10:24 am.',
  });
  const two = outageMail({ down: { panel: row, data: { badSince: T0 } }, still: {}, back: {} });
  assert.equal(two.subject, 'MettleUp is down: the gym panel and the gym server');
  assert.match(two.text, /^Since 23 Dec 2026, 10:24 am .*Tell Claude: outage, panel, data\./);
  const three = outageMail({ down: { panel: row, data: row, signin: row }, still: {}, back: {} });
  assert.equal(three.subject, 'MettleUp is down: the gym panel, the gym server and the member sign-in');
  assert.match(outageMail({ down: {}, still: { site: row }, back: {} }).subject, /^Still down: the website$/);
  const back = (ms, bad = [], open = []) => outageMail({ down: {}, still: {}, back: { site: { badSince: T0, goodSince: T0 + ms } }, bad, open });
  assert.deepEqual(back(MIN), { subject: 'MettleUp works again', text: 'The website: down for about 1 minute.', alert: 'The website works again. It was down for about 1 minute.' });
  assert.equal(back(89 * MIN).text, 'The website: down for about 89 minutes.');
  assert.equal(back(3 * HOUR).text, 'The website: down for about 3 hours.');
  assert.deepEqual(back(20 * MIN, ['data']), { subject: 'Works again: the website', text: 'The website: down for about 20 minutes. Not good now: the gym server.', alert: 'The website works again. Still down: the gym server.' });
  // Another part was told and had its first good answer now: not bad, but not "MettleUp works again" yet either.
  assert.deepEqual(back(20 * MIN, [], ['data']), { subject: 'Works again: the website', text: 'The website: down for about 20 minutes.', alert: 'The website works again. Still down: the gym server.' });
});

test('R-1245: the short words of an alert: 1 part, 2 parts, more, a day later, and works again', () => {
  const row = { badSince: T0 - 24 * MIN, goodSince: T0 };
  const say = (o) => outageMail({ down: {}, still: {}, back: {}, ...o }).alert;
  assert.equal(say({ down: { panel: row, data: row } }), 'The gym panel and the gym server have not answered since 23 Dec, 10:24 am.');
  assert.equal(say({ down: { panel: row, data: row, signin: row } }), '3 parts of MettleUp have not answered since 23 Dec, 10:24 am.');
  assert.equal(say({ still: { panel: row } }), 'The gym panel still does not answer. It stopped on 23 Dec, 10:24 am.');
  assert.equal(say({ back: { panel: row, join: row } }), 'The gym panel and the join page work again. They were down for about 24 minutes.');
  assert.equal(say({ down: { site: row }, back: { panel: row }, bad: ['site'] }), 'The website has not answered since 23 Dec, 10:24 am. The gym panel works again. Still down: the website.');
});

test('R-1245: every mix of the 5 parts gives whole sentences of 120 letters at most, with no web address and no order', () => {
  const row = { badSince: Date.UTC(2026, 11, 24, 7, 8), goodSince: Date.UTC(2026, 11, 28, 7, 8) };
  const parts = ['site', 'panel', 'data', 'signin', 'join'];
  const kinds = ['down', 'still', 'back', 'open', 'good'];
  for (let i = 0; i < kinds.length ** parts.length; i++) {
    const of = Object.fromEntries(parts.map((p, n) => [p, kinds[Math.floor(i / kinds.length ** n) % kinds.length]]));
    const rows = (kind) => Object.fromEntries(parts.filter((p) => of[p] === kind).map((p) => [p, row]));
    const m = outageMail({ down: rows('down'), still: rows('still'), back: rows('back'), bad: parts.filter((p) => ['down', 'still'].includes(of[p])), open: parts.filter((p) => of[p] === 'open') });
    if (!m) continue;
    assert.ok(m.alert.length <= 120 && /^[A-Z0-9].*\.$/.test(m.alert) && !/http|Tell Claude|TEST|undefined/.test(m.alert), m.alert);
  }
});

test('two kinds in one check: one email, the new stop first', () => {
  const m = outageMail({ down: { site: { badSince: T0 } }, still: {}, back: { panel: { badSince: T0, goodSince: T0 + 20 * MIN } }, bad: ['site'] });
  assert.equal(m.subject, 'MettleUp is down: the website');
  assert.equal(m.text.split('\n').length, 2);
  assert.match(m.text, /\nThe gym panel: down for about 20 minutes\. Not good now: the website\.$/);
});

// ------------------------------------------------------------------ whole checks

test('a good day: 5 asks, no write, one log line; the key goes only to the gym server', async () => {
  const w = hq();
  await w.check(at(0));
  assert.deepEqual(w.asked.map((a) => a.key).sort(), ['data', 'join', 'panel', 'signin', 'site']);
  assert.equal(w.writes, 0);
  assert.deepEqual(w.lines, ['[outage-alarm] site ok, panel ok, data ok, signin ok, join ok']);
  for (const a of w.asked) assert.equal(Boolean(a.init.headers.apikey), a.key === 'data' || a.key === 'signin', a.key);
});

test('a part stops: asked twice in each check, told after the second check, one email for all parts', async () => {
  const w = hq();
  assert.deepEqual(await w.check(at(0), 'panel', 'data'), []);
  assert.equal(w.asked.length, 7);
  assert.deepEqual(w.waits, [5000]);
  assert.deepEqual(w.lines, ['[outage-alarm] site ok, panel BAD, data BAD, signin ok, join ok']);
  assert.deepEqual(await w.check(at(1), 'panel', 'data'), ['MettleUp is down: the gym panel and the gym server']);
  assert.deepEqual(await w.check(at(2), 'panel', 'data'), ['MettleUp is down: the gym panel and the gym server']);
  await w.check(at(3));
  assert.equal((await w.check(at(4))).at(-1), 'MettleUp works again');
  assert.match(w.mails.at(-1).text, /down for about 30 minutes/);
});

test('a slow first answer: the second, 5 seconds later, is good, so the check is good', async () => {
  const w = hq();
  const real = w.fetchImpl;
  let first = true;
  w.fetchImpl = async (url, init) => {
    if (String(url) === 'https://mettleup.fit/' && first) {
      first = false;
      throw new TypeError('fetch failed');
    }
    return real(url, init);
  };
  await w.check(at(0));
  assert.equal(w.entry(), null);
});

test('200 with the wrong page is bad: a sign-in wall, an error page, an object in place of a list', async () => {
  for (const [url, key] of [['https://mettleup.fit/', 'site'], ['https://app.mettleup.fit/', 'panel'], ['https://app.mettleup.fit/sb/rest/v1/gyms?select=gym_id&limit=1', 'data']]) {
    const w = hq();
    const real = w.fetchImpl;
    w.fetchImpl = async (u, init) => (String(u) === url ? new Response('{"code":"XX000"}', { status: 200 }) : real(u, init));
    await w.check(at(0));
    assert.deepEqual(Object.keys(w.entry().parts), [key]);
  }
});

test('F564 the join page: it must open AND ask the gym server; the page alone is not enough', async () => {
  const url = 'https://app.mettleup.fit/j/000000';
  for (const [text, status, bad] of [
    ['<html><script>window.__GYM__=null;</script></html>', 404, false],
    ['<html><script>window.__GYM__={"gymName":"Made by hand"};</script></html>', 200, false], // never a false alarm
    ['<html>no gym answer in the page</html>', 200, true], // the page opens, but the gym server did not answer in 3 seconds
    ['Not found', 404, true], // the address is gone
    ['error 1101', 500, true],
  ]) {
    const w = hq();
    const real = w.fetchImpl;
    w.fetchImpl = async (u, init) => (String(u) === url ? new Response(text, { status }) : real(u, init));
    await w.check(at(0));
    assert.deepEqual(Object.keys(w.entry()?.parts ?? {}), bad ? ['join'] : [], text);
  }
  assert.equal(outageMail({ down: { join: { badSince: T0 } }, still: {}, back: {} }).subject, 'MettleUp is down: the join page');
});

test('two parts, one bad check each: no email', async () => {
  const w = hq();
  await w.check(at(0), 'site');
  assert.deepEqual(await w.check(at(1), 'data'), []);
});

test('a big fault after a small one sends its own email', async () => {
  const w = hq();
  await w.check(at(0), 'signin');
  await w.check(at(1), 'signin');
  await w.check(at(6), 'signin', 'panel');
  assert.deepEqual(await w.check(at(7), 'signin', 'panel'), ['MettleUp is down: the member sign-in', 'MettleUp is down: the gym panel']);
});

test('two runs closer than 8 minutes are one check', async () => {
  const w = hq();
  await w.check(at(0), 'site');
  assert.deepEqual(await w.check(at(0) + 2 * MIN, 'site'), []);
  assert.equal(w.entry().parts.site.last, 'b');
});

test('Cloudflare refuses the email: the next check tries again (KV takes one write a second)', async () => {
  const w = hq();
  await w.check(at(0), 'site');
  w.mailFails = true;
  await w.check(at(1), 'site');
  assert.equal(w.waits.at(-1), 1100);
  assert.equal(w.entry().parts.site.told, false);
  w.mailFails = false;
  assert.deepEqual(await w.check(at(2), 'site'), ['MettleUp is down: the website']);
  assert.match(w.mails[0].text, /^Since 23 Dec 2026, 10:48 am/);
  await w.check(at(3));
  w.mailFails = true;
  await w.check(at(4));
  assert.equal(w.entry().parts.site.told, true);
  w.mailFails = false;
  assert.equal((await w.check(at(5))).at(-1), 'MettleUp works again');
  assert.match(w.mails.at(-1).text, /about 30 minutes/); // to the first good check, not to the email
});

test('the time in the email is the start of this trouble, not of an old short one', () => {
  assert.equal(walk('bgggbb').row.badSince, at(4));
  assert.equal(walk('bgbgb').row.badSince, at(0)); // now and then, all one trouble
  assert.equal(walk('bbgb').row.badSince, at(0)); // told and not yet back
});

test('"MettleUp works again" only when all 5 parts are good', async () => {
  const w = hq();
  // The gym server: told, back, and then bad again inside its 2 quiet hours. The website: told and back in that time.
  for (const [n, ...down] of [[0, 'data'], [1, 'data'], [2], [3], [4, 'site'], [5, 'site', 'data'], [6, 'data'], [7, 'data']]) await w.check(at(n), ...down);
  assert.deepEqual(w.mails.map((m) => m.subject), ['MettleUp is down: the gym server', 'MettleUp works again', 'MettleUp is down: the website', 'Works again: the website']);
  assert.match(w.mails.at(-1).text, /Not good now: the gym server\.$/);
});

test('written first, then sent: when only the write fails, no email goes', async () => {
  const w = hq();
  await w.check(at(0), 'site');
  w.env.BACKUP.put = async () => { throw new Error('KV PUT failed: daily limit'); };
  for (const n of [1, 2, 3]) assert.deepEqual(await w.check(at(n), 'site'), []);
});

test('a part that never answers is bad after its time limit', async () => {
  const w = hq();
  const real = w.fetchImpl;
  w.fetchImpl = (url, init) => (String(url) === 'https://mettleup.fit/'
    ? new Promise((_, no) => {
      const keepAlive = setInterval(() => {}, 1000);
      init.signal.addEventListener('abort', () => { clearInterval(keepAlive); no(new Error('aborted')); });
    })
    : real(url, init));
  await logged(() => runOutageAlarm(w.env, { fetchImpl: w.fetchImpl, now: at(0), wait: async () => {}, askMs: 20 }));
  assert.deepEqual(Object.keys(w.entry().parts), ['site']);
});

test('KV does not answer: no email, a log line, nothing thrown', async () => {
  const w = hq();
  await w.check(at(0), 'site');
  w.kvRefuses = true;
  assert.deepEqual(await w.check(at(1), 'site'), []);
  assert.ok(w.lines.some((l) => l.startsWith('[outage-alarm] failed')));
});

test('a strange entry never stops the check', async () => {
  const w = hq();
  w.data.set(OUTAGE_KEY, JSON.stringify({ parts: { nobody: { last: 'bb' }, site: null } }));
  await w.check(at(0), 'site');
  assert.deepEqual(Object.keys(w.entry().parts), ['site']);
});

test('a test by hand: two TEST emails go once, and the entry is gone', async () => {
  const w = hq();
  w.data.set(OUTAGE_KEY, '{"test":true}');
  assert.deepEqual(await w.check(at(0)), ['TEST: MettleUp is down: the website', 'TEST: MettleUp works again']);
  assert.match(w.mails[1].text, /12 minutes/);
  assert.equal(w.entry(), null);
  // R-1245: his devices get the first one only: two alerts are more calls than this minute has.
  const again = hq();
  const rings = await withPhone(again);
  again.data.set(OUTAGE_KEY, '{"test":true}');
  await again.check(at(0));
  assert.deepEqual([again.mails.length, rings.length], [2, 1]);
  assert.equal((await w.check(at(1))).length, 2);
});

// ------------------------------------------------------------------ the every-minute run

const EVERY = { FCM_SERVICE_ACCOUNT: '', SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key' };

test('it runs in the minutes that end in 8 only, and not without KV or an address', async () => {
  assert.equal(outageAlarmDue(T0), true);
  for (const m of [1, 5, 7, 9]) assert.equal(outageAlarmDue(T0 + m * MIN), false, `+${m}`);
  assert.equal(outageAlarmOn({ BACKUP: {}, PANEL_ORIGIN: 'https://app.mettleup.fit' }), true);
  assert.equal(outageAlarmOn({ BACKUP: {} }), false);
  assert.equal(outageAlarmOn({ PANEL_ORIGIN: 'https://app.mettleup.fit' }), false);
  const w = hq();
  await logged(() => everyMinute(w.env, { fetchImpl: w.fetchImpl, now: () => T0 + 5 * MIN }));
  assert.equal(w.asked.filter((a) => a.key).length, 0);
  await logged(() => everyMinute(w.env, { fetchImpl: w.fetchImpl, now: () => T0 }));
  assert.equal(w.asked.filter((a) => a.key).length, 5);
});

test('the pop-ups of that minute go before the check, with 10 calls less to use', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const account = { type: 'service_account', project_id: 'forgeai-d7eea', client_email: 'push@forgeai-d7eea.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: 'https://oauth2.googleapis.com/token' };
  const page = { jobId: 'j1', kind: 'message', refId: '11111111-1111-1111-1111-111111111111', gymId: 'g1', gymName: 'QA Gym', title: 'Closed on Sunday', body: 'Diwali', msgKind: 'closed', last: true, tokens: ['phone-1'] };
  const maxAt = {};
  for (const now of [T0, T0 + MIN]) {
    const w = hq();
    Object.assign(w.env, EVERY, { FCM_SERVICE_ACCOUNT: JSON.stringify(account) });
    const order = [];
    const pages = [page];
    const fetchImpl = async (url, init) => {
      const u = String(url);
      if (u.startsWith('https://oauth2.googleapis.com/')) return new Response(JSON.stringify({ access_token: 'at-1', expires_in: 3599 }), { status: 200 });
      if (u.startsWith('https://fcm.googleapis.com/')) {
        order.push('pop-up');
        return new Response('{"name":"x"}', { status: 200 });
      }
      if (PAGES[u]) {
        order.push('check');
        return w.fetchImpl(url, init);
      }
      if (u.endsWith('/rpc/hq_push_next')) {
        maxAt[now] ??= JSON.parse(init.body).p_max;
        return new Response(JSON.stringify(pages.shift() ?? null), { status: 200 });
      }
      return new Response(JSON.stringify({ notes: [] }), { status: 200 });
    };
    const { result } = await logged(() => everyMinute(w.env, { fetchImpl, now: () => now }));
    assert.equal(result.sent, 1);
    assert.deepEqual(order, now === T0 ? ['pop-up', 'check', 'check', 'check', 'check', 'check'] : ['pop-up']);
  }
  // The first of the two runs also pays one call for the access token.
  assert.ok(maxAt[T0 + MIN] - maxAt[T0] >= OUTAGE_CALLS + RING_CALLS - 3, `${maxAt[T0]} and ${maxAt[T0 + MIN]}`);
});

for (const [name, first] of [['', 'hq_panel_push_instant'], [', also in the first storage check (R-1187)', 'hq_system']]) test(`the gym server hangs before the pop-ups: the check still runs${name}`, async () => {
  const w = hq();
  if (first === 'hq_system') w.data.delete(ROOM[0]);
  // The staff alerts are the first job that asks the gym server; they need their key.
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  Object.assign(w.env, EVERY, { VAPID_PRIVATE_JWK: JSON.stringify(privateKey.export({ format: 'jwk' })) });
  const hanging = [];
  let letGo;
  const hang = new Promise((r) => { letGo = r; });
  let done;
  const checked = new Promise((r) => { done = r; });
  const fetchImpl = async (url, init) => {
    if (PAGES[String(url)]) {
      const answer = w.fetchImpl(url, init);
      if (w.asked.length === 5) done();
      return answer;
    }
    hanging.push(String(url).split('/').at(-1));
    await hang;
    return new Response('{"notes":[]}', { status: 200 });
  };
  await logged(async () => {
    const run = everyMinute(w.env, { fetchImpl, now: () => T0, outageWaitMs: 20 });
    const late = setTimeout(done, 3000); // else a check that never starts leaves this test without an answer
    await checked;
    clearTimeout(late);
    const askedWhileHanging = w.asked.length;
    letGo();
    await run;
    assert.equal(hanging[0], first);
    assert.equal(askedWhileHanging, 5);
  });
  assert.equal(w.asked.length, 5); // once, not again after the pop-ups
});

test('R-1238: an outage rings the phone, also when the email is refused; that email goes out when it can', async () => {
  const w = hq();
  const rings = await withPhone(w);
  w.mailFails = true;
  await w.check(at(0), 'site');
  await w.check(at(1), 'site');
  await w.check(at(2), 'site');
  assert.deepEqual([w.mails.length, rings.length], [0, 1], 'rung once, not every 10 minutes');
  w.mailFails = false;
  assert.deepEqual(await w.check(at(3), 'site'), ['MettleUp is down: the website']);
  await w.check(at(4));
  assert.deepEqual(await w.check(at(5)), ['MettleUp is down: the website', 'MettleUp works again']);
  assert.equal(rings.length, 2);
});

test('R-1238: HQ shows what is down, from the email until "works again"; one bad check shows nothing', async () => {
  const w = hq();
  await w.check(at(0), 'site', 'panel');
  assert.equal(await outageState(w.env), undefined);
  await w.check(at(1), 'site', 'panel');
  const d = { outage: await outageState(w.env) };
  assert.deepEqual(needsLines(d, at(1)), [{
    key: 'outage', n: 1, tone: 'bad', href: '#needs',
    words: 'MettleUp is down since 23 Dec 2026, 10:48: the website and the gym panel. Members or gyms may not be able to use it now. Tell Claude: outage, site, panel.',
  }]);
  assert.equal(needsTotal(d, at(1)), 1);
  assert.deepEqual([needsRose({}, d).length, needsRose(d, d).length], [1, 0]);
  await w.check(at(2));
  await w.check(at(3));
  assert.equal(await outageState(w.env), undefined);
  w.kvRefuses = true;
  assert.equal((await logged(() => outageState(w.env))).result, undefined);
  for (const odd of [null, {}, { keys: [], names: '', since: 'x' }, { keys: ['site'], names: 'the website', since: 'x' }]) assert.deepEqual(needsLines({ outage: odd }), []);
});
