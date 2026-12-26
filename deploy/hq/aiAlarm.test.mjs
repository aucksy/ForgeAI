// node --test deploy/hq/aiAlarm.test.mjs. R-1263: when the AI service stops, an email and an alert tell the owner.
// KV, the mail box and the phone are stand-ins; the counts are in a real SQLite made from our migrations.
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { mock, test } from 'node:test';

import { sqliteD1 } from '../panel/sqliteD1.mjs';
import { AI_KEY, aiAlarmDue, aiAlarmOn, aiState, aiStoppedMail, runAiAlarm } from './aiAlarm.js';
import { RING_CALLS } from './alarmPhones.js';
import { withPhone } from './alarmPhoneFixture.mjs';
import { everyMinute } from './worker.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const T0 = Date.UTC(2026, 11, 25, 6, 1); // 25 Dec 2026, 11:31 am India time
const FIRST = T0 - 37 * MIN; // 10:54 am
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

function hq() {
  const w = { data: new Map(), writes: 0, mails: [], kvRefuses: false, mailFails: false };
  const change = (fn) => async (k, v) => {
    if (k === AI_KEY && w.kvRefuses) throw new Error('KV put failed');
    if (k === AI_KEY) w.writes += 1;
    fn(k, v);
  };
  w.env = {
    WEB: sqliteD1(),
    BACKUP: {
      get: async (k, type) => (w.data.has(k) ? (type === 'json' ? JSON.parse(w.data.get(k)) : w.data.get(k)) : null),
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
  w.fetchImpl = async () => new Response('{}', { status: 200 });
  /** The rows of the panel: { 'assist:key': 2, down: 3 } (a bare cause is of Help) = so many failed questions since the last good answer. */
  w.failed = (counts, { first = FIRST, last = T0 } = {}) => {
    w.env.WEB.sqlite.prepare("DELETE FROM assist_usage WHERE month LIKE 'service:%'").run();
    Object.entries(counts).forEach(([why, n], i) => w.env.WEB.sqlite.prepare('INSERT INTO assist_usage (month, calls, failed, tokens_in, tokens_out) VALUES (?, ?, ?, ?, ?)').run(`service:${why.includes(':') ? why : `help:${why}`}`, n, n, first + i * MIN, last + i * MIN));
  };
  w.look = (now) => quietly(() => runAiAlarm(w.env, { fetchImpl: w.fetchImpl, now, wait: async () => {} }));
  w.entry = () => (w.data.has(AI_KEY) ? JSON.parse(w.data.get(AI_KEY)) : null);
  w.subjects = () => w.mails.map((m) => m.subject);
  return w;
}

/** Bad twice, 10 minutes apart: the email is out at T0 + 10 minutes. */
async function told(why = 'credit') {
  const w = hq();
  w.failed({ [why]: 5 });
  await w.look(T0);
  await w.look(T0 + 10 * MIN);
  assert.deepEqual(w.subjects(), ['The AI in Help stopped']);
  return w;
}

test('a normal day: no row, or all at 0, or a few failures: nothing is written, no email', async () => {
  const w = hq();
  await w.look(T0);
  w.failed({ down: 0 });
  await w.look(T0 + 10 * MIN);
  w.failed({ down: 4 });
  await w.look(T0 + 20 * MIN);
  await w.look(T0 + 30 * MIN);
  assert.deepEqual([w.writes, w.mails.length], [0, 0]);
});

test('5 failed questions of different causes together are a stop; the newest cause is named', async () => {
  const w = hq();
  w.failed({ busy: 2, credit: 3 });
  await w.look(T0);
  await w.look(T0 + 10 * MIN);
  assert.equal(w.entry().why, 'help:credit');
  assert.equal(w.mails.length, 1);
});

test('one bad look: noted, no email; bad, good, bad is not 2 in a row; 2 runs close together are one look', async () => {
  const w = hq();
  w.failed({ down: 5 });
  await w.look(T0);
  await w.look(T0 + 5 * MIN);
  assert.deepEqual([w.entry().badRuns, w.mails.length], [1, 0]);
  w.failed({ down: 0 });
  await w.look(T0 + 10 * MIN);
  w.failed({ down: 5 });
  await w.look(T0 + 20 * MIN);
  assert.equal(w.mails.length, 0);
});

test('two bad looks: one email with the time of the first failed question and what to do; then quiet', async () => {
  const w = await told();
  assert.equal(w.mails[0].text, 'The AI answers in Help have not worked since 25 Dec 2026, 10:54 am (India time): people get a help page or a short thank-you. '
    + 'The credit for the AI is used up, or a spending limit is reached. Only you can repair this. '
    + 'Open platform.claude.com and look at Billing and at Spend limits. Then add credit or raise the limit. The alarm ends when somebody gets a good answer. After a repair, ask one question in Help yourself.');
  const { writes } = w;
  for (let i = 2; i < 20; i++) await w.look(T0 + i * 10 * MIN);
  assert.deepEqual([w.mails.length, w.writes], [1, writes]);
});

test('each cause has its next step; an unknown word has no email; the alert is short', () => {
  const since = { assist: FIRST, help: FIRST };
  for (const why of ['key', 'model', 'busy', 'down']) assert.ok(aiStoppedMail(`help:${why}`, since).text.endsWith(`ell Claude: ai alarm, ${why}. The alarm ends when somebody gets a good answer. After a repair, ask one question in Help yourself.`), why);
  for (const why of ['key', 'model', 'busy', 'down', 'credit']) for (const still of [false, true]) assert.ok(aiStoppedMail(`assist:${why}+help:${why}`, since, { still }).alert.length <= 120, why);
  for (const why of ['constructor', 'help:other', 'other:key', undefined]) assert.equal(aiStoppedMail(why, since), null);
});

/** Two looks, 10 minutes apart; `n` = the number of the first one. */
const twice = async (w, n) => { await w.look(T0 + n * 10 * MIN); await w.look(T0 + (n + 1) * 10 * MIN); };

test('one part stops and the other answers: the email names that part only; one failure of each is no stop', async () => {
  const w = hq();
  w.failed({ 'assist:key': 1, 'help:key': 1 });
  await twice(w, 0);
  assert.equal(w.writes, 0);
  w.failed({ 'assist:key': 5, 'help:key': 0 });
  await twice(w, 2);
  assert.deepEqual(w.subjects(), ['The AI Assistant stopped']);
  assert.equal(w.mails[0].text, 'The AI Assistant of the gym owners has not worked since 25 Dec 2026, 10:54 am (India time). '
    + 'The AI service does not accept our key. The key ended, was removed or lost its rights. Tell Claude: ai alarm, key. '
    + 'The alarm ends when somebody gets a good answer. After a repair, ask one question in the AI Assistant yourself.');
  // Help never stopped, so a failed question there does not hold "works again" back.
  w.failed({ 'assist:key': 0, 'help:down': 2 });
  await twice(w, 4);
  assert.equal(w.subjects().at(-1), 'The AI Assistant works again');
});

test('both stop: one email names both, each with its own time; two causes are said apart', async () => {
  const w = hq();
  w.failed({ 'assist:key': 5, 'help:key': 5 });
  await twice(w, 0);
  assert.deepEqual(w.subjects(), ['The AI stopped']);
  assert.match(w.mails[0].text, /^The AI Assistant of the gym owners .* 10:54 am .*\. The AI answers in Help .* 10:55 am /);
  assert.equal(w.mails[0].text.split('Tell Claude').length, 2, 'one cause, one next step');
  assert.ok(w.mails[0].text.endsWith('ask one question in the AI Assistant and one in Help yourself.'));
  const two = aiStoppedMail('assist:key+help:busy', { assist: FIRST, help: FIRST }).text;
  assert.match(two, / The AI Assistant: The AI service does not accept our key\..* Help: The AI service says that it gets too many/);
});

test('told of one part, then the other stops: a second key is news; the same fault of the service is not, and HQ names both', async () => {
  const key = hq();
  key.failed({ 'help:key': 5 });
  await twice(key, 0);
  key.failed({ 'assist:key': 5, 'help:key': 5 });
  await twice(key, 2);
  assert.deepEqual(key.subjects(), ['The AI in Help stopped', 'The AI stopped']);
  const down = hq();
  down.failed({ 'help:down': 5 });
  await twice(down, 0);
  down.failed({ 'assist:down': 5, 'help:down': 5 });
  await twice(down, 2);
  assert.equal(down.mails.length, 1);
  assert.equal((await aiState(down.env)).why, 'assist:down+help:down');
  // One part works again: no "works again" while the other is stopped.
  // The Assistant's stop began later, but "broken for" counts from the start of the alarm.
  down.failed({ 'assist:down': 5, 'help:down': 0 }, { first: T0 + 30 * MIN, last: T0 + 40 * MIN });
  await twice(down, 4);
  assert.equal(down.mails.length, 1);
  assert.equal((await aiState(down.env)).why, 'assist:down');
  // Then "works again" names both; not while a question of the part that came back first fails again.
  down.failed({ 'assist:down': 0, 'help:down': 2 });
  await twice(down, 6);
  assert.equal(down.mails.length, 1);
  down.failed({ 'assist:down': 0, 'help:down': 0 });
  await twice(down, 8);
  assert.deepEqual(down.subjects(), ['The AI in Help stopped', 'The AI works again']);
  assert.equal(down.mails[1].text, 'The AI Assistant and the AI in Help work again. It was broken for about 2 hours.');
});

test('told of one part, then the other stops with another cause: a second email at once, and no third on the same day when it stops again', async () => {
  const w = hq();
  w.failed({ 'help:down': 5 });
  await twice(w, 0);
  assert.deepEqual(w.subjects(), ['The AI in Help stopped']);
  const both = { 'assist:busy': 5, 'help:down': 5 };
  w.failed(both);
  await w.look(T0 + 20 * MIN);
  assert.deepEqual(w.subjects(), ['The AI in Help stopped', 'The AI stopped']);
  assert.match(w.mails[1].text, /The AI Assistant: The AI service says that it gets too many.* Help: The AI service has a fault/);
  // The Assistant answers again, then it stops again with the same cause: HQ shows it, and there is no email.
  w.failed({ 'assist:busy': 0, 'help:down': 5 });
  await twice(w, 3);
  assert.equal((await aiState(w.env)).why, 'help:down');
  w.failed(both);
  await twice(w, 5);
  assert.equal((await aiState(w.env)).why, 'assist:busy+help:down');
  assert.equal(w.mails.length, 2);
});

test('"works again" needs 2 good looks that follow each other: a failed question or a new stop between them starts again', async () => {
  for (const between of [{ credit: 1 }, { credit: 5 }]) {
    const w = await told();
    let n = 2;
    for (const counts of [{ credit: 0 }, between, { credit: 0 }]) {
      w.failed(counts);
      await w.look(T0 + n * 10 * MIN);
      n += 1;
    }
    assert.equal(w.mails.length, 1);
    await w.look(T0 + n * 10 * MIN);
    assert.equal(w.mails.length, 2);
  }
});

test('5 failures in one minute are no stop; the same 5 over 10 minutes are; a sure cause needs 2 and no time', async () => {
  for (const [counts, span, stop] of [[{ down: 5 }, 1, false], [{ down: 50 }, 9, false], [{ down: 5 }, 10, true], [{ busy: 4 }, 60, false],
    [{ key: 2 }, 0, true], [{ credit: 2 }, 0, true], [{ model: 2 }, 0, true], [{ key: 1 }, 60, false], [{ key: 1, credit: 1 }, 0, true]]) {
    const w = hq();
    w.failed(counts, { first: FIRST, last: FIRST + span * MIN });
    await twice(w, 0);
    assert.equal(w.mails.length, stop ? 1 : 0, JSON.stringify([counts, span]));
  }
});

test('the reminder says when nobody has asked since the last email; not when a question failed after it', async () => {
  const words = 'Nobody has asked since the last email, so we do not know if it works now.';
  for (const [last, said] of [[T0, true], [T0 + HOUR, false]]) {
    const w = await told();
    w.failed({ credit: 6 }, { last });
    await w.look(T0 + 24 * HOUR + 10 * MIN);
    assert.equal(w.mails.length, 2);
    assert.equal(w.mails[0].text.includes(words), false);
    assert.equal(w.mails[1].text.includes(words), said);
  }
});

test('by night "busy" and "down" are an email only, with words for the night; key, credit and model still ring', async () => {
  const late = T0 + 13 * HOUR; // 00:31 am India time
  for (const [why, start, rang] of [['busy', T0, 1], ['busy', late, 0], ['down', late, 0], ['key', late, 1], ['credit', late, 1], ['model', late, 1]]) {
    const w = hq();
    const rings = await withPhone(w);
    w.failed({ [why]: 5 });
    await w.look(start);
    await w.look(start + 10 * MIN);
    assert.deepEqual([w.mails.length, rings.length], [1, rang], why);
    if (['busy', 'down'].includes(why)) {
      assert.match(w.mails[0].text, start === late
        ? /This can end by itself\. Few people ask at night, so look at HQ in the morning\. If the red line is still there, tell Claude/
        : /This can end by itself\. If the red line in HQ is still there after 2 hours, tell Claude/);
    }
    w.failed({ [why]: 0 });
    await w.look(start + 20 * MIN);
    await w.look(start + 30 * MIN);
    assert.deepEqual([w.mails.length, rings.length], [2, 2 * rang], `${why}, works again`);
  }
});

test('each look writes one log line with the two counts, and nothing else', async () => {
  const w = hq();
  const lines = [];
  const keep = console.log;
  console.log = (...a) => lines.push(a.join(' '));
  try {
    await runAiAlarm(w.env, { fetchImpl: w.fetchImpl, now: T0 });
    w.failed({ 'assist:down': 3 });
    await runAiAlarm(w.env, { fetchImpl: w.fetchImpl, now: T0 + 10 * MIN });
  } finally {
    console.log = keep;
  }
  assert.deepEqual(lines, ['[ai-alarm] looked: no question has failed yet', '[ai-alarm] looked: failed since the last good answer: AI Assistant 3, Help 0']);
});

test('still stopped: a reminder after 24 hours, not before', async () => {
  const w = await told();
  await w.look(T0 + 24 * HOUR);
  assert.equal(w.mails.length, 1);
  await w.look(T0 + 24 * HOUR + 10 * MIN);
  assert.deepEqual(w.subjects(), ['The AI in Help stopped', 'Still: The AI in Help stopped']);
});

test('"works again" only after a good answer: not when the rows are gone or not readable, not while questions fail', async () => {
  const w = await told();
  w.failed({});
  await w.look(T0 + 20 * MIN);
  await w.look(T0 + 30 * MIN);
  w.failed({ credit: 1 });
  await w.look(T0 + 40 * MIN);
  await w.look(T0 + 50 * MIN);
  const { prepare } = w.env.WEB;
  w.env.WEB.prepare = () => { throw new Error('D1 down'); };
  await w.look(T0 + 60 * MIN);
  await w.look(T0 + 70 * MIN);
  w.env.WEB.prepare = prepare;
  assert.equal(w.mails.length, 1);
  w.failed({ credit: 0 });
  await w.look(T0 + 80 * MIN);
  assert.equal(w.mails.length, 1);
  await w.look(T0 + 90 * MIN);
  assert.deepEqual(w.subjects(), ['The AI in Help stopped', 'The AI in Help works again']);
  assert.equal(w.mails[1].text, 'The AI in Help works again. It was broken for about 2 hours.');
  assert.equal(await aiState(w.env), undefined);
});

test('stopped again on the same day for the same cause: the line in HQ, no second email', async () => {
  const w = await told();
  w.failed({ credit: 0 });
  await w.look(T0 + 20 * MIN);
  await w.look(T0 + 30 * MIN);
  w.failed({ credit: 5 });
  await w.look(T0 + 40 * MIN);
  await w.look(T0 + 50 * MIN);
  assert.equal(w.mails.length, 2);
  assert.equal((await aiState(w.env)).why, 'help:credit');
});

test('told of "busy", then the credit ends: that email goes at once and one time only; the other way round waits', async () => {
  const w = await told('busy');
  w.failed({ credit: 9 });
  await w.look(T0 + 20 * MIN);
  assert.equal(w.mails.length, 2);
  assert.match(w.mails[1].text, /Only you can repair this/);
  w.failed({ busy: 9 });
  await w.look(T0 + 30 * MIN);
  w.failed({ credit: 9 });
  await w.look(T0 + 40 * MIN);
  assert.equal(w.mails.length, 2);
  w.failed({ credit: 0 });
  await w.look(T0 + 50 * MIN);
  await w.look(T0 + 60 * MIN);
  assert.equal(w.subjects().at(-1), 'The AI in Help works again');
});

test('KV refuses the write: no email. The send fails: the next look tries again, for each kind of email', async () => {
  const w = hq();
  w.failed({ busy: 5 });
  await w.look(T0);
  w.kvRefuses = true;
  await w.look(T0 + 10 * MIN);
  assert.equal(w.mails.length, 0);
  w.kvRefuses = false;
  w.mailFails = true;
  await w.look(T0 + 20 * MIN);
  assert.equal((await aiState(w.env)).why, 'help:busy', 'HQ shows it');
  w.mailFails = false;
  await w.look(T0 + 30 * MIN);
  assert.deepEqual(w.subjects(), ['The AI in Help stopped']);
  w.failed({ key: 5 });
  w.mailFails = true;
  await w.look(T0 + 40 * MIN);
  w.mailFails = false;
  await w.look(T0 + 50 * MIN);
  assert.equal(w.mails.length, 2);
  w.failed({ key: 0 });
  await w.look(T0 + 60 * MIN);
  w.mailFails = true;
  await w.look(T0 + 70 * MIN);
  w.mailFails = false;
  await w.look(T0 + 80 * MIN);
  assert.deepEqual(w.subjects(), ['The AI in Help stopped', 'The AI in Help stopped', 'The AI in Help works again']);
});

test('the phone rings with the email', async () => {
  const w = hq();
  const rings = await withPhone(w);
  w.failed({ key: 5 });
  await w.look(T0);
  assert.equal(rings.length, 0);
  await w.look(T0 + 10 * MIN);
  assert.deepEqual([w.mails.length, rings.length], [1, 1]);
});

test('an entry set by hand with test: true: the real words once with "TEST: ", then the entry is gone', async () => {
  const w = hq();
  w.data.set(AI_KEY, JSON.stringify({ why: 'assist:credit+help:credit', test: true }));
  await w.look(T0);
  await w.look(T0 + 10 * MIN);
  assert.deepEqual(w.subjects(), ['TEST: The AI stopped']);
  assert.equal(w.entry(), null);
});

test('the switch: "off" looks at nothing and shows no line; anything else lets it run; no store or database: nothing', async () => {
  const w = await told();
  const { writes } = w;
  const off = { ...w.env, AI_ALARM: 'off' };
  await quietly(() => runAiAlarm(off, { fetchImpl: w.fetchImpl, now: T0 + 25 * HOUR }));
  assert.deepEqual([w.writes, w.mails.length, await aiState(off)], [writes, 1, undefined]);
  assert.deepEqual([aiAlarmOn({ ...w.env, AI_ALARM: '' }), aiAlarmOn({ WEB: w.env.WEB }), aiAlarmOn({ BACKUP: w.env.BACKUP }), aiAlarmOn(undefined)], [true, false, false, false]);
});

test('what HQ shows: nothing after one bad look, the cause and the first failed question after two; a broken store never throws', async () => {
  const w = hq();
  w.failed({ down: 5 });
  await w.look(T0);
  assert.equal(await aiState(w.env), undefined);
  await w.look(T0 + 10 * MIN);
  assert.deepEqual(await aiState(w.env), { why: 'help:down', since: new Date(FIRST).toISOString() });
  w.env.BACKUP.get = async () => { throw new Error('KV down'); };
  await w.look(T0 + 20 * MIN);
  assert.equal(await quietly(() => aiState(w.env)), undefined);
});

test('the every-minute run looks at :01, :11 ... only', async () => {
  assert.deepEqual([0, 1, 5, 11].map((m) => aiAlarmDue(Date.UTC(2026, 11, 25, 6, m))), [false, true, false, true]);
  const w = hq();
  w.failed({ down: 5 });
  await quietly(() => everyMinute(w.env, { fetchImpl: w.fetchImpl, now: () => T0 + MIN }));
  assert.equal(w.entry(), null);
  await quietly(() => everyMinute(w.env, { fetchImpl: w.fetchImpl, now: () => T0 }));
  assert.equal(w.entry().badRuns, 1);
});

test('the pop-ups of this minute go before the alarm, and leave room for it on all his devices', async () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const account = { type: 'service_account', project_id: 'forgeai-d7eea', client_email: 'push@forgeai-d7eea.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: 'https://oauth2.googleapis.com/token' };
  const maxAt = [];
  const order = [];
  // First a minute without this job (it also pays for the access token), then this one, then one without it again.
  for (const now of [T0 - MIN, T0, T0 + MIN]) {
    const w = hq();
    w.data.set('room/last', JSON.stringify({ firstTryAt: '2026-12-25T00:05:00.000Z', at: '2026-12-25T05:05:00.000Z', storeLevel: 0, fileLevel: 0 }));
    Object.assign(w.env, { FCM_SERVICE_ACCOUNT: JSON.stringify(account), SUPABASE_URL: 'https://db.test', SUPABASE_HQ_KEY: 'hq-key' });
    const prepare = w.env.WEB.prepare.bind(w.env.WEB);
    w.env.WEB.prepare = (sql) => {
      if (sql.includes('FROM assist_usage')) order.push('alarm');
      return prepare(sql);
    };
    const fetchImpl = async (url, init) => {
      const u = String(url);
      if (u.startsWith('https://oauth2.googleapis.com/')) return new Response(JSON.stringify({ access_token: 'at-1', expires_in: 3599 }), { status: 200 });
      if (u.endsWith('/rpc/hq_push_next')) {
        order.push('pop-ups');
        maxAt.push(JSON.parse(init.body).p_max);
      }
      return new Response(u.endsWith('/rpc/hq_push_next') ? 'null' : JSON.stringify({ notes: [] }), { status: 200 });
    };
    await quietly(() => everyMinute(w.env, { fetchImpl, now: () => now }));
  }
  assert.deepEqual(order, ['pop-ups', 'pop-ups', 'alarm', 'pop-ups']); // the pop-ups first, then the alarm
  assert.equal(maxAt.length, 3);
  assert.equal(maxAt[2] - maxAt[1], RING_CALLS - 3); // 3 calls are free in each run anyway
});
