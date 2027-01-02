// node --test scripts/watch  (CI: ci.yml "Panel Worker tests"). #34 alerts, 28 Oct 2026.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { fenceSafe, issueFor, main as crashMain, newKinds, sigOfTitle } from './crashes.mjs';
import { CHECKS, NOTICES, backupOk, main as outageMain, noticePlan, ownerStatsOk, plan, reportBody, runCheck, titleFor, whatsappOk, whatsappRepliesOk } from './outage.mjs';

const HQ_STATUS = 'https://hq.mettleup.fit/room/status';
const STATS = 'https://mettleup.fit/@aucksy.json';
const quiet = { tries: 2, gapMs: 0, timeoutMs: 1000, wait: async () => undefined };

/** A fake internet: the sites answer as told; GitHub keeps issues in memory. */
function world({ downUrls = [], issues = [], d1Rows = [], isPrivate = true, whatsapp = null, hq = null } = {}) {
  const calls = [];
  const state = { issues: issues.map((i) => ({ ...i })), next: Math.max(99, ...issues.map((i) => Number(i.number) || 0)) + 1, labels: new Set() };
  const json = (status, body) => new Response(body == null ? null : JSON.stringify(body), { status });
  const fetchImpl = async (url, init = {}) => {
    const method = init.method ?? 'GET';
    calls.push(`${method} ${url}`);
    if (url.startsWith('https://api.github.com/repos/o/r')) {
      assert.equal(init.headers.Authorization, 'Bearer gh-token');
      const path = url.slice('https://api.github.com/repos/o/r'.length);
      const body = init.body ? JSON.parse(init.body) : null;
      if (path === '' && method === 'GET') return json(200, { private: isPrivate });
      if (path.startsWith('/issues?')) {
        const q = new URL(`https://x${path}`).searchParams;
        return json(200, state.issues.filter((i) => i.labels.includes(q.get('labels')) && (q.get('state') === 'all' || i.state === q.get('state'))));
      }
      if (path.startsWith('/labels/')) return state.labels.has(decodeURIComponent(path.slice(8))) ? json(200, {}) : json(404, { message: 'Not Found' });
      if (path === '/labels') return state.labels.add(body.name), json(201, body);
      if (path === '/issues' && method === 'POST') {
        const issue = { number: state.next++, state: 'open', title: body.title, body: body.body, labels: body.labels, comments: [] };
        state.issues.push(issue);
        return json(201, issue);
      }
      const m = /^\/issues\/(\d+)(\/comments)?$/.exec(path);
      const issue = m && state.issues.find((i) => i.number === Number(m[1]));
      if (issue && m[2]) return issue.comments.push(body.body), json(201, {});
      if (issue && method === 'PATCH') return Object.assign(issue, body), json(200, issue);
      return json(404, {});
    }
    if (url.startsWith('https://api.cloudflare.com/')) {
      assert.equal(init.headers.Authorization, 'Bearer cf-token');
      assert.match(JSON.parse(init.body).sql, /^SELECT /);
      return json(200, { success: true, result: [{ results: d1Rows }] });
    }
    if (whatsapp && url === 'https://app.mettleup.fit/api/whatsapp/status') return json(200, whatsapp);
    if (hq && (url === HQ_STATUS || url === hq.url)) return hq.answer(url);
    if (downUrls.includes(url)) return new Response('Bad gateway', { status: 502 });
    if (url.includes('/rest/v1/')) return new Response('[]', { status: 200 });
    if (String(url).endsWith('/backup/status')) return new Response('{"setUp":true,"fresh":true,"lastRunOk":true}', { status: 200 });
    if (url === STATS) return json(200, { kg: 1000, workouts: 5 });
    return new Response('<html><div id="root"></div></html>', { status: 200 });
  };
  return { fetchImpl, state, calls };
}

const env = { GITHUB_TOKEN: 'gh-token', GITHUB_REPOSITORY: 'o/r' };

test('a check is retried before it counts as down, and says why', async () => {
  let n = 0;
  const flaky = async () => (++n === 1 ? new Response('', { status: 503 }) : new Response('[]', { status: 200 }));
  assert.equal(await runCheck(CHECKS[3], { fetchImpl: flaky, ...quiet }), null);
  const down = async () => new Response('', { status: 502 });
  assert.equal(await runCheck(CHECKS[0], { fetchImpl: down, ...quiet }), 'answered 502');
  const dead = async () => {
    throw new TypeError('fetch failed');
  };
  const quietLog = console.log;
  console.log = () => {};
  try {
    assert.match(await runCheck(CHECKS[0], { fetchImpl: dead, ...quiet }), /could not connect/);
  } finally {
    console.log = quietLog;
  }
});

test('what to do: open, change only when what is down changes, close when back', () => {
  const a = [{ name: 'Admin app (app.mettleup.fit)', why: 'answered 502' }];
  assert.deepEqual(plan([], null), { kind: 'none' });
  assert.equal(plan(a, null).kind, 'open');
  assert.equal(titleFor(a), 'Outage: Admin app not answering');
  assert.deepEqual(plan(a, { title: titleFor(a) }), { kind: 'none' });
  assert.equal(plan([...a, { name: 'HQ (hq.mettleup.fit)', why: 'x' }], { title: titleFor(a) }).kind, 'change');
  assert.deepEqual(plan([], { title: titleFor(a) }), { kind: 'close' });
  assert.match(reportBody(a, 'now', ''), /@aucksy/);
});

test('an outage opens one issue, stays quiet while the same, and closes itself when back', async () => {
  const log = console.log;
  console.log = () => {};
  try {
    const w = world({ downUrls: ['https://app.mettleup.fit/'] });
    await outageMain({ env, fetchImpl: w.fetchImpl, checkOpts: quiet });
    assert.equal(w.state.issues.length, 1);
    assert.deepEqual(w.state.issues[0].labels, ['outage']);
    assert.match(w.state.issues[0].title, /Admin app/);
    await outageMain({ env, fetchImpl: w.fetchImpl, checkOpts: quiet });
    assert.equal(w.state.issues.length, 1);
    assert.equal(w.state.issues[0].comments.length, 0);
    const back = world({ issues: w.state.issues });
    await outageMain({ env, fetchImpl: back.fetchImpl, checkOpts: quiet });
    assert.equal(back.state.issues[0].state, 'closed');
    assert.match(back.state.issues[0].comments[0], /Everything answers again/);
    const fine = world();
    await outageMain({ env, fetchImpl: fine.fetchImpl, checkOpts: quiet });
    assert.ok(!fine.calls.some((c) => c.startsWith('POST')));
  } finally {
    console.log = log;
  }
});

test('crash kinds: signature from a title, safe text, only new kinds, at most 5', () => {
  assert.equal(sigOfTitle('Crash [0123456789ab] Admin app: x'), '0123456789ab');
  assert.equal(sigOfTitle('Outage'), null);
  assert.equal(fenceSafe('a ```b``` @someone'), "a '''b''' (at)someone");
  const rows = Array.from({ length: 8 }, (_, i) => ({ sig: `sig:${String(i).repeat(12)}`, source: 'member', n: 2, text: 'TypeError: x' }));
  const known = new Set(['000000000000']);
  const fresh = newKinds([...rows, { sig: 'sig:bad' }], known);
  assert.equal(fresh.length, 5);
  assert.equal(fresh[0].sig, '111111111111');
  const issue = issueFor({ ...fresh[0], app: '0.59.0', screen: 'screen', first: 'a', last: 'b', text: 'TypeError: x\n  at `A` @evil' });
  assert.equal(issue.title, 'Crash [111111111111] Member app');
  // R-445: the repo is private, so the scrubbed error text is in the body (never the title), fenced.
  assert.ok(!issue.title.includes('TypeError'));
  assert.ok(issue.body.includes("TypeError: x\n  at 'A' (at)evil"));
  assert.ok(!issue.body.includes('@evil'));
  assert.match(issue.body, /@aucksy/);
});

test('crash alerts stay off without the Cloudflare token, and open issues for new kinds with it', async () => {
  const log = console.log;
  console.log = () => {};
  try {
    const off = world();
    assert.deepEqual(await crashMain({ env, fetchImpl: off.fetchImpl }), { opened: 0, skipped: true });
    assert.equal(off.calls.length, 0);
    const rows = [
      { sig: 'sig:aaaaaaaaaaaa', source: 'admin', n: 3, first: 'f', last: 'l', app: '2026-10-28', screen: '/members', text: 'TypeError: a' },
      { sig: 'sig:bbbbbbbbbbbb', source: 'member', n: 1, first: 'f', last: 'l', app: '0.59.0', screen: 'app', text: 'Error: b' },
    ];
    const w = world({ d1Rows: rows, issues: [{ number: 1, state: 'closed', title: 'Crash [bbbbbbbbbbbb] Member app: Error: b', labels: ['crash'] }] });
    const r = await crashMain({ env: { ...env, CLOUDFLARE_API_TOKEN: 'cf-token', CLOUDFLARE_ACCOUNT_ID: 'acc' }, fetchImpl: w.fetchImpl });
    assert.equal(r.opened, 1);
    assert.match(w.state.issues.at(-1).title, /^Crash \[aaaaaaaaaaaa\] Admin app/);
    // R-445 (D2): never to a repo that is not private.
    const pub = world({ d1Rows: rows, isPrivate: false });
    const no = await crashMain({ env: { ...env, CLOUDFLARE_API_TOKEN: 'cf-token', CLOUDFLARE_ACCOUNT_ID: 'acc' }, fetchImpl: pub.fetchImpl });
    assert.deepEqual(no, { opened: 0, refused: true });
    assert.ok(!pub.calls.some((c) => c.startsWith('POST https://api.github.com')));
  } finally {
    console.log = log;
  }
});

test('the nightly backup check: anything but a fresh copy is an alarm (F566: also a backup that is unhooked)', async () => {
  assert.equal(backupOk(200, '<html>sign in</html>'), false, 'the address is gone');
  assert.equal(backupOk(200, '{"setUp":false,"fresh":false}'), false, 'the store is unhooked');
  assert.equal(backupOk(200, 'null'), false);
  assert.equal(backupOk(503, '{"setUp":true,"fresh":false}'), false);
  assert.equal(backupOk(200, '{"setUp":true,"fresh":true,"lastRunOk":true}'), true);
  assert.equal(backupOk(200, '{"setUp":true,"fresh":false,"lastRunOk":false}'), false);
  const check = CHECKS.find((c) => c.url.endsWith('/backup/status'));
  const late = async () => new Response('{"setUp":true,"fresh":false}', { status: 200 });
  assert.match(await runCheck(check, { fetchImpl: late, ...quiet }), /failed or is late/);
});

test('the owner stats page (F689): only an answer with a total above 0 kg is fine; an alarm says members are not affected', async () => {
  assert.equal(ownerStatsOk(200, '{"kg":1000,"workouts":5}'), true);
  for (const [status, text] of [[200, '{"kg":0}'], [200, '{"kg":"1000"}'], [200, '{}'], [200, 'null'], [200, '<html>'], [404, '{"kg":1000}'], [503, '']]) {
    assert.equal(ownerStatsOk(status, text), false, `${status} ${text}`);
  }
  const check = CHECKS.find((c) => c.url === STATS);
  const log = console.log;
  console.log = () => {};
  try {
    assert.match(await runCheck(check, { fetchImpl: async () => new Response('{"kg":0}', { status: 200 }), ...quiet }), /does not show the total kilos/);
    const w = world({ downUrls: [STATS] });
    await outageMain({ env, fetchImpl: w.fetchImpl, checkOpts: quiet });
    assert.equal(w.state.issues.length, 1);
    assert.equal(w.state.issues[0].title, 'Outage: Owner stats page not working');
    assert.match(w.state.issues[0].body, /answered 502/);
    assert.match(w.state.issues[0].body, /Members and gyms are not affected/);
    const back = world({ issues: w.state.issues });
    await outageMain({ env, fetchImpl: back.fetchImpl, checkOpts: quiet });
    assert.equal(back.state.issues[0].state, 'closed');
  } finally {
    console.log = log;
  }
});

// F551 (R-1223): the second way beside HQ's email, with no part of HQ in it: the watch asks the panel itself.
const WA = { on: true, down: null, replies: null, sure: true, heardAt: 1 };

test('WhatsApp check: never an alarm when all is well, switched off, not sure, or not deployed yet', () => {
  for (const [status, text] of [[404, 'Not found'], [200, '<html>'], [200, '{}'], [200, 'null'], [200, '{"on":false}'], [200, JSON.stringify(WA)], [200, JSON.stringify({ ...WA, sure: false })]]) {
    assert.equal(whatsappOk(status, text), true, text);
    assert.equal(whatsappRepliesOk(status, text), true, text);
  }
  assert.equal(whatsappOk(200, JSON.stringify({ ...WA, down: 'silent' })), false);
  assert.equal(whatsappRepliesOk(200, JSON.stringify({ ...WA, replies: 'token' })), false);
  assert.equal(whatsappOk(200, JSON.stringify({ ...WA, replies: 'token' })), true);
});

test('WhatsApp stopped: one issue that says members may be stopped, in plain words for each fault; closed when back', async () => {
  const log = console.log;
  console.log = () => {};
  try {
    const words = {
      silent: /people tried to verify with WhatsApp, but no message has reached MettleUp/,
      setup: /a setting is missing on our server/,
      database: /our small database does not answer/,
      number: /Meta says that the MettleUp number is not connected/,
    };
    for (const [down, text] of Object.entries(words)) {
      const w = world({ whatsapp: { ...WA, down } });
      await outageMain({ env, fetchImpl: w.fetchImpl, checkOpts: quiet });
      assert.equal(w.state.issues.length, 1, down);
      assert.equal(w.state.issues[0].title, 'Outage: Verify with WhatsApp not answering');
      assert.match(w.state.issues[0].body, text);
      assert.match(w.state.issues[0].body, /New members cannot join, and owners cannot reset their PIN/);
      assert.match(w.state.issues[0].body, /Members or gyms may not be able/);
      const back = world({ whatsapp: WA, issues: w.state.issues });
      await outageMain({ env, fetchImpl: back.fetchImpl, checkOpts: quiet });
      assert.equal(back.state.issues[0].state, 'closed');
    }
  } finally {
    console.log = log;
  }
});

test('the WhatsApp status address answers 500 or more: an alarm with its own words, after the same tries as the others', async () => {
  for (const status of [500, 502, 503]) {
    assert.equal(whatsappOk(status, 'error'), false);
    assert.equal(whatsappRepliesOk(status, 'error'), true, 'the check above says it');
  }
  const check = CHECKS.find((c) => c.name.startsWith('Verify with WhatsApp'));
  const log = console.log;
  console.log = () => {};
  try {
    const url = 'https://app.mettleup.fit/api/whatsapp/status';
    const w = world({ downUrls: [url] });
    await outageMain({ env, fetchImpl: w.fetchImpl, checkOpts: quiet });
    assert.equal(w.state.issues[0].title, 'Outage: Verify with WhatsApp not answering');
    assert.match(w.state.issues[0].body, /our server answered with an error \(502\), so we cannot see if WhatsApp messages still reach MettleUp/);
    assert.match(w.state.issues[0].body, /Tell Claude: whatsapp alarm, status/);
    // One bad try and then a good one is no alarm: an error answer, or no answer at all.
    for (const first of [() => new Response('error', { status: 500 }), () => { throw new TypeError('fetch failed'); }]) {
      let n = 0;
      const flaky = async () => (++n === 1 ? first() : new Response(JSON.stringify(WA), { status: 200 }));
      assert.equal(await runCheck(check, { fetchImpl: flaky, ...quiet }), null);
      assert.equal(n, 2);
    }
    assert.match(await runCheck(check, { fetchImpl: async () => { throw new TypeError('fetch failed'); }, ...quiet }), /could not connect/);
  } finally {
    console.log = log;
  }
});

test('only the WhatsApp replies stopped: the issue says that members are not affected', async () => {
  const log = console.log;
  console.log = () => {};
  try {
    const w = world({ whatsapp: { ...WA, replies: 'token' } });
    await outageMain({ env, fetchImpl: w.fetchImpl, checkOpts: quiet });
    assert.equal(w.state.issues[0].title, 'Outage: WhatsApp replies not working');
    assert.match(w.state.issues[0].body, /Members and gyms are not affected\./);
    assert.match(w.state.issues[0].body, /members can still verify, but MettleUp cannot answer them in WhatsApp/);
    // Both at once: the big one only.
    const both = world({ whatsapp: { ...WA, down: 'silent', replies: 'token' } });
    await outageMain({ env, fetchImpl: both.fetchImpl, checkOpts: quiet });
    assert.equal(both.state.issues[0].title, 'Outage: Verify with WhatsApp not answering');
  } finally {
    console.log = log;
  }
});

// F559 (R-1228): with two different texts every timed run would skip the job, and nobody would know.
test("GitHub's timer and the job's condition hold the same text, and the issue does not promise 10 minutes", () => {
  const yml = readFileSync(new URL('../../.github/workflows/watch.yml', import.meta.url), 'utf8');
  const cron = /- cron: '([^']+)'/.exec(yml)?.[1];
  const condition = /github\.event\.schedule == '([^']+)'/.exec(yml)?.[1];
  assert.equal(cron, '7-57/10 * * * *');
  assert.equal(condition, cron);
  for (const members of [true, false]) assert.doesNotMatch(reportBody([{ name: 'x', why: 'y', members }], 'now', ''), /every 10 minutes/);
});

// R-1187 HQ: storage line: two notices with their own words (label hq-notice), never an outage.
const LOOK = 'HQ has a new line for you';
const URGENT = 'HQ has an urgent line for you';
const says = (look, urgent) => () => new Response(JSON.stringify({ look, urgent }), { status: 200 });
const hush = async (fn) => {
  const was = [console.log, console.error];
  console.log = console.error = () => {};
  try {
    return await fn();
  } finally {
    [console.log, console.error] = was;
  }
};
/** One run of the watch over the issues of the run before. */
const watchOnce = async (answer, issues = [], more = {}, opts = {}) => {
  const w = world({ issues, hq: { answer }, ...more });
  await hush(() => outageMain({ env: { ...env, ...more.env }, fetchImpl: w.fetchImpl, checkOpts: { ...quiet, tries: 3 }, ...opts }));
  return w;
};
const open = (w) => w.state.issues.filter((i) => i.state === 'open').map((i) => i.title);

test('HQ notice, the plan: only OPEN issues count', () => {
  const issue = (number, title) => ({ number, title, state: 'open' });
  assert.deepEqual(noticePlan({ look: true, urgent: false }, []), { open: ['look'], close: [] });
  assert.deepEqual(noticePlan({ look: true, urgent: false }, [issue(4, LOOK)]), { open: [], close: [] });
  assert.deepEqual(noticePlan({ look: false, urgent: true }, [issue(4, LOOK)]), { open: ['urgent'], close: [{ number: 4, kind: 'look' }] });
  assert.deepEqual(noticePlan({ look: false, urgent: false }, [issue(4, LOOK), issue(5, URGENT), issue(6, 'Something else')]), { open: [], close: [{ number: 4, kind: 'look' }, { number: 5, kind: 'urgent' }] });
  for (const odd of [null, undefined, {}, { look: 1, urgent: 0 }, { look: true }]) assert.deepEqual(noticePlan(odd, [issue(4, LOOK)]), { open: [], close: [] });
});

test('HQ notice: look opens one, still look opens none, look to urgent swaps, both false closes, look again is a NEW issue', async () => {
  let w = await watchOnce(says(true, false));
  assert.deepEqual(open(w), [LOOK]);
  assert.deepEqual(w.state.issues[0].labels, ['hq-notice']);
  assert.equal(w.state.issues[0].body, 'There is a new line under Needs you in HQ. Open hq.mettleup.fit and read it. This notice closes by itself after two days. If you close it before, a new one comes.\n\n@aucksy');
  w = await watchOnce(says(true, false), w.state.issues);
  assert.equal(w.state.issues.length, 1);
  assert.equal(w.state.issues[0].comments.length, 0);
  w = await watchOnce(says(false, true), w.state.issues);
  assert.deepEqual(open(w), [URGENT]);
  assert.deepEqual(w.state.issues[0].comments, ['This notice is closed. It does not mean that the line in HQ is solved. Open hq.mettleup.fit to see it.']);
  assert.equal(w.state.issues[1].body, 'There is an urgent line under Needs you in HQ. Open hq.mettleup.fit and read it now. This notice closes by itself when the line is solved. If you close it before, a new one comes.\n\n@aucksy');
  w = await watchOnce(says(false, false), w.state.issues);
  assert.deepEqual(open(w), []);
  assert.deepEqual(w.state.issues[1].comments, ['The urgent line in HQ is gone.']);
  const later = w.state.issues.map((i, n) => ({ ...i, number: n + 1 }));
  w = await watchOnce(says(true, false), later);
  assert.deepEqual(open(w), [LOOK]);
  assert.equal(w.state.issues.length, 3, 'a new issue, so a new email');
});

test('HQ notice: the sign-in page, no connection and an odd answer do nothing; three 503 = urgent', async () => {
  const issues = [{ number: 1, state: 'open', title: LOOK, labels: ['hq-notice'], comments: [] }];
  const cases = [
    () => new Response('<html>Sign in</html>', { status: 200 }),
    () => { throw new TypeError('fetch failed'); },
    () => new Response('{"look":"yes"}', { status: 200 }),
    () => new Response('<html>Service unavailable</html>', { status: 503 }),
    () => new Response('', { status: 404 }),
  ];
  for (const answer of cases) {
    const w = await watchOnce(answer, issues);
    assert.deepEqual(open(w), [LOOK]);
    assert.ok(!w.calls.some((c) => /^(POST|PATCH)/.test(c)));
  }
  const cannot = () => new Response('{"error":true}', { status: 503 });
  assert.deepEqual(open(await watchOnce(cannot)), [URGENT]);
  let n = 0;
  const once = () => (++n < 3 ? cannot() : says(false, false)());
  assert.deepEqual(open(await watchOnce(once)), [], 'the third try worked');
  assert.equal(n, 3);
});

test('HQ notice: an unexpected answer leaves one log line with its status and none of its text', async () => {
  for (const [status, text] of [[200, '<html>Sign in</html>'], [404, 'secret words'], [503, 'Service unavailable']]) {
    const w = world({ hq: { answer: () => new Response(text, { status }) } });
    const lines = [];
    const was = [console.log, console.error];
    console.log = console.error = (...a) => lines.push(a.join(' '));
    try {
      await outageMain({ env, fetchImpl: w.fetchImpl, checkOpts: { ...quiet, tries: 3 } });
    } finally {
      [console.log, console.error] = was;
    }
    assert.deepEqual(lines.filter((l) => /HQ notice/.test(l)), [`[outage] HQ notice: unexpected answer (HTTP ${status}), nothing opened or closed`]);
    assert.ok(!lines.some((l) => l.includes(text)));
  }
});

test('HQ notice: an outage at the same time keeps its own issue and words', async () => {
  const admin = { downUrls: ['https://app.mettleup.fit/'] };
  let w = await watchOnce(says(false, true), [], admin);
  assert.deepEqual(open(w), ['Outage: Admin app not answering', URGENT]);
  assert.match(w.state.issues[0].body, /Members or gyms may not be able to open it now/);
  w = await watchOnce(says(false, true), w.state.issues);
  assert.deepEqual(open(w), [URGENT]);
  assert.match(w.state.issues[0].comments[0], /^Everything answers again/);
  assert.deepEqual(w.state.issues[1].comments, []);
});

test('HQ notice: GitHub refusing the notice never stops the outage alert', async () => {
  const w = world({ hq: { answer: says(true, false) }, downUrls: ['https://app.mettleup.fit/'] });
  const fetchImpl = async (url, init) => (String(url).includes('labels=hq-notice') ? new Response('no', { status: 500 }) : w.fetchImpl(url, init));
  const out = await hush(() => outageMain({ env, fetchImpl, checkOpts: quiet }));
  assert.equal(out.step.kind, 'open');
  assert.deepEqual(open(w), ['Outage: Admin app not answering']);
});

test('HQ notice: a hand-started run can read another address; the schedule reads the real one', async () => {
  const url = 'https://raw.example/look.json';
  const answer = (u) => (u === url ? says(true, false)() : says(false, false)());
  const w = await watchOnce(answer, [], { hq: { url, answer }, env: { ROOM_STATUS_URL: url } });
  assert.deepEqual(open(w), [LOOK]);
  assert.ok(!w.calls.includes(`GET ${HQ_STATUS}`));
  const timed = await watchOnce(answer, [], { hq: { url, answer }, env: { ROOM_STATUS_URL: '' } });
  assert.deepEqual(open(timed), []);
  assert.ok(timed.calls.includes(`GET ${HQ_STATUS}`));
  const yml = readFileSync(new URL('../../.github/workflows/watch.yml', import.meta.url), 'utf8');
  assert.match(yml, /workflow_dispatch:\s+inputs:\s+room_url:/);
  assert.match(yml, /ROOM_STATUS_URL: \$\{\{ inputs\.room_url \}\}/);
});

test('HQ notice: no notice says what the line is about, or uses the words of an outage', () => {
  assert.deepEqual(Object.keys(NOTICES), ['look', 'urgent']);
  for (const n of Object.values(NOTICES)) {
    for (const words of [n.title, n.body, n.closed]) {
      assert.ok(words.length > 10);
      assert.doesNotMatch(words, /not affected|everything answers again|storage|database|space|room|full|\d/i);
    }
  }
});
