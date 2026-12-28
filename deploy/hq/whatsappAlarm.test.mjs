// node --test deploy/hq/whatsappAlarm.test.mjs. F551 (R-1223): when WhatsApp stops, an email tells the owner.
// KV, the panel and the email sender are stand-ins; nothing real is reached. One test for each row of design.md B.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { mock, test } from 'node:test';

import { backMail, DOWN_KEY, REPLIES_KEY, runWhatsappAlarm, stoppedMail, whatsappAlarmDue, whatsappAlarmOn, whatsappState } from './whatsappAlarm.js';
import { RING_CALLS } from './alarmPhones.js';
import { withPhone } from './alarmPhoneFixture.mjs';
import { everyMinute } from './worker.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const T0 = Date.UTC(2026, 11, 23, 6, 5, 0); // 23 Dec 2026, 11:35 am India time
mock.timers.enable({ apis: ['Date'], now: T0 }); // the code under test sees the same day as the tests (TF-097)
const HEARD = T0 - 41 * MIN; // 10:54 am
const FINE = { on: true, down: null, replies: null, sure: true, keyOk: true, heardAt: HEARD };
const SILENT = { ...FINE, down: 'silent' };
const SETUP = { ...FINE, down: 'setup', sure: false, keyOk: false, heardAt: null };

const quietly = async (fn) => {
  const keep = [console.log, console.warn, console.error];
  console.log = console.warn = console.error = () => {};
  try {
    return await fn();
  } finally {
    [console.log, console.warn, console.error] = keep;
  }
};

/** HQ with a KV store, a panel that says `answer`, and a mail box. */
// The every-minute run also holds the hourly storage check (R-1187, room.js). With a record it asks only at minute 5.
const ROOM = ['room/last', JSON.stringify({ firstTryAt: '2026-12-23T00:05:00.000Z', at: '2026-12-23T05:05:00.000Z', storeLevel: 0, fileLevel: 0 })];

function hq() {
  const w = { data: new Map([ROOM]), writes: 0, mails: [], answer: FINE, kvRefuses: false, mailFails: false, asked: [], waits: 0 };
  const change = (fn) => async (...a) => {
    if (w.kvRefuses) throw new Error('KV put failed');
    w.writes += 1;
    fn(...a);
  };
  const alarmPut = change((k, v) => w.data.set(k, v));
  w.env = {
    PANEL_ORIGIN: 'https://app.mettleup.fit',
    BACKUP: {
      get: async (k, type) => (w.data.has(k) ? (type === 'json' ? JSON.parse(w.data.get(k)) : w.data.get(k)) : null),
      put: (k, v) => (k === ROOM[0] ? w.data.set(k, v) : alarmPut(k, v)), // `writes` counts the alarm's own
      delete: change((k) => w.data.delete(k)),
    },
    ALARM_MAIL: {
      send: async (m) => {
        if (w.mailFails) throw Object.assign(new Error('refused'), { code: 'E_LIMIT' });
        w.mails.push(m);
      },
    },
  };
  w.fetchImpl = async (url) => {
    w.asked.push(String(url));
    if (w.answer instanceof Error) throw w.answer;
    if (w.answer instanceof Response) return w.answer.clone();
    return new Response(JSON.stringify(w.answer), { status: 200 });
  };
  w.run = (answer, now) => {
    w.answer = answer;
    return quietly(() => runWhatsappAlarm(w.env, { fetchImpl: w.fetchImpl, now, wait: async () => { w.waits += 1; } }));
  };
  w.entry = (key = DOWN_KEY) => (w.data.has(key) ? JSON.parse(w.data.get(key)) : null);
  w.subjects = () => w.mails.map((m) => m.subject);
  return w;
}

/** Bad twice, 10 minutes apart: the first email is out at T0 + 10 minutes. */
async function told(answer = SILENT) {
  const w = hq();
  await w.run(answer, T0);
  await w.run(answer, T0 + 10 * MIN);
  assert.equal(w.mails.length, 1);
  return w;
}

test('all is well: the panel is asked once, nothing is written, no email', async () => {
  const w = hq();
  assert.equal((await w.run(FINE, T0)).calls, 1);
  assert.deepEqual(w.asked, ['https://app.mettleup.fit/api/whatsapp/status']);
  assert.equal(w.writes, 0);
  assert.equal(w.mails.length, 0);
});

test('bad, first time: it is noted, no email; the next check is good: still no email', async () => {
  const w = hq();
  await w.run(SETUP, T0);
  assert.equal(w.entry().badSince, T0);
  assert.equal(w.entry().badRuns, 1);
  await w.run(FINE, T0 + 10 * MIN);
  await w.run(SETUP, T0 + 20 * MIN);
  assert.equal(w.mails.length, 0, 'bad, good, bad is not 2 in a row');
});

test('bad, second time: one email with the last message in India time and what to do; then quiet', async () => {
  const w = await told();
  assert.equal(w.mails[0].subject, 'WhatsApp stopped');
  assert.equal(w.mails[0].text, 'People tried to verify with WhatsApp, but no message has reached MettleUp since 23 Dec 2026, 10:54 am (India time). '
    + 'New members cannot join, and owners cannot reset their PIN. 1. Tell Claude: whatsapp alarm, silent. '
    + '2. Look at WhatsApp Manager on business.facebook.com for a warning on the number.');
  const writes = w.writes;
  for (let i = 2; i < 20; i++) await w.run(SILENT, T0 + i * 10 * MIN);
  assert.equal(w.mails.length, 1);
  assert.equal(w.writes, writes, 'nothing changes, nothing is written');
});

test('a second run close to the first does not count as the second time', async () => {
  const w = hq();
  await w.run(SILENT, T0);
  await w.run(SILENT, T0 + 7 * MIN);
  assert.equal(w.mails.length, 0);
  await w.run(SILENT, T0 + 8 * MIN);
  assert.equal(w.mails.length, 1);
});

test('the words of each fault', async () => {
  const cannot = 'New members cannot join, and owners cannot reset their PIN.';
  const words = {
    setup: ['WhatsApp stopped', `MettleUp cannot verify with WhatsApp: a setting is missing on our server. ${cannot} Tell Claude: whatsapp alarm, setup.`],
    database: ['WhatsApp stopped', `MettleUp cannot verify with WhatsApp: our small database does not answer. ${cannot} Tell Claude: whatsapp alarm, database.`],
    number: ['WhatsApp stopped', `Meta says that the MettleUp number is not connected. ${cannot} 1. Tell Claude: whatsapp alarm, number. 2. Look at WhatsApp Manager on business.facebook.com.`],
  };
  for (const [down, [subject, text]] of Object.entries(words)) {
    const w = await told({ ...FINE, down });
    assert.deepEqual([w.mails[0].subject, w.mails[0].text], [subject, text]);
  }
  const r = await told({ ...FINE, replies: 'token' });
  assert.deepEqual([r.mails[0].subject, r.mails[0].text], ['WhatsApp replies stopped',
    'Members can still verify, but MettleUp cannot answer them in WhatsApp. The key for WhatsApp ended or was removed. Tell Claude: whatsapp alarm, token.']);
  const long = await told({ ...SILENT, heardAt: null });
  assert.match(long.mails[0].text, /no message has reached MettleUp in the last 2 days\. New members/);
});

test('R-1245: the short words of the alert of each fault, a day later, and when it works again', () => {
  const at = Date.UTC(2026, 11, 23, 5, 24);
  const say = (...a) => stoppedMail(...a).alert;
  assert.equal(say('setup', null), 'WhatsApp does not work, so new members cannot join.');
  assert.equal(say('number', null, true), 'WhatsApp still does not work, so new members cannot join.');
  assert.equal(say('silent', at), 'No WhatsApp message has reached MettleUp since 23 Dec, 10:54 am. New members may not be able to join.');
  assert.equal(say('silent', null, true), 'Still no WhatsApp message has reached MettleUp in the last 2 days. New members may not be able to join.');
  assert.equal(say('token', null), 'MettleUp cannot answer members in WhatsApp.');
  assert.equal(say('token', null, true), 'MettleUp still cannot answer members in WhatsApp.');
  assert.equal(backMail(12 * MIN).alert, 'WhatsApp works again. It was broken for about 12 minutes.');
  assert.equal(backMail(12 * MIN, true).alert, 'WhatsApp works again. Members can join again, but MettleUp cannot answer them yet.');
  for (const why of ['setup', 'database', 'silent', 'number', 'token']) for (const still of [false, true]) assert.ok(say(why, at, still).length <= 120);
});

test('KV refuses the write: no email (it would come every 10 minutes)', async () => {
  const w = hq();
  await w.run(SILENT, T0);
  w.kvRefuses = true;
  await w.run(SILENT, T0 + 10 * MIN);
  assert.equal(w.mails.length, 0);
  w.kvRefuses = false;
  await w.run(SILENT, T0 + 20 * MIN);
  assert.equal(w.mails.length, 1);
});

test('the send fails: HQ shows it, and the next run tries again', async () => {
  const w = hq();
  await w.run(SILENT, T0);
  w.mailFails = true;
  await w.run(SILENT, T0 + 10 * MIN);
  assert.equal(w.entry().told, false);
  assert.equal(w.waits, 1, 'KV takes one write a second for one key');
  assert.equal((await whatsappState(w.env)).down, 'silent');
  w.mailFails = false;
  await w.run(SILENT, T0 + 20 * MIN);
  assert.deepEqual(w.subjects(), ['WhatsApp stopped']);
  await w.run(SILENT, T0 + 30 * MIN);
  assert.equal(w.mails.length, 1);
});

test('still broken after 24 hours: one reminder, then one a day', async () => {
  const w = await told();
  const sent = T0 + 10 * MIN;
  await w.run(SILENT, sent + 24 * HOUR - 10 * MIN);
  assert.equal(w.mails.length, 1);
  await w.run(SILENT, sent + 24 * HOUR);
  await w.run(SILENT, sent + 24 * HOUR + 10 * MIN);
  assert.deepEqual(w.subjects(), ['WhatsApp stopped', 'Still: WhatsApp stopped']);
  assert.match(w.mails[1].text, /^People tried to verify/);
  // A reminder that could not go is tried again in 10 minutes.
  w.mailFails = true;
  await w.run(SILENT, sent + 48 * HOUR);
  w.mailFails = false;
  await w.run(SILENT, sent + 48 * HOUR + 10 * MIN);
  assert.equal(w.mails.length, 3);
});

test('no answer, or a strange answer: nothing changes, no email', async () => {
  const strange = [new Error('no answer'), new Response('Bad gateway', { status: 502 }), new Response('<html>', { status: 200 }), new Response('Not found', { status: 404 }),
    {}, [], { on: 'yes' }, { on: true }, { ...FINE, down: 'new-word' }, { ...FINE, replies: 'x' }, { ...FINE, heardAt: 'now' }];
  const fresh = hq();
  for (const a of strange) await fresh.run(a, T0);
  assert.equal(fresh.writes, 0);
  const w = await told(SETUP);
  const before = w.entry();
  for (let i = 0; i < strange.length; i++) await w.run(strange[i], T0 + (20 + i * 10) * MIN);
  assert.deepEqual(w.entry(), before);
  assert.equal(w.mails.length, 1);
});

test('after "silent": a quiet gym is not "works again"; a new message is, at once', async () => {
  const w = await told();
  const before = w.entry();
  await w.run(FINE, T0 + 20 * MIN);
  await w.run({ ...FINE, heardAt: null, sure: false }, T0 + 50 * HOUR);
  await w.run({ ...FINE, heardAt: null, sure: true }, T0 + 51 * HOUR);
  assert.deepEqual(w.entry(), before);
  assert.equal(w.mails.length, 1);
  await w.run({ ...FINE, heardAt: T0 + 52 * HOUR }, T0 + 52 * HOUR + 5 * MIN);
  assert.deepEqual(w.subjects(), ['WhatsApp stopped', 'WhatsApp works again']);
  assert.equal(w.mails[1].text, 'It was broken for about 53 hours.', 'from the last message (HEARD), not from our first bad check');
  assert.equal((await whatsappState(w.env)).down, null);
});

test('after "silent" another fault for a moment does not make a quiet gym "works again"', async () => {
  const w = await told();
  await w.run({ ...SETUP, down: 'database' }, T0 + 20 * MIN);
  await w.run(FINE, T0 + 30 * MIN);
  await w.run(FINE, T0 + 40 * MIN);
  assert.equal(w.mails.length, 1);
});

test('another fault: gone 2 times in a row, then one email; a blind Meta does not hold it back', async () => {
  const w = await told(SETUP);
  const blind = { ...FINE, sure: false };
  await w.run(blind, T0 + 20 * MIN);
  assert.equal(w.mails.length, 1);
  await w.run(SETUP, T0 + 30 * MIN);
  await w.run(blind, T0 + 40 * MIN);
  assert.equal(w.mails.length, 1, 'good, bad, good is not 2 in a row');
  await w.run(blind, T0 + 50 * MIN);
  assert.deepEqual(w.subjects(), ['WhatsApp stopped', 'WhatsApp works again']);
  assert.equal(w.mails[1].text, 'It was broken for about 50 minutes.');
  await w.run(blind, T0 + 60 * MIN);
  assert.equal(w.mails.length, 2);
});

test('silent: HQ and both emails use the time of the last message, also after our row of it is gone', async () => {
  const w = await told();
  assert.equal(w.entry().heardAt, HEARD);
  assert.equal((await whatsappState(w.env)).since, new Date(HEARD).toISOString());
  // Two days later the clean-up took the row: the reminder still names the same time.
  await w.run({ ...SILENT, heardAt: null }, T0 + 49 * HOUR);
  assert.equal(w.mails[1].subject, 'Still: WhatsApp stopped');
  assert.match(w.mails[1].text, /since 23 Dec 2026, 10:54 am \(India time\)/);
  assert.equal((await whatsappState(w.env)).since, new Date(HEARD).toISOString());
});

test('a message that came just before our first bad check still ends "silent" (the panel keeps its rows 60 seconds)', async () => {
  const w = await told();
  await w.run({ ...FINE, heardAt: T0 - 30_000 }, T0 + 20 * MIN);
  assert.deepEqual(w.subjects(), ['WhatsApp stopped', 'WhatsApp works again']);
});

test('told of "silent", another fault on top and a new message: the reminder does not swallow the message', async () => {
  const w = await told();
  await w.run({ ...FINE, down: 'number', heardAt: T0 + 20 * HOUR }, T0 + 25 * HOUR);
  assert.equal(w.mails.length, 2);
  await w.run({ ...FINE, heardAt: T0 + 20 * HOUR }, T0 + 26 * HOUR);
  assert.equal(w.subjects().at(-1), 'WhatsApp works again');
});

test('the replies are back as soon as Meta takes the key, also when it will not say how the number is', async () => {
  const w = await told({ ...FINE, replies: 'token', sure: false, keyOk: false });
  const taken = { ...FINE, sure: false, keyOk: true };
  await w.run(taken, T0 + 20 * MIN);
  await w.run(taken, T0 + 30 * MIN);
  assert.deepEqual(w.subjects(), ['WhatsApp replies stopped', 'WhatsApp works again']);
  assert.equal((await whatsappState(w.env)).replies, null);
});

test('"works again" while the replies are still broken: the email says so', async () => {
  const more = ' Members can verify again, but MettleUp still cannot answer them in WhatsApp (tell Claude: whatsapp alarm, token).';
  const w = await told({ ...SETUP, replies: null });
  await w.run({ ...FINE, replies: 'token', keyOk: false }, T0 + 20 * MIN);
  await w.run({ ...FINE, replies: 'token', keyOk: false }, T0 + 30 * MIN);
  assert.equal(w.mails.find((m) => m.subject === 'WhatsApp works again').text, `It was broken for about 30 minutes.${more}`);
  // Meta did not answer this time: the replies line is still open, so it is still said.
  const x = hq();
  const both = { ...SETUP, replies: 'token' };
  await x.run(both, T0);
  await x.run(both, T0 + 10 * MIN);
  const blind = { ...FINE, sure: false, keyOk: false };
  await x.run(blind, T0 + 20 * MIN);
  await x.run(blind, T0 + 30 * MIN);
  assert.equal(x.mails.at(-1).subject, 'WhatsApp works again');
  assert.ok(x.mails.at(-1).text.endsWith(more));
});

test('faults that only Meta can clear (number, token): "I could not ask" is not good news', async () => {
  for (const bad of [{ ...FINE, down: 'number' }, { ...FINE, replies: 'token', sure: false, keyOk: false }]) {
    const w = await told(bad);
    for (let i = 2; i < 6; i++) await w.run({ ...FINE, sure: false, keyOk: false }, T0 + i * 10 * MIN);
    assert.equal(w.mails.length, 1);
    await w.run(FINE, T0 + 60 * MIN);
    await w.run(FINE, T0 + 70 * MIN);
    assert.equal(w.subjects()[1], 'WhatsApp works again');
  }
});

test('the "works again" email fails: it is tried again', async () => {
  const w = await told(SETUP);
  await w.run(FINE, T0 + 20 * MIN);
  w.mailFails = true;
  await w.run(FINE, T0 + 30 * MIN);
  assert.equal(w.mails.length, 1);
  w.mailFails = false;
  await w.run(FINE, T0 + 40 * MIN);
  assert.equal(w.subjects()[1], 'WhatsApp works again');
});

test('broken, good and broken again on one day: the red line, no second pair of emails until 24 hours are over', async () => {
  const w = await told(SETUP);
  await w.run(FINE, T0 + 20 * MIN);
  await w.run(FINE, T0 + 30 * MIN);
  assert.equal(w.mails.length, 2);
  await w.run(SETUP, T0 + 40 * MIN);
  await w.run(SETUP, T0 + 50 * MIN);
  assert.equal(w.mails.length, 2);
  assert.equal((await whatsappState(w.env)).down, 'setup');
  await w.run(FINE, T0 + 60 * MIN);
  await w.run(FINE, T0 + 70 * MIN);
  assert.equal(w.mails.length, 2, 'nobody was told of the second one, so no "works again"');
  await w.run(SETUP, T0 + 80 * MIN);
  await w.run(SETUP, T0 + 90 * MIN);
  await w.run(SETUP, T0 + 10 * MIN + 24 * HOUR);
  assert.deepEqual(w.subjects(), ['WhatsApp stopped', 'WhatsApp works again', 'WhatsApp stopped']);
});

test('after a stopped/works-again pair, a different fault on the same day sends its own email; each fault once a day', async () => {
  const w = await told(SETUP);
  let at = T0 + 10 * MIN;
  const twice = async (answer) => {
    for (let i = 0; i < 2; i++) await w.run(answer, (at += 10 * MIN));
  };
  await twice(FINE);
  const database = { ...SETUP, down: 'database' };
  await twice(database);
  assert.deepEqual(w.subjects(), ['WhatsApp stopped', 'WhatsApp works again', 'WhatsApp stopped']);
  assert.match(w.mails[2].text, /our small database does not answer/);
  await twice(FINE);
  assert.equal(w.mails.length, 4);
  // Both had their pair today: neither the first nor the second fault sends again.
  await twice(SETUP);
  await twice(FINE);
  await twice(database);
  assert.equal(w.mails.length, 4);
  assert.equal((await whatsappState(w.env)).down, 'database');
});

test('replies stopped first, then everything: the big email goes with no wait', async () => {
  const w = await told({ ...FINE, replies: 'token' });
  const both = { ...SILENT, replies: 'token' };
  await w.run(both, T0 + 20 * MIN);
  await w.run(both, T0 + 30 * MIN);
  assert.deepEqual(w.subjects(), ['WhatsApp replies stopped', 'WhatsApp stopped']);
  // The replies are back, but messages still do not come: no email that says "works again".
  for (let i = 4; i < 8; i++) await w.run(SILENT, T0 + i * 10 * MIN);
  assert.equal(w.mails.length, 2);
  assert.equal(w.entry(REPLIES_KEY).told, true);
});

test('an entry set by hand with test: true: the real words once with "TEST: ", then the entry is gone', async () => {
  const w = hq();
  w.data.set(DOWN_KEY, JSON.stringify({ badSince: T0 - 20 * MIN, why: 'silent', badRuns: 1, checkedAt: T0 - 10 * MIN, told: false, test: true }));
  await w.run(FINE, T0);
  assert.deepEqual(w.subjects(), ['TEST: WhatsApp stopped']);
  assert.match(w.mails[0].text, /^People tried to verify with WhatsApp/);
  assert.equal(w.entry(), null);
  await w.run(FINE, T0 + 10 * MIN);
  assert.equal(w.mails.length, 1);
});

test('an entry set by hand to told, before the last message: "works again" comes (task 2.4)', async () => {
  const w = hq();
  w.data.set(DOWN_KEY, JSON.stringify({ badSince: HEARD - 30 * MIN, why: 'silent', badRuns: 2, checkedAt: T0 - 30 * MIN, told: true, mailedAt: T0 - 30 * MIN }));
  await w.run(FINE, T0);
  assert.deepEqual(w.subjects(), ['WhatsApp works again']);
});

test('switched off on purpose: both alarms are cleared with no email, HQ says so; on again is a clean start', async () => {
  const w = hq();
  await w.run({ ...SETUP, replies: 'token' }, T0);
  await w.run({ ...SETUP, replies: 'token' }, T0 + 10 * MIN);
  assert.deepEqual(w.subjects(), ['WhatsApp stopped', 'WhatsApp replies stopped']);
  await w.run({ on: false }, T0 + 20 * MIN);
  assert.equal(w.entry(REPLIES_KEY), null);
  assert.deepEqual(await whatsappState(w.env), { on: false });
  const writes = w.writes;
  await w.run({ on: false }, T0 + 30 * MIN);
  assert.equal(w.writes, writes, 'written once');
  await w.run(FINE, T0 + 40 * MIN);
  assert.equal(w.entry(), null);
  assert.deepEqual(await whatsappState(w.env), { on: true, down: null, replies: null, since: null });
  assert.equal(w.mails.length, 2);
});

test('what HQ shows: nothing after one bad check, the fault after two', async () => {
  const w = hq();
  await w.run(SETUP, T0);
  assert.deepEqual(await whatsappState(w.env), { on: true, down: null, replies: null, since: null });
  await w.run(SETUP, T0 + 10 * MIN);
  assert.deepEqual(await whatsappState(w.env), { on: true, down: 'setup', replies: null, since: new Date(T0).toISOString() });
  assert.equal(await quietly(() => whatsappState({ BACKUP: { get: async () => { throw new Error('KV down'); } } })), undefined);
  assert.equal(await whatsappState({}), undefined);
});

test('no panel address or no store: nothing is asked; a broken store never throws', async () => {
  const w = hq();
  assert.deepEqual(await runWhatsappAlarm({ BACKUP: w.env.BACKUP }, { fetchImpl: w.fetchImpl, now: T0 }), { calls: 0 });
  assert.deepEqual(await runWhatsappAlarm({ PANEL_ORIGIN: 'https://app.mettleup.fit' }, { fetchImpl: w.fetchImpl, now: T0 }), { calls: 0 });
  w.env.BACKUP.get = async () => { throw new Error('KV down'); };
  assert.equal((await w.run(SILENT, T0)).calls, 1);
});

test('the every-minute run: at :05, :15 ... only', async () => {
  assert.equal(whatsappAlarmDue(T0), true);
  assert.equal(whatsappAlarmDue(T0 + MIN), false);
  const w = hq();
  w.answer = SETUP;
  await quietly(() => everyMinute(w.env, { fetchImpl: w.fetchImpl, now: () => T0 + MIN }));
  assert.equal(w.asked.length, 0);
  await quietly(() => everyMinute(w.env, { fetchImpl: w.fetchImpl, now: () => T0 }));
  assert.equal(w.asked.filter((u) => u.endsWith('/api/whatsapp/status')).length, 1);
  assert.equal(w.entry().badRuns, 1);
});

test('R-1228: its own switch holds it back; anything but "off" lets it run', async () => {
  const w = hq();
  assert.equal(whatsappAlarmOn({ ...w.env, WHATSAPP_ALARM: 'off' }), false);
  assert.equal(whatsappAlarmOn({ ...w.env, WHATSAPP_ALARM: '' }), true);
  assert.equal(whatsappAlarmOn(w.env), true);
  await quietly(() => everyMinute({ ...w.env, WHATSAPP_ALARM: 'off' }, { fetchImpl: w.fetchImpl, now: () => T0 }));
  assert.equal(w.asked.filter((u) => u.endsWith('/api/whatsapp/status')).length, 0);
  // Its own key: the pop-up health check (pushHealth.js) keeps another record in the same store.
  assert.equal([...w.data.keys()].some((k) => k.startsWith('alarm/whatsapp')), false);
});

test('the pop-ups of that minute are really sent, before the alarm, also when the alarm hangs or fails', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const account = { type: 'service_account', project_id: 'forgeai-d7eea', client_email: 'push@forgeai-d7eea.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: 'https://oauth2.googleapis.com/token' };
  const page = { jobId: 'j1', kind: 'message', refId: '11111111-1111-1111-1111-111111111111', gymId: 'g1', gymName: 'QA Gym', title: 'Closed on Sunday', body: 'Diwali', msgKind: 'closed', last: true, tokens: ['phone-1'] };
  for (const alarm of ['hangs', 'fails']) {
    const w = hq();
    Object.assign(w.env, { FCM_SERVICE_ACCOUNT: JSON.stringify(account), SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key' });
    if (alarm === 'fails') w.env.BACKUP.get = async () => { throw new Error('KV down'); };
    const order = [];
    const pages = [page];
    let letGo;
    const hang = new Promise((r) => { letGo = r; });
    let asked;
    const alarmAsked = new Promise((r) => { asked = r; });
    const fetchImpl = async (url, init) => {
      const u = String(url);
      if (u.startsWith('https://oauth2.googleapis.com/')) return new Response(JSON.stringify({ access_token: 'at-1', expires_in: 3599 }), { status: 200 });
      if (u.startsWith('https://fcm.googleapis.com/')) {
        order.push(`pop-up to ${JSON.parse(init.body).message.token}`);
        return new Response('{"name":"x"}', { status: 200 });
      }
      if (u.endsWith('/api/whatsapp/status')) {
        order.push('alarm');
        asked();
        if (alarm === 'fails') throw new TypeError('fetch failed');
        await hang;
        return new Response(JSON.stringify(SILENT), { status: 200 });
      }
      if (u.endsWith('/rpc/hq_push_next')) return new Response(JSON.stringify(pages.shift() ?? null), { status: 200 });
      return new Response(JSON.stringify({ notes: [] }), { status: 200 });
    };
    const result = await quietly(async () => {
      const run = everyMinute(w.env, { fetchImpl, now: () => T0 });
      await Promise.race([alarmAsked, run]);
      assert.deepEqual(order, ['pop-up to phone-1', 'alarm'], alarm);
      letGo();
      return run;
    });
    assert.equal(result.sent, 1, alarm);
  }
});

test('R-1238: a WhatsApp alarm rings the phone; by night "no message came" is an email only, a sure fault still rings', async () => {
  const night = T0 + 13 * HOUR; // 00:35 am India time
  for (const [answer, start, rang] of [[SILENT, T0, 1], [SETUP, T0, 1], [SILENT, night, 0], [SETUP, night, 1]]) {
    const w = hq();
    const rings = await withPhone(w);
    await w.run(answer, start);
    await w.run(answer, start + 10 * MIN);
    assert.deepEqual([w.mails.length, rings.length], [1, rang], `${answer.down} at ${new Date(start).toISOString()}`);
  }
});

test('R-1245: the pop-ups of this minute leave room for two alarms on all his devices', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const account = { type: 'service_account', project_id: 'forgeai-d7eea', client_email: 'push@forgeai-d7eea.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: 'https://oauth2.googleapis.com/token' };
  const maxAt = [];
  // First a minute without this job (it also pays for the access token), then this one, then a minute with no job at all
  // (:09; R-1405 looks at the places of Plus for life at :06).
  for (const now of [T0 - MIN, T0, T0 + 4 * MIN]) {
    const w = hq();
    Object.assign(w.env, { FCM_SERVICE_ACCOUNT: JSON.stringify(account), SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key' });
    const fetchImpl = async (url, init) => {
      const u = String(url);
      if (u.startsWith('https://oauth2.googleapis.com/')) return new Response(JSON.stringify({ access_token: 'at-1', expires_in: 3599 }), { status: 200 });
      if (u.endsWith('/api/whatsapp/status')) return new Response(JSON.stringify(FINE), { status: 200 });
      if (u.endsWith('/rpc/hq_push_next')) maxAt.push(JSON.parse(init.body).p_max);
      return new Response(u.endsWith('/rpc/hq_push_next') ? 'null' : JSON.stringify({ notes: [] }), { status: 200 });
    };
    await quietly(() => everyMinute(w.env, { fetchImpl, now: () => now }));
  }
  assert.equal(maxAt.length, 3);
  // The storage check of this minute, our question to the panel, and two alarms with one Google key, less the 3 calls that a run
  // has free anyway.
  assert.equal(maxAt[2] - maxAt[1], 1 + 1 + 2 * RING_CALLS - 1 - 3);
});
