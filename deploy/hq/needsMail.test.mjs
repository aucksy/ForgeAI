// node --test deploy/hq/needsMail.test.mjs. F565 (R-1233): when a gym or a visitor waits for MettleUp and HQ is closed, one
// short email tells the owner. Node's own SQLite with the panel's real migrations; KV, the gym server and the mail are stand-ins.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { mock, test } from 'node:test';

import { feedUrgentLine, feedWaits, NEEDS_CALLS, NEEDS_KEY, needsMail, needsMailDue, needsMailOn, runNeedsMail } from './needsMail.js';
import { RING_CALLS } from './alarmPhones.js';
import { needsLines } from '../../apps/hq/public/logic.js';
import { withPhone } from './alarmPhoneFixture.mjs';
import { ROOM_KEY } from './room.js';
import { everyMinute } from './worker.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const T0 = Date.UTC(2026, 11, 24, 6, 7, 0); // 24 Dec 2026, 11:37 am India time
mock.timers.enable({ apis: ['Date'], now: T0 }); // the code under test sees the same day as the tests (TF-097)
const NIGHT = Date.UTC(2026, 11, 24, 17, 7, 0); // 10:37 pm
const MORNING = Date.UTC(2026, 11, 25, 2, 37, 0); // 8:07 am

const DIR = new URL('../panel/migrations/', import.meta.url);
const quietly = async (fn) => {
  const keep = [console.log, console.warn, console.error];
  console.log = console.warn = console.error = () => {};
  try {
    return await fn();
  } finally {
    [console.log, console.warn, console.error] = keep;
  }
};

function hq() {
  const sql = new DatabaseSync(':memory:');
  for (const f of readdirSync(DIR).filter((x) => x.endsWith('.sql')).sort()) sql.exec(readFileSync(new URL(f, DIR), 'utf8'));
  const w = { sql, data: new Map(), writes: 0, mails: [], payments: 0, feed: null, gyms: [], mailFails: false, kvRefuses: false, asked: [], waits: [] };
  const put = (k, v) => {
    if (w.kvRefuses) throw new Error('KV put failed');
    w.writes += 1;
    w.data.set(k, v);
  };
  w.env = {
    WEB: { prepare: (q) => ({ first: async () => sql.prepare(q).get() }) },
    BACKUP: {
      get: async (k, type) => (w.data.has(k) ? (type === 'json' ? JSON.parse(w.data.get(k)) : w.data.get(k)) : null),
      put: async (k, v) => put(k, v),
    },
    ALARM_MAIL: {
      send: async (m) => {
        if (w.mailFails) throw Object.assign(new Error('refused'), { code: 'E_LIMIT' });
        w.mails.push(m);
      },
    },
    SUPABASE_URL: 'https://db.test',
    SUPABASE_HQ_KEY: 'hq-key',
  };
  w.fetchImpl = async (url) => {
    w.asked.push(String(url));
    const answer = String(url).endsWith('/hq_gyms') ? w.gyms : String(url).endsWith('/hq_feed_reports') ? w.feed : w.payments;
    if (answer instanceof Error) throw answer;
    return new Response(JSON.stringify(answer), { status: 200 });
  };
  w.ask = (text = 'How do I add a plan?') => sql.prepare("INSERT INTO feedback (at, source, text, status, covered) VALUES ('2026-12-24', 'admin', ?, 'question', 'no')").run(text);
  w.call = () => sql.prepare("INSERT INTO feedback (at, source, text, screen) VALUES ('2026-12-24', 'admin', 'Gym: Iron Den\nNumber: 9876500003', 'sign-in/call-me')").run();
  let mails = 0;
  w.mail = (kind = 'person') => sql.prepare("INSERT INTO feedback (at, source, text, screen, status, ip_hash, input) VALUES ('2026-12-24', 'email', 'From: Ravi\nAddress: ravi@example.com\nAnswer to: ravi@example.com\nSubject: Refund\nProven: yes\n\nHello', 'mail/contact', 'mail', ?, ?)").run(`mail:${mails += 1}`, kind);
  w.idea = () => sql.prepare("INSERT INTO feedback (at, source, text, status) VALUES ('2026-12-24', 'member', 'More plans', 'new')").run();
  w.lead = () => sql.prepare("INSERT INTO leads (at, phone, gym, city) VALUES ('2026-12-24', '9876500001', 'Iron Den', 'Pune')").run();
  w.answerAll = () => sql.exec("UPDATE feedback SET status = 'done'; UPDATE leads SET status = 'called'");
  w.gym = (at, more = {}) => w.gyms.push({ name: 'Iron Den', status: 'trial', createdAt: new Date(at).toISOString(), ...more });
  w.run = (now) => quietly(() => runNeedsMail(w.env, { fetchImpl: w.fetchImpl, now, wait: async (ms) => { w.waits.push(ms); } }));
  // R-1402: reports whose 24 hours end at these times (ms), as hq_feed_reports(false) gives them.
  w.reports = (...ends) => { w.feed = { open: ends.length, oldest: ends.length ? new Date(Math.min(...ends) - 24 * HOUR).toISOString() : null, reports: ends.map((t, id) => ({ id, name: 'Ravi K', gym: 'Iron Den', until: new Date(t).toISOString(), decidedAt: null })), many: [] }; };
  w.subjects = () => w.mails.map((m) => m.subject);
  w.entry = () => (w.data.has(NEEDS_KEY) ? JSON.parse(w.data.get(NEEDS_KEY)) : null);
  return w;
}

test('nothing waits: no email and no write', async () => {
  const w = hq();
  await w.run(T0);
  assert.deepEqual([w.mails.length, w.writes], [0, 0]);
});

test('a gym asks for help: one email with the words of HQ, and no name, number or question in it', async () => {
  const w = hq();
  w.ask('My name is Ravi, 9876500002');
  w.lead();
  await w.run(T0);
  assert.deepEqual(w.mails, [{
    from: { email: 'alarm@mettleup.fit', name: 'MettleUp alarm' },
    to: 'simpleapps108@gmail.com',
    subject: 'MettleUp HQ: 1 help question waiting for your reply, 1 new lead to call',
    text: 'This waits for you in HQ:\n- 1 help question waiting for your reply\n- 1 new lead to call\n\nOpen HQ: https://hq.mettleup.fit/#needs\n\nYou get this email only when something new comes in: at most one an hour, sooner when an owner cannot sign in or a report in the Gym feed must be answered, and none from 10 pm to 8 am.',
  }]);
  await w.run(T0 + 10 * MIN);
  assert.equal(w.mails.length, 1, 'the same questions again: no second email');
});

test('R-1194: an owner who cannot sign in stands first in the email, without the gym or the number; closed, it is told no more', async () => {
  const w = hq();
  w.ask();
  w.call();
  await w.run(T0);
  assert.equal(w.mails[0].subject, 'MettleUp HQ: Call 1 person who cannot sign in, 1 help question waiting for your reply');
  assert.ok(!/Iron Den|98765/.test(JSON.stringify(w.mails[0])));
  w.answerAll();
  await w.run(T0 + HOUR);
  assert.equal(w.mails.length, 1);
});

test('R-1196: HQ is closed: the email of HQ names the count, under its hours and its one-hour limit, without sender or subject', async () => {
  const w = hq();
  w.mail('robot');
  w.mail('doubt');
  await w.run(T0);
  assert.equal(w.mails.length, 0, 'a robot or a sender that failed the check sends nothing');
  w.mail();
  await w.run(T0 + 10 * MIN);
  assert.deepEqual(w.subjects(), ['MettleUp HQ: 1 email to answer']);
  assert.match(w.mails[0].text, /^This waits for you in HQ:\n- Answer 1 email to contact@mettleup\.fit\n\nOpen HQ/);
  assert.ok(!/ravi|refund|hello/i.test(JSON.stringify(w.mails)));
  w.mail();
  for (const m of [20, 40, 60]) await w.run(T0 + m * MIN);
  assert.equal(w.mails.length, 1, 'at most one an hour');
  await w.run(T0 + 70 * MIN);
  assert.equal(w.subjects().at(-1), 'MettleUp HQ: 2 emails to answer');
  w.mail();
  await w.run(NIGHT);
  assert.equal(w.mails.length, 2, 'not by night');
  await w.run(MORNING);
  assert.equal(w.mails.length, 3);
});

test('R-1196: HQ can take no more emails: one email says so, not by night, and again only after there was room', async () => {
  const w = hq();
  w.old = (n) => { for (let i = 0; i < n; i += 1) w.mail('robot'); };
  w.old(3000);
  w.sql.exec("UPDATE feedback SET status = 'done'");
  await w.run(NIGHT - 24 * HOUR);
  assert.equal(w.mails.length, 0, 'not by night');
  await w.run(T0);
  assert.deepEqual(w.subjects(), ['MettleUp HQ: HQ has no room for more emails']);
  await w.run(T0 + 2 * HOUR);
  assert.equal(w.mails.length, 1, 'still full: no second email');
  w.sql.exec("DELETE FROM feedback WHERE id = 1");
  await w.run(T0 + 3 * HOUR);
  w.old(1);
  await w.run(T0 + 4 * HOUR);
  assert.equal(w.mails.length, 2, 'there was room, and it is full again');
});

test('R-1196: a request for a call does not wait for the hour, but it waits for the morning', async () => {
  const w = hq();
  w.mail();
  await w.run(T0);
  assert.equal(w.mails.length, 1);
  w.call();
  await w.run(T0 + 10 * MIN);
  assert.equal(w.subjects().at(-1), 'MettleUp HQ: Call 1 person who cannot sign in');
  assert.match(w.mails.at(-1).text, /- Answer 1 email to contact@mettleup\.fit/, 'what waits since before stands there too');
  await w.run(T0 + 20 * MIN);
  assert.equal(w.mails.length, 2, 'the same call again: no email');
  w.ask();
  await w.run(T0 + 30 * MIN);
  assert.equal(w.mails.length, 2, 'a help question waits for the hour');
  w.call();
  await w.run(NIGHT);
  assert.equal(w.mails.length, 2, 'from 10 pm to 8 am nothing');
  await w.run(MORNING);
  assert.equal(w.mails.length, 3);
});

test('at most one email an hour; what came in meanwhile is in the next one', async () => {
  const w = hq();
  w.ask();
  await w.run(T0);
  w.ask();
  w.idea();
  for (const m of [10, 20, 50]) await w.run(T0 + m * MIN);
  assert.equal(w.mails.length, 1);
  await w.run(T0 + 60 * MIN - 1000); // two runs are never exactly 60 minutes apart
  assert.equal(w.subjects().at(-1), 'MettleUp HQ: 2 help questions waiting for your reply');
  assert.match(w.mails.at(-1).text, /1 new feedback message to read/);
});

test('at night none; at 8 in the morning one for the whole night', async () => {
  const w = hq();
  w.ask();
  await w.run(NIGHT);
  await w.run(Date.UTC(2026, 11, 25, 2, 27, 0)); // 7:57 am
  assert.equal(w.mails.length, 0);
  await w.run(MORNING);
  assert.equal(w.mails.length, 1);
});

test('answered, and then a new one: a new email, also when the number is the same as before', async () => {
  const w = hq();
  w.ask();
  await w.run(T0);
  w.answerAll();
  await w.run(T0 + 10 * MIN);
  w.ask();
  await w.run(T0 + 70 * MIN);
  assert.equal(w.mails.length, 2);
});

test('a new gym: told once, with the words of HQ; test robots, demo gyms and gyms that HQ looked at are not new', async () => {
  const w = hq();
  w.gym(T0 - 2 * HOUR, { isTest: true });
  w.gym(T0 - 2 * HOUR, { isDemo: true });
  w.gym(T0 - 2 * HOUR, { status: 'active' });
  await w.run(T0);
  assert.equal(w.mails.length, 0);
  w.gym(T0 + 5 * MIN);
  await w.run(T0 + 30 * MIN);
  assert.deepEqual(w.subjects(), ['MettleUp HQ: 1 new gym to check']);
  for (const h of [1.5, 2, 3]) await w.run(T0 + h * HOUR);
  assert.equal(w.mails.length, 1);
});

test('old gyms are deleted and a real one starts in the same hour: told', async () => {
  const w = hq();
  for (let i = 0; i < 80; i += 1) w.gym(T0 - 5 * HOUR);
  await w.run(T0);
  w.gyms.length = 0;
  w.gym(T0 + 30 * MIN);
  await w.run(T0 + HOUR);
  assert.equal(w.subjects().at(-1), 'MettleUp HQ: 1 new gym to check');
  assert.equal(w.mails.length, 2);
});

test('the big list of gyms is asked two times an hour, and only when an email may go', async () => {
  const w = hq();
  for (let m = 0; m < 60; m += 10) await w.run(T0 + m * MIN);
  await w.run(NIGHT);
  assert.equal(w.asked.filter((u) => u.endsWith('/hq_gyms')).length, 2);
});

test('new feedback alone sends nothing, and it stands in the next email', async () => {
  const w = hq();
  w.idea();
  await w.run(T0);
  assert.equal(w.mails.length, 0);
  w.lead();
  await w.run(T0 + 10 * MIN);
  assert.equal(w.subjects()[0], 'MettleUp HQ: 1 new lead to call');
  assert.match(w.mails[0].text, /- 1 new lead to call\n- 1 new feedback message to read\n/);
});

test('the question of our own phone test sends nothing', async () => {
  const w = hq();
  w.ask('QA check: how do I pause my plan');
  await w.run(T0);
  assert.equal(w.mails.length, 0);
});

test('a gym says that it paid: told, asked with the time limit and the name of the job', async () => {
  const w = hq();
  w.payments = 1;
  let init;
  const real = w.fetchImpl;
  w.fetchImpl = async (url, i) => {
    init = i;
    return real(url, i);
  };
  await w.run(T0);
  assert.deepEqual(w.subjects(), ['MettleUp HQ: 1 payment to confirm']);
  assert.ok(init.signal instanceof AbortSignal);
  assert.match(JSON.parse(init.body).p_actor, /@/);
});

test('one part cannot be read: the others still go, and that part is not told two times', async () => {
  const w = hq();
  w.payments = 1;
  await w.run(T0);
  w.payments = new TypeError('fetch failed');
  w.ask();
  await w.run(T0 + 2 * HOUR);
  assert.equal(w.subjects().at(-1), 'MettleUp HQ: 1 help question waiting for your reply');
  w.payments = 1;
  await w.run(T0 + 4 * HOUR);
  assert.equal(w.mails.length, 2);
});

test('written first, then sent: no write, no email; no email, the next run tries again', async () => {
  const w = hq();
  w.ask();
  w.kvRefuses = true;
  await w.run(T0);
  assert.equal(w.mails.length, 0);
  w.kvRefuses = false;
  w.mailFails = true;
  await w.run(T0 + 10 * MIN);
  assert.deepEqual(w.waits, [1100], 'KV takes one write a second for one key');
  w.mailFails = false;
  await w.run(T0 + 20 * MIN);
  assert.equal(w.mails.length, 1);
});

test('the email is refused and the way back fails one time: it is written the second time', async () => {
  const w = hq();
  w.ask();
  w.mailFails = true;
  const put = w.env.BACKUP.put;
  let n = 0;
  w.env.BACKUP.put = async (...a) => {
    n += 1;
    if (n === 2) throw new Error('KV PUT failed: 429');
    return put(...a);
  };
  await w.run(T0);
  assert.deepEqual([n, w.waits], [3, [1100, 1100]]);
  assert.equal(w.entry().mailedAt, 0);
});

test('the email also says what waits since before, after the new things', () => {
  const lines = [{ key: 'help', n: 3, words: '3 help questions waiting for your reply' }, { key: 'leads', n: 1, words: '1 new lead to call' }];
  const m = needsMail(lines, ['leads']);
  assert.equal(m.subject, 'MettleUp HQ: 1 new lead to call');
  assert.match(m.text, /- 1 new lead to call\n- 3 help questions waiting for your reply\n/);
  assert.equal(m.alert, '1 new lead to call.', 'R-1245: the alert says only what is new');
});

test('R-1245: the alert: 2 new things at most, then how many more; never longer than 120 letters', () => {
  const all = needsLines({ callsWaiting: 2, mailsWaiting: 1, mailFull: 1, helpNeedsReply: 12, leadsNew: 1, gymsNew: 3, paymentsWaiting: 1, faults: { last: new Date(T0).toISOString(), day: 2 }, pushDown: { why: 'key', since: T0 } }, T0);
  const say = (keys) => needsMail(all, keys).alert;
  assert.equal(say(['calls']), 'Call 2 people who cannot sign in.');
  assert.equal(say(['help', 'leads']), '12 help questions waiting for your reply, 1 new lead to call.');
  assert.equal(say(['calls', 'help', 'leads', 'gyms']), 'Call 2 people who cannot sign in, 12 help questions waiting for your reply, and 2 more.');
  assert.equal(say(['mails', 'mail-full']), '1 email to answer, HQ has no room for more emails.');
  const keys = all.map((l) => l.key);
  for (let i = 1; i < 2 ** keys.length; i++) {
    const words = say(keys.filter((_, n) => (i >> n) & 1));
    assert.ok(words.length <= 120 && /^[A-Z0-9].*\.$/.test(words) && !/http|Tell Claude|mettleup\.fit|\.\.|\.,/.test(words), words);
  }
});

test('it runs in the minutes that end in 7, and not without its three helpers', async () => {
  assert.deepEqual([...Array(60).keys()].filter((m) => needsMailDue(T0 - 7 * MIN + m * MIN)), [7, 17, 27, 37, 47, 57]);
  const w = hq();
  assert.equal(needsMailOn(w.env), true);
  for (const k of ['WEB', 'BACKUP', 'ALARM_MAIL']) assert.equal(needsMailOn({ ...w.env, [k]: undefined }), false);
  w.data.set(ROOM_KEY, JSON.stringify({ firstTryAt: '2026-12-24T00:05:00.000Z', at: '2026-12-24T06:05:00.000Z' }));
  w.ask();
  await quietly(() => everyMinute(w.env, { fetchImpl: w.fetchImpl, now: () => T0 + MIN }));
  assert.equal(w.mails.length, 0);
  await quietly(() => everyMinute(w.env, { fetchImpl: w.fetchImpl, now: () => T0 }));
  assert.equal(w.mails.length, 1);
});

test('the pop-ups of that minute go first, with the calls of this job taken off their budget', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const account = { type: 'service_account', project_id: 'forgeai-d7eea', client_email: 'push@forgeai-d7eea.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: 'https://oauth2.googleapis.com/token' };
  const page = { jobId: 'j1', kind: 'message', refId: '11111111-1111-1111-1111-111111111111', gymId: 'g1', gymName: 'QA Gym', title: 'Closed on Sunday', body: 'Diwali', msgKind: 'closed', last: true, tokens: ['phone-1'] };
  const maxAt = {};
  // First a minute without this job (it also pays for the access token), then two that end in 7 and 9.
  for (const now of [T0 - MIN, T0, T0 + 2 * MIN]) {
    const w = hq();
    w.data.set(ROOM_KEY, JSON.stringify({ firstTryAt: '2026-12-24T00:05:00.000Z', at: '2026-12-24T06:05:00.000Z' }));
    w.env.FCM_SERVICE_ACCOUNT = JSON.stringify(account);
    const order = [];
    const pages = [page];
    const fetchImpl = async (url, init) => {
      const u = String(url);
      if (u.startsWith('https://oauth2.googleapis.com/')) return new Response(JSON.stringify({ access_token: 'at-1', expires_in: 3599 }), { status: 200 });
      if (u.startsWith('https://fcm.googleapis.com/')) {
        order.push('pop-up');
        return new Response('{"name":"x"}', { status: 200 });
      }
      if (u.endsWith('/rpc/hq_mettleup_payments_waiting') || u.endsWith('/rpc/hq_gyms')) {
        order.push('look');
        return w.fetchImpl(url);
      }
      if (u.endsWith('/rpc/hq_push_next')) {
        maxAt[now] ??= JSON.parse(init.body).p_max;
        return new Response(JSON.stringify(pages.shift() ?? null), { status: 200 });
      }
      return new Response(JSON.stringify({ notes: [] }), { status: 200 });
    };
    await quietly(() => everyMinute(w.env, { fetchImpl, now: () => now }));
    assert.deepEqual(order, now === T0 ? ['pop-up', 'look', 'look'] : ['pop-up']);
  }
  assert.equal(maxAt[T0 + 2 * MIN] - maxAt[T0], NEEDS_CALLS + RING_CALLS - 3, 'its own calls, and what an alarm uses above the 5 free ones (2 of them stay free)');
});

test('R-1238: the phone rings beside the email, by the same rules: not again for the same questions, not by night', async () => {
  const w = hq();
  const rings = await withPhone(w);
  w.ask();
  await w.run(T0);
  await w.run(T0 + 10 * MIN);
  assert.deepEqual([w.mails.length, rings.length], [1, 1]);
  w.lead();
  await w.run(NIGHT);
  assert.equal(rings.length, 1);
  w.mailFails = true; // the email is refused, the phone takes it: told once, and the email is kept
  await w.run(MORNING);
  await w.run(MORNING + 10 * MIN);
  assert.equal(rings.length, 2);
  assert.match(JSON.parse(w.data.get('alarm/mail-waits'))[0].subject, /1 new lead/);
});

// ------------------------------------------------------------------ R-1402: a report in the Gym feed has 24 hours
const india = (day, hour, minute = 0) => Date.UTC(2026, 11, day, hour, minute) - 5.5 * HOUR;

test('R-1402: a new report: one email without gym or name; then it says the hour when 5 hours are left, not at 7, and does not wait for the hour', async () => {
  const w = hq();
  const end = india(24, 19);
  w.reports(end);
  await w.run(end - 7 * HOUR);
  assert.deepEqual(w.subjects(), ['MettleUp HQ: A report in the Gym feed']);
  assert.match(w.mails[0].text, /- 1 report in the Gym feed, 7 hours left\n/);
  w.ask();
  await w.run(end - 6.2 * HOUR);
  assert.equal(w.mails.length, 1, 'more than 6 hours: it was told already, and the question waits for the hour');
  await w.run(end - 5 * HOUR);
  assert.match(w.subjects()[1], /^MettleUp HQ: A report in the Gym feed must be answered by 19:00, 1 help question/);
  w.reports(end, end + HOUR / 2);
  await w.run(end - 5 * HOUR + 10 * MIN);
  assert.equal(w.subjects()[2], 'MettleUp HQ: 2 reports in the Gym feed must be answered, the first by 19:00', 'sooner than the hour');
  await w.run(end - 3 * HOUR);
  assert.equal(w.mails.length, 3, 'told: no more email about it');
  assert.ok(!/Ravi|Iron Den/.test(JSON.stringify(w.mails)));
});

test('R-1402: at 21:07 the email names a report that ends at 03:00 or at 13:00; at 23:07 none goes, and none comes again in the morning', async () => {
  for (const [end, clock] of [[india(25, 3), '03:00'], [india(25, 13), '13:00']]) {
    const w = hq();
    w.reports(end);
    await w.run(india(24, 17, 7) - HOUR);
    await w.run(india(24, 20, 37));
    assert.equal(w.mails.length, 1, 'before 21:00 only the first email');
    await w.run(india(24, 21, 7));
    assert.equal(w.subjects()[1], `MettleUp HQ: A report in the Gym feed must be answered by ${clock}`);
    for (const t of [india(24, 23, 7), india(25, 0, 7), india(25, 7, 57), india(25, 8, 7), india(25, 9, 7)]) await w.run(t);
    assert.equal(w.mails.length, 2);
  }
  const late = hq();
  late.reports(india(25, 15));
  await late.run(india(24, 21, 7));
  assert.deepEqual(late.subjects(), ['MettleUp HQ: A report in the Gym feed'], 'after 14:00 there is time in the morning');
  const night = hq();
  night.reports(india(25, 3));
  await night.run(india(24, 23, 7));
  assert.equal(night.mails.length, 0, 'by night nothing');
  await night.run(india(25, 8, 7));
  assert.deepEqual(night.subjects(), ['MettleUp HQ: A report in the Gym feed must be answered now: the 24 hours are over']);
});

test('R-1402: answered reports wait for nobody; an odd answer or a server without 0239 is no line; 3 calls at most, this one without an actor', async () => {
  const open = { id: 1, until: new Date(T0 + HOUR).toISOString(), decidedAt: null };
  assert.deepEqual(feedWaits({ open: 1, oldest: 'x', reports: [open, { ...open, decidedAt: 'x' }, { ...open, until: 'odd' }, null] }, T0), { open: 1, oldest: 'x', urgent: 1, until: T0 + HOUR });
  for (const odd of [null, 0, {}, { open: '1' }, []]) assert.equal(feedWaits(odd, T0), null);
  assert.equal(feedUrgentLine({ urgent: 1, until: T0 }, T0).tone, 'bad');
  const w = hq();
  w.feed = new Error('PGRST202');
  w.ask();
  const sent = [];
  const before = w.fetchImpl;
  w.fetchImpl = async (url, init) => { sent.push([String(url).split('/').at(-1), JSON.parse(init.body)]); return before(url, init); };
  await w.run(T0);
  assert.deepEqual(w.subjects(), ['MettleUp HQ: 1 help question waiting for your reply'], 'the rest goes as before');
  assert.equal(NEEDS_CALLS, 3);
  assert.ok(sent.length <= NEEDS_CALLS);
  assert.deepEqual(sent.find(([fn]) => fn === 'hq_feed_reports')[1], { p_all: false });
});
