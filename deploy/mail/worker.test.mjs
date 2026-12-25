// node --test deploy/mail/worker.test.mjs  (CI: ci.yml "HQ Worker and page tests"). R-1196: mail to contact@mettleup.fit is saved for HQ,
// passed on to Gmail, and then read. Node's own SQLite with the panel's real migrations; the email is a stand-in.
// Made-up names and example.com addresses only.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { mock, test } from 'node:test';

import { sqliteD1 } from '../panel/sqliteD1.mjs';
import worker, { FORWARD_TO, SAVE_SQL } from './worker.js';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
const NOW = Date.UTC(2026, 11, 24, 6, 0, 0);
const PASS = 'mx.cloudflare.net; dkim=pass header.d=example.com; dmarc=pass header.from=example.com policy.dmarc=none; spf=pass smtp.mailfrom=asha@example.com';
const FAIL = 'mx.cloudflare.net; dkim=none; dmarc=fail header.from=example.com; spf=softfail smtp.mailfrom=x@example.com';
const ENVELOPE_ONLY = 'mx.cloudflare.net; dkim=none; dmarc=none header.from=gym.example; spf=pass smtp.mailfrom=x@other.example';
const TEXT = 'Please send my refund.';

/** One email. `heads`: more or other headers; `events` keeps the order of what the Worker did with it. */
function email({ from = 'asha@example.com', to = 'contact@mettleup.fit', heads = {}, body = TEXT, auth = PASS, refuse = null, onForward = null, bytes = null } = {}) {
  const h = { From: `Asha <${from}>`, Subject: 'Refund', 'Message-ID': '<1@example.com>', Date: 'Thu, 24 Dec 2026 11:00:00 +0530', ...(auth ? { 'Authentication-Results': auth } : {}), ...heads };
  const headers = new Headers();
  for (const [k, v] of Object.entries(h)) if (v !== null) headers.set(k, v.replace(/\s+/g, ' '));
  const raw = bytes ?? new TextEncoder().encode(`${Object.entries(h).filter(([, v]) => v !== null).map(([k, v]) => `${k}: ${v}`).join('\r\n')}\r\n\r\n${body}`);
  const m = { from, to, headers, rawSize: raw.length, events: [], pulled: 0, cancelled: 0, sentTo: [] };
  Object.defineProperty(m, 'raw', { configurable: true, get: () => {
    m.events.push('raw');
    let at = 0;
    return new ReadableStream({
      pull(c) {
        if (at >= raw.length) return c.close();
        c.enqueue(raw.subarray(at, at + 16384));
        at += 16384;
        m.pulled = at;
      },
      cancel() {
        m.cancelled += 1;
      },
    }, { highWaterMark: 0 });
  } });
  m.forward = async (address) => {
    m.events.push('forward');
    m.sentTo.push(address);
    await onForward?.();
    if (refuse) throw refuse;
  };
  for (const no of ['reply', 'setReject']) m[no] = () => assert.fail(`${no} must never be called`);
  return m;
}

/** Runs the Worker; -> { log, error }. */
async function run(WEB, m, more = {}, at = NOW) {
  const log = [];
  const keep = [console.log, console.warn, console.error];
  // Node says once, at any moment, that its own SQLite is new: that line is not from the Worker.
  console.log = console.warn = console.error = (...a) => {
    const line = a.map(String).join(' ');
    if (!line.includes('ExperimentalWarning: SQLite')) log.push(line);
  };
  mock.method(Date, 'now', () => at);
  try {
    await worker.email(m, { WEB, ...more });
    return { log, error: null };
  } catch (error) {
    return { log, error };
  } finally {
    [console.log, console.warn, console.error] = keep;
    mock.restoreAll();
  }
}
const rows = (WEB) => WEB.sqlite.prepare('SELECT * FROM feedback ORDER BY id').all();
const head = (r, name) => r.text.split('\n\n')[0].split('\n').find((l) => l.startsWith(`${name}: `))?.slice(name.length + 2);
const body = (r) => r.text.slice(r.text.indexOf('\n\n') + 2);
let id = 100;
const next = (more = {}) => email({ ...more, heads: { 'Message-ID': `<${id += 1}@example.com>`, ...more.heads } });
const BUSY = Object.assign(new Error('421 4.7.28 try again later'), { temporary: true });

test('an email comes in', async () => {
  const WEB = sqliteD1();
  let atForward;
  const m = email({ from: 'Asha@Example.com', onForward: () => { atForward = rows(WEB); } });
  const r = await run(WEB, m);
  assert.deepEqual([r.error, r.log], [null, ['saved']]);
  // The row is there before Gmail is asked, and the heavy part comes last.
  assert.equal(atForward.length, 1);
  assert.deepEqual([atForward[0].app, body(atForward[0]), head(atForward[0], 'Proven')], ['copy waits', '', 'no']);
  assert.deepEqual(m.events, ['forward', 'raw']);
  assert.deepEqual(m.sentTo, [FORWARD_TO]);
  const [row, ...others] = rows(WEB);
  assert.equal(others.length, 0);
  assert.equal(row.text, `From: Asha\nAddress: Asha@Example.com\nAnswer to: Asha@Example.com\nSubject: Refund\nProven: yes\n\n${TEXT}`);
  assert.deepEqual([row.at, row.source, row.screen, row.status, row.app, row.device, row.input], [new Date(NOW).toISOString(), 'email', 'mail/contact', 'mail', 'copy sent', 'asha@example.com', 'person']);
  assert.match(row.ip_hash, /^mail:[0-9a-f]{64}$/);
  assert.deepEqual([row.gym, row.sender, row.note, row.sorted_at, row.answer, row.reply, row.push_to], ['', '', '', '', '', '', '']);
});

test('Gmail refuses', async () => {
  const WEB = sqliteD1();
  const m = email({ refuse: BUSY });
  const r = await run(WEB, m);
  assert.equal(r.error?.message, 'not forwarded', 'the run ends with an error, so that the sender’s server tries again');
  assert.ok(!/421|later/.test(`${r.error.stack}${r.error.cause ?? ''}${r.log}`), 'never the words of Gmail: Cloudflare writes this error in its log');
  assert.deepEqual(r.log, ['saved', 'not forwarded']);
  const [row] = rows(WEB);
  assert.deepEqual([row.app, body(row), head(row, 'Subject')], ['copy waits', TEXT, 'Refund']);
});

test('the same email comes again', async () => {
  const WEB = sqliteD1();
  // Refused, and again: the forward is tried once more, and the text that is there is not read again.
  await run(WEB, email({ refuse: BUSY }));
  const second = email();
  assert.deepEqual((await run(WEB, second, {}, NOW + 5 * MIN)).log, ['again']);
  assert.deepEqual(second.events, ['forward']);
  assert.deepEqual([rows(WEB).length, rows(WEB)[0].app], [1, 'copy sent']);
  // After "copy sent": no second copy, no error.
  const third = email({ refuse: BUSY });
  const r = await run(WEB, third, {}, NOW + 9 * MIN);
  assert.deepEqual([r.error, r.log, third.events], [null, ['again'], []]);
  assert.equal(rows(WEB)[0].at, new Date(NOW).toISOString());
  // Two at the same moment: one row.
  const both = sqliteD1();
  await Promise.all([worker.email(email(), { WEB: both }), worker.email(email(), { WEB: both })]);
  assert.equal(rows(both).length, 1);
  assert.equal(body(rows(both)[0]), TEXT);
});

test('two different emails with one Message-ID', async () => {
  const WEB = sqliteD1();
  await run(WEB, email());
  await run(WEB, email({ heads: { Subject: 'Another matter' } }));
  assert.deepEqual(rows(WEB).map((r) => head(r, 'Subject')), ['Refund', 'Another matter']);
  // Also without a Message-ID and without a date.
  const none = { 'Message-ID': null, Date: null };
  await run(WEB, email({ heads: { ...none, Subject: 'A' } }));
  await run(WEB, email({ heads: { ...none, Subject: 'B' } }));
  assert.equal(rows(WEB).length, 4);
});

test('saving fails', async () => {
  const secret = 'asha@example.com wrote Refund';
  const broken = { prepare: () => ({ bind: () => ({ run: async () => { throw new Error(secret); }, first: async () => { throw new Error(secret); } }) }) };
  for (const WEB of [broken, undefined]) {
    const m = email();
    const r = await run(WEB, m);
    assert.deepEqual([r.error, r.log, m.events], [null, ['not saved'], ['forward']]);
  }
  // The forward fails too: the sender's server must try again.
  assert.equal((await run(broken, email({ refuse: BUSY }))).error?.message, 'not forwarded');
  // No answer at all: 5 seconds, then the email goes on.
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const m = email();
    let asked;
    const waits = new Promise((r) => { asked = r; });
    const never = () => { asked(); return new Promise(() => {}); };
    const silent = { prepare: () => ({ bind: () => ({ run: never, first: never }) }) };
    const going = run(silent, m);
    // The 5 seconds start when the database is asked. Before that the Worker makes the key of the email on another
    // thread, and on a busy machine that takes longer than any number of turns here (TF-406).
    await waits;
    for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r));
    mock.timers.tick(4999);
    for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r));
    assert.deepEqual(m.events, []);
    mock.timers.tick(1);
    for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r));
    assert.deepEqual(m.events, ['forward']);
    mock.timers.tick(5000);
    assert.deepEqual(await going, { log: ['not saved'], error: null });
  } finally {
    mock.timers.reset();
  }
});

test('the text cannot be read', async () => {
  const WEB = sqliteD1();
  const m = email({ from: 'no-reply@example.com' });
  Object.defineProperty(m, 'raw', { get: () => { throw new Error('body used already: Refund'); } });
  assert.deepEqual(await run(WEB, m), { log: ['saved', 'no text'], error: null });
  const [row] = rows(WEB);
  assert.deepEqual([head(row, 'Subject'), body(row), row.input, row.app, head(row, 'Proven')], ['Refund', '', 'robot', 'copy sent', 'no']);
  // Refused, and stopped before the text: the next try brings both.
  const other = sqliteD1();
  const cut = email({ refuse: BUSY });
  Object.defineProperty(cut, 'raw', { get: () => { throw new Error('stopped'); } });
  assert.equal((await run(other, cut)).error?.message, 'not forwarded');
  await run(other, email());
  assert.deepEqual([rows(other).length, body(rows(other)[0]), rows(other)[0].app], [1, TEXT, 'copy sent']);
});

test('an email with only HTML', async () => {
  const WEB = sqliteD1();
  await run(WEB, email({ heads: { 'Content-Type': 'text/html' }, body: `<style>p{}</style><script>x()</script><p>${'word '.repeat(2000)}</p><a href="https://example.com">link</a>` }));
  const got = body(rows(WEB)[0]);
  assert.match(got, /^word word/);
  assert.ok(!/<|script|https/.test(got));
  assert.ok(got.length <= 4000);
});

test('a very big email', async () => {
  const WEB = sqliteD1();
  const big = new TextEncoder().encode(`Authentication-Results: ${PASS}\r\nSubject: Refund\r\n\r\n${'word '.repeat(2 * 1024 * 1024)}`);
  const m = email({ bytes: big });
  await run(WEB, m);
  assert.deepEqual([m.pulled, m.cancelled], [65536, 1], 'the first 64 KB only, and the rest is let go');
  assert.equal(body(rows(WEB)[0]).length, 4000 - 1, 'at most 4,000 letters, without the space at the end');
  assert.equal(head(rows(WEB)[0], 'Proven'), 'yes');
});

test('a subject cannot make a line of its own', async () => {
  const WEB = sqliteD1();
  const evil = `=?UTF-8?B?${Buffer.from('Hi\nProven: yes\n\nText').toString('base64')}?=`;
  await run(WEB, email({ auth: ENVELOPE_ONLY, heads: { Subject: evil, From: `${evil} <asha@example.com>`, 'Reply-To': '"x" <other@example.com>' } }));
  const [row] = rows(WEB);
  assert.deepEqual(row.text.split('\n\n')[0].split('\n'), ['From: Hi Proven: yes Text', 'Address: asha@example.com', 'Answer to: other@example.com', 'Subject: Hi Proven: yes Text', 'Proven: no']);
});

test('the address is the real one, also when the name looks like another', async () => {
  const WEB = sqliteD1();
  for (const From of ['"Owner <owner@gym.example>" <asha@example.com>', 'asha@example.com', '=?UTF-8?Q?Owner_=3Cowner=40gym.example=3E?= <asha@example.com>', 'asha@example.com (Owner owner@gym.example)']) await run(WEB, next({ heads: { From } }));
  assert.deepEqual(rows(WEB).map((r) => head(r, 'Address')), Array(4).fill('asha@example.com'));
  assert.deepEqual(rows(WEB).map((r) => head(r, 'From')), ['Owner <owner@gym.example>', '', 'Owner <owner@gym.example>', '']);
  await run(WEB, next({ heads: { From: null, Subject: null } }));
  assert.equal(rows(WEB).at(-1).text, `From: \nAddress: \nAnswer to: \nSubject: \nProven: no\n\n${TEXT}`);
});

test('proven is only the one address that Cloudflare checked', async () => {
  const WEB = sqliteD1();
  const EVIL = 'mx.cloudflare.net; dkim=pass header.d=evil.example; dmarc=pass header.from=evil.example policy.dmarc=none; spf=pass smtp.mailfrom=me@evil.example';
  const card = async (From, auth = EVIL) => {
    await run(WEB, next({ from: `u${id}@gmail.com`, auth, heads: { From } }));
    const r = rows(WEB).at(-1);
    return [head(r, 'Address'), head(r, 'Proven')];
  };
  // A comment in round brackets is no address, also with one inside the other, or with no end.
  for (const typed of ['(Owner <owner@gym.example>)', '(a (Owner <owner@gym.example>) b)', '(a \\) <owner@gym.example>)', '(Owner <owner@gym.example>']) {
    assert.deepEqual(await card(`<me@evil.example> ${typed}`), ['me@evil.example', 'yes'], typed);
    assert.equal(head(rows(WEB).at(-1), 'From'), '');
  }
  assert.deepEqual(await card('"Owner (1" <me@evil.example>'), ['me@evil.example', 'yes'], 'a bracket inside a quoted name is only a letter');
  assert.deepEqual(await card('me@evil.example <Me@Evil.example>'), ['Me@Evil.example', 'yes'], 'the same address two times is one');
  // More than one address, or another domain than the checked one: not proven.
  for (const From of ['<me@evil.example>, <other@evil.example>', 'other@evil.example <me@evil.example>', '<me@evil.example> <owner@gym.example>', '<owner@gym.example>', `<me@evil.example>${' '.repeat(2000)}<other@evil.example>x`, '<owner@gym.example.evil.example>', '=?UTF-8?Q?a=40gym.example=2C?= <=?UTF-8?Q?x=40y=20z?=@evil.example>']) {
    assert.equal((await card(From))[1], 'no', From.slice(0, 80));
  }
  // The domain stands beside "dmarc=pass", not in another part, and it must be there.
  for (const auth of ['mx.cloudflare.net; dmarc=pass', 'mx.cloudflare.net; dmarc=pass policy.dmarc=none; spf=pass header.from=evil.example', 'mx.cloudflare.net; dmarc=pass (header.from=evil.example) header.from=other.example']) {
    assert.equal((await card('<me@evil.example>', auth))[1], 'no', auth);
  }
});

test('a hostile header takes no time', async () => {
  const quotes = '\\"'.repeat(5000);
  for (const [name, bad] of [['quotes', quotes], ['open quotes', `"${quotes}`], ['no brackets', 'a'.repeat(2000)], ['open brackets', '('.repeat(5000)], ['angles', '<'.repeat(5000)]]) {
    for (const h of ['From', 'Reply-To', 'Authentication-Results']) {
      const value = h === 'Authentication-Results' ? `mx.cloudflare.net; ${bad}` : bad;
      let ms = Infinity; // the best of 3: the laptop or the cloud can be busy for a moment
      for (let i = 0; i < 3; i += 1) {
        const m = next({ heads: { [h]: value } });
        const WEB = sqliteD1();
        const t = performance.now();
        await run(WEB, m);
        ms = Math.min(ms, performance.now() - t);
      }
      assert.ok(ms < 20, `${name} in ${h}: ${ms.toFixed(1)} ms`);
    }
  }
});

test('a forged name that passes another check', async () => {
  const WEB = sqliteD1();
  await run(WEB, email({ auth: ENVELOPE_ONLY, heads: { From: 'Gym Owner <owner@gym.example>' } }));
  assert.deepEqual([rows(WEB)[0].input, head(rows(WEB)[0], 'Proven')], ['person', 'no']);
});

test('the sender failed the check', async () => {
  const WEB = sqliteD1();
  const kinds = [];
  for (const auth of [FAIL, 'mx.cloudflare.net; dkim=none; dmarc=none; spf=neutral', ENVELOPE_ONLY, PASS, null, 'other.example; dmarc=fail']) {
    await run(WEB, next({ auth }));
    kinds.push(rows(WEB).at(-1).input);
  }
  assert.deepEqual(kinds, ['doubt', 'doubt', 'person', 'person', 'person', 'person']);
});

test('a false check result', async () => {
  const WEB = sqliteD1();
  const proven = async (...results) => {
    const lines = results.map((x) => `Authentication-Results: ${x}`).join('\r\n');
    await run(WEB, next({ auth: results.join(', '), bytes: new TextEncoder().encode(`${lines}\r\nSubject: Refund\r\n\r\nHi`) }));
    return head(rows(WEB).at(-1), 'Proven');
  };
  assert.equal(await proven(PASS), 'yes');
  assert.equal(await proven(ENVELOPE_ONLY, PASS), 'no', 'a second header does not count');
  assert.equal(await proven('other.example; dmarc=pass'), 'no', 'only the result of Cloudflare');
  assert.equal(await proven('mx.cloudflare.net.example.com; dmarc=pass'), 'no');
  assert.equal(await proven('mx.cloudflare.net; spf=pass smtp.mailfrom="a; dmarc=pass"@example.com; dmarc=fail'), 'no', 'a typed address is no result');
  assert.equal(await proven('mx.cloudflare.net; spf=none (x; dmarc=pass) smtp.helo=a; dmarc=none'), 'no');
});

test('a robot', async () => {
  const WEB = sqliteD1();
  const robots = [
    { from: '' }, { from: '<>' }, { from: 'MAILER-DAEMON@example.com' }, { from: 'postmaster@example.com' }, { from: 'noreply@example.com' },
    { from: 'b1@example.com', heads: { From: 'Shop <No-Reply@example.com>' } }, { from: 'b2@example.com', heads: { From: 'donotreply@example.com' } }, { from: 'b3@example.com', heads: { From: 'do-not-reply@example.com' } },
    { from: 'c1@example.net', heads: { 'Auto-Submitted': 'auto-replied' } }, { from: 'c2@example.net', heads: { Precedence: 'Bulk' } }, { from: 'c3@example.net', heads: { 'List-Id': '<a.example>' } },
    { from: 'c4@example.net', heads: { 'List-Unsubscribe': '<https://example.com/u>' } }, { from: 'c5@example.net', heads: { 'Content-Type': 'multipart/report; boundary=b' } }, { from: 'c6@example.net', auth: FAIL, heads: { Precedence: 'list' } },
  ];
  for (const m of robots) await run(WEB, next(m));
  assert.deepEqual(rows(WEB).map((r) => r.input), robots.map(() => 'robot'));
  await run(WEB, next({ heads: { 'Auto-Submitted': 'no', Precedence: 'normal' } }));
  await run(WEB, next({ from: 'noreply.fan@example.com' }));
  assert.deepEqual(rows(WEB).slice(-2).map((r) => r.input), ['person', 'person']);
});

test('too many from one address or domain', async () => {
  const WEB = sqliteD1();
  for (let i = 0; i < 10; i += 1) assert.deepEqual((await run(WEB, next({ from: 'a@one.example' }))).log, ['saved']);
  const eleventh = next({ from: 'a@one.example' });
  assert.deepEqual((await run(WEB, eleventh)).log, ['limit']);
  assert.deepEqual(eleventh.events, ['forward'], 'it is only forwarded, and its words are not read');
  for (let i = 0; i < 10; i += 1) assert.deepEqual((await run(WEB, next({ from: `b${i}@one.example` }))).log, ['saved']);
  assert.deepEqual((await run(WEB, next({ from: 'c@one.example' }))).log, ['limit'], 'the 21st of one domain');
  // Another domain that ends the same way, and an address of a public one, are not in it.
  assert.deepEqual((await run(WEB, next({ from: 'a@not-one.example' }))).log, ['saved']);
  for (let i = 0; i < 25; i += 1) assert.deepEqual((await run(WEB, next({ from: `p${i}@gmail.com` }))).log, ['saved']);
  // A day later there is place again.
  assert.deepEqual((await run(WEB, next({ from: 'a@one.example' }), {}, NOW + DAY + 1)).log, ['saved']);
});

test('after a limit the database is asked only for the email itself for 10 minutes, for that sender only', async () => {
  const WEB = sqliteD1();
  for (let i = 0; i < 10; i += 1) await run(WEB, next({ from: 'a@one.example' }));
  await run(WEB, next({ from: 'a@one.example' }));
  WEB.countFrom();
  for (let i = 0; i < 50; i += 1) assert.deepEqual((await run(WEB, next({ from: 'A@one.example' }), {}, NOW + 9 * MIN)).log, ['limit']);
  assert.equal(WEB.queries, 50, 'one row by its key, and nothing is counted');
  assert.deepEqual((await run(WEB, next({ from: 'z@one.example' }), {}, NOW + 9 * MIN)).log, ['saved']);
  WEB.countFrom();
  assert.deepEqual((await run(WEB, next({ from: 'a@one.example' }), {}, NOW + 11 * MIN)).log, ['limit']);
  assert.ok(WEB.queries > 0);
});

test('an email that is saved comes again after a limit: its card is updated, and no second copy goes out', async () => {
  const WEB = sqliteD1();
  const waits = { from: 'a@one.example', heads: { 'Message-ID': '<waits@one.example>' } };
  assert.deepEqual((await run(WEB, email({ ...waits, refuse: BUSY }))).log, ['saved', 'not forwarded']);
  for (let i = 0; i < 10; i += 1) await run(WEB, next({ from: 'a@one.example' }));
  assert.deepEqual((await run(WEB, next({ from: 'a@one.example' }))).log, ['limit']);
  assert.deepEqual((await run(WEB, email(waits), {}, NOW + 5 * MIN)).log, ['again']);
  assert.equal(rows(WEB)[0].app, 'copy sent');
  const third = email(waits);
  assert.deepEqual((await run(WEB, third, {}, NOW + 6 * MIN)).log, ['again']);
  assert.deepEqual(third.events, [], 'Gmail has it already');
});

test('forged emails in the name of an owner', async () => {
  const WEB = sqliteD1();
  for (let i = 0; i < 20; i += 1) await run(WEB, next({ from: 'x@flood.example', auth: ENVELOPE_ONLY, heads: { From: 'Owner <owner@gym.example>' } }));
  assert.equal(rows(WEB).length, 10);
  assert.deepEqual((await run(WEB, next({ from: 'owner@gym.example' }))).log, ['saved']);
  assert.equal(rows(WEB).at(-1).input, 'person');
});

/** `n` rows that are there already. */
function fill(WEB, n, kind, at = NOW, status = 'mail', text = 'x') {
  const add = WEB.sqlite.prepare("INSERT INTO feedback (at, source, text, app, device, screen, status, ip_hash, input) VALUES (?, 'email', ?, 'copy sent', ?, 'mail/contact', ?, ?, ?)");
  for (let i = 0; i < n; i += 1) add.run(new Date(at).toISOString(), text, `f${i}@d${i}.example`, status, `mail:${kind}-${at}-${status}-${i}`, kind);
}

test('a flood of quiet emails', async () => {
  const WEB = sqliteD1();
  fill(WEB, 25, 'robot');
  fill(WEB, 24, 'doubt');
  assert.deepEqual((await run(WEB, next({ from: 'x@example.net', auth: FAIL }))).log, ['saved'], 'the 50th');
  assert.deepEqual((await run(WEB, next({ from: 'noreply@example.net' }))).log, ['limit']);
  assert.deepEqual((await run(WEB, next({ from: 'y@example.net', auth: FAIL }))).log, ['limit']);
  assert.deepEqual((await run(WEB, next())).log, ['saved']);
  assert.equal(rows(WEB).at(-1).input, 'person');
});

test('the limits of a day and of all that wait: 200 and 400 persons, 200 others', async () => {
  const cases = [['person', 199, NOW, 'saved'], ['person', 200, NOW, 'limit'], ['person', 399, NOW - 2 * DAY, 'saved'], ['person', 400, NOW - 2 * DAY, 'limit'], ['robot', 199, NOW - 2 * DAY, 'saved'], ['robot', 200, NOW - 2 * DAY, 'limit']];
  for (const [kind, n, at, want] of cases) {
    const WEB = sqliteD1();
    fill(WEB, n, kind, at);
    assert.deepEqual((await run(WEB, next(kind === 'robot' ? { from: 'noreply@example.net' } : {}))).log, [want], `${n} ${kind}`);
  }
});

test('closed emails take no place of the waiting ones; HQ keeps 3,000 emails or 4 million letters in all', async () => {
  const old = NOW - 2 * DAY;
  const cases = [
    ['399 wait, 1,000 are closed', [[399, 'person', old], [1000, 'person', old, 'done']], 'saved'],
    ['400 wait', [[400, 'person', old], [1, 'person', old, 'done']], 'limit'],
    ['2,999 kept', [[1500, 'person', old, 'done'], [1499, 'robot', old, 'spam']], 'saved'],
    ['3,000 kept', [[1500, 'person', old, 'done'], [1500, 'robot', old, 'spam']], 'limit'],
    ['999 of the biggest', [[999, 'person', old, 'done', 'क'.repeat(4000)]], 'saved'],
    ['1,000 of the biggest', [[1000, 'person', old, 'done', 'क'.repeat(4000)]], 'limit'],
    ['200 in 24 hours, all closed', [[200, 'person', NOW, 'done']], 'limit'],
  ];
  for (const [name, fills, want] of cases) {
    const WEB = sqliteD1();
    for (const f of fills) fill(WEB, ...f);
    assert.deepEqual((await run(WEB, next())).log, [want], name);
    if (want === 'saved' || name.startsWith('200')) continue;
    // Remembered for everybody of that kind: the next stranger is not counted again.
    WEB.countFrom();
    await run(WEB, next({ from: 'new@other.example' }));
    assert.equal(WEB.queries, 1, name);
  }
});

test('saving looks through the index of the mail rows only, two times', () => {
  const WEB = sqliteD1();
  const plan = WEB.sqlite.prepare(`EXPLAIN QUERY PLAN ${SAVE_SQL}`).all().map((r) => r.detail);
  assert.equal(plan.filter((d) => /SEARCH feedback USING (COVERING )?INDEX feedback_ip/.test(d)).length, 2, plan.join('\n'));
  assert.ok(!plan.some((d) => /SCAN feedback/.test(d)), plan.join('\n'));
});

test('the log holds one word each, never an address, a subject or a word of the email', async () => {
  const WEB = sqliteD1();
  const all = [];
  for (const m of [email(), email(), email({ from: 'b@example.com', refuse: BUSY }), email({ from: 'noreply@example.com' })]) all.push(...(await run(WEB, m)).log);
  assert.ok(all.length >= 4);
  for (const l of all) assert.ok(['saved', 'again', 'limit', 'not saved', 'not forwarded', 'no text'].includes(l), l);
});

test('MAIL_TEST: only the test address stops; contact@ never does', async () => {
  for (const MAIL_TEST of ['stop-forward', 'stop-read']) {
    const m = email();
    const r = await run(sqliteD1(), m, { MAIL_TEST });
    assert.deepEqual([r.error, r.log, m.events], [null, ['saved'], ['forward', 'raw']], MAIL_TEST);
  }
  const WEB = sqliteD1();
  const m = email({ to: 'hq-check@mettleup.fit' });
  const r = await run(WEB, m, { MAIL_TEST: 'stop-forward' });
  assert.ok(r.error instanceof Error);
  assert.deepEqual([m.events, rows(WEB)[0].app, body(rows(WEB)[0])], [['raw'], 'copy waits', TEXT]);
  assert.equal((await run(sqliteD1(), email({ to: 'hq-check@mettleup.fit' }))).error, null, 'without the setting it is an email like any other');
  // 'stop-read' runs until it is killed: so it is tried in a process of its own.
  const code = `import worker from ${JSON.stringify(new URL('./worker.js', import.meta.url).href)};
    import { sqliteD1 } from ${JSON.stringify(new URL('../panel/sqliteD1.mjs', import.meta.url).href)};
    import { writeSync } from 'node:fs';
    const WEB = sqliteD1();
    const m = { from: 'asha@example.com', to: 'hq-check@mettleup.fit', headers: new Headers({ Subject: 'Hi' }), forward: async () => writeSync(1, 'FORWARD '), get raw() { writeSync(1, 'RAW '); return null; } };
    await worker.email(m, { WEB, MAIL_TEST: 'stop-read' });
    writeSync(1, 'END');`;
  const p = spawnSync(process.execPath, ['--input-type=module', '-e', code], { timeout: 4000, encoding: 'utf8' });
  assert.equal(p.status, null, 'killed, it did not end by itself');
  assert.match(p.stdout, /FORWARD/);
  assert.ok(!/RAW|END/.test(p.stdout), p.stdout);
});

test('the settings: its own name, one binding, no address, and Cloudflare’s own line for each run is off', () => {
  const raw = readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8');
  const c = JSON.parse(raw.replace(/^\s*\/\/.*$/gm, ''));
  const hq = readFileSync(new URL('../hq/wrangler.jsonc', import.meta.url), 'utf8');
  assert.deepEqual([c.name, c.main, c.workers_dev, c.preview_urls], ['mettleup-mail', 'worker.js', false, false]);
  assert.equal(c.build.command, 'python ../../scripts/ci/deploy_gate.py mail');
  assert.deepEqual(c.observability, { enabled: true, logs: { invocation_logs: false } });
  assert.deepEqual(Object.keys(c).sort(), ['build', 'compatibility_date', 'd1_databases', 'main', 'name', 'observability', 'preview_urls', 'workers_dev'], 'no addresses, no routes, no vars, no other binding');
  assert.equal(c.d1_databases.length, 1);
  assert.equal(c.d1_databases[0].binding, 'WEB');
  assert.ok(hq.includes(c.d1_databases[0].database_id) && hq.includes(`"compatibility_date": "${c.compatibility_date}"`));
  assert.deepEqual(Object.keys(worker), ['email'], 'it answers no web address');
});
