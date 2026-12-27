// node --test deploy/panel/aiService.test.mjs. R-1263: how each real question to the AI ended (aiService.js).
// Claude and the gym server are stand-ins; the database is a real SQLite made from our migrations.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mock, test } from 'node:test';

import { handleAssist, handleAssistPlan, handleAssistRewrite } from './assist.js';
import { handleHelp } from './help.js';
import { noteService } from './aiService.js';
import { TOOLS } from './assistCatalogue.js';
import { sqliteD1 } from './sqliteD1.mjs';

const T0 = Date.UTC(2026, 11, 25, 5, 24);
mock.timers.enable({ apis: ['Date'], now: T0 }); // the code under test sees the same day as the tests (TF-097)
const MIN = 60_000;
const WORDS = 'My name is Ravi, 9876543210';
const refused = (status, type, message = 'x', details) => () => new Response(JSON.stringify({ type: 'error', error: { type, message, ...(details ? { details } : {}) } }), { status, headers: { 'content-type': 'application/json' } });
const says = (text, stop_reason = 'end_turn') => () => new Response(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', content: [{ type: 'text', text }], stop_reason, usage: { input_tokens: 5, output_tokens: 5 } }), { status: 200, headers: { 'content-type': 'application/json' } });
const GOOD = says('{"answer":"Tap Start.","covered":true}');
const DOWN = refused(500, 'api_error');

const quietly = async (fn) => {
  const keep = [console.log, console.warn, console.error];
  const lines = [];
  console.log = console.warn = console.error = (...a) => lines.push(a.map(String).join(' '));
  try {
    return { result: await fn(), lines: lines.join('\n') };
  } finally {
    [console.log, console.warn, console.error] = keep;
  }
};

const rows = (db) => Object.fromEntries(db.sqlite.prepare("SELECT * FROM assist_usage WHERE month LIKE 'service:%'").all().map((r) => [r.month.slice(8), r.failed]));
const newEnv = () => ({ WEB: sqliteD1(), FEEDBACK_SALT: 'salt', CLAUDE_HELP_KEY: 'sk-ant-help-test-0987654321' });
let n = 0;

/** One question in the Help chat, each from another phone. */
async function askHelp(env, claude, { now = T0, later } = {}) {
  n += 1;
  const jobs = [];
  const request = new Request('https://app.mettleup.fit/api/help', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': `10.0.0.${n}` },
    body: JSON.stringify({ source: 'member', text: WORDS, sender: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}` }),
  });
  const out = await quietly(async () => {
    const res = await handleHelp(request, env, new Date(now), { fetchImpl: async () => claude(), later: later ?? ((job) => jobs.push(job)) });
    await Promise.all(jobs);
    return res;
  });
  return { ...out, jobs };
}

/** One request to the owner's AI Assistant. */
async function askAssistant(env, claude, { handler = handleAssist, body = { text: WORDS, ctx: { gym: 'QA' } } } = {}) {
  const jobs = [];
  const fetchImpl = async (url) => {
    const u = String(url);
    if (u.includes('api.anthropic.com')) return claude();
    if (u.includes('staff_me')) return new Response(JSON.stringify({ gymId: '11111111-1111-4111-8111-111111111111', role: 'owner', gym: { id: '11111111-1111-4111-8111-111111111111' }, staff: { role: 'owner' } }), { status: 200 });
    return new Response(JSON.stringify({ code: 'PGRST202' }), { status: 404 });
  };
  const request = new Request('https://app.mettleup.fit/api/assist', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forge-Key': 'owner-key-1234567890abcd' }, body: JSON.stringify(body) });
  const out = await quietly(async () => {
    const res = await handler(request, env, { now: new Date(T0), fetchImpl, later: (job) => jobs.push(job) });
    await Promise.all(jobs);
    return res;
  });
  return { ...out, jobs };
}

test('each failure of the service is counted under its cause', async () => {
  const cases = [
    [refused(401, 'authentication_error'), 'key'],
    [refused(403, 'permission_error'), 'key'],
    [refused(403, 'forbidden'), 'down'],
    [() => new Response('<html>blocked</html>', { status: 403 }), 'down'],
    [refused(402, 'billing_error'), 'credit'],
    [refused(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.'), 'credit'],
    [refused(400, 'invalid_request_error', 'You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.'), 'credit'],
    [refused(400, 'invalid_request_error', 'You have reached your specified workspace API usage limits.'), 'credit'],
    [refused(429, 'rate_limit_error', 'x', { error_code: 'enforced_spend_limit_reached' }), 'credit'],
    [refused(404, 'not_found_error', 'model: claude-haiku-5-5'), 'model'],
    [refused(429, 'rate_limit_error'), 'busy'],
    [refused(529, 'overloaded_error'), 'busy'],
    [refused(500, 'overloaded_error'), 'busy'],
    [DOWN, 'down'],
    [refused(504, 'timeout_error'), 'down'],
    [() => { throw new TypeError('fetch failed'); }, 'down'],
  ];
  for (const [claude, why] of cases) {
    const env = newEnv();
    await askHelp(env, claude);
    assert.deepEqual(rows(env.WEB), why === 'key' ? { 'assist:key': 1, 'help:key': 1 } : { [`help:${why}`]: 1 });
  }
});

test('a time-out is "down"', async () => {
  const env = newEnv();
  const jobs = [];
  const hang = (_url, init) => new Promise((_, no) => {
    const keepAlive = setInterval(() => {}, 1000);
    init.signal.addEventListener('abort', () => { clearInterval(keepAlive); no(new DOMException('aborted', 'AbortError')); });
  });
  const request = new Request('https://app.mettleup.fit/api/help', { method: 'POST', body: JSON.stringify({ source: 'member', text: 'hello', sender: '00000000-0000-4000-8000-999999999999' }) });
  await quietly(() => handleHelp(request, env, new Date(T0), { fetchImpl: hang, timeoutMs: 20, later: (job) => jobs.push(job) }));
  await Promise.all(jobs);
  assert.deepEqual(rows(env.WEB), { 'help:down': 1 });
});

test('not a failure of the service: an answer that we cannot use, a request that it did not accept, a fault of our own', async () => {
  for (const claude of [says('not json'), says('{"answer":"x","covered":true}', 'max_tokens'), refused(400, 'invalid_request_error', 'max_tokens: must be 1 or more'), refused(413, 'request_too_large')]) {
    const env = newEnv();
    await askHelp(env, claude);
    assert.equal(env.WEB.sqlite.prepare('SELECT failed FROM help_usage').get().failed, 1, 'the AI was asked, and it is a failed answer for the month');
    assert.deepEqual(rows(env.WEB), {});
  }
  const env = newEnv();
  await noteService(env, 'help', { error: new TypeError('our own mistake') }, T0);
  assert.deepEqual(rows(env.WEB), {});
});

test('an answer that we cannot use does not end a stop either', async () => {
  const env = newEnv();
  await askHelp(env, DOWN);
  await askHelp(env, says('not json'));
  assert.deepEqual(rows(env.WEB), { 'help:down': 1 });
});

test('no AI call (our own monthly limit is used up): nothing is counted', async () => {
  const env = newEnv();
  env.WEB.sqlite.prepare("INSERT INTO help_usage (month, calls, tokens_in, tokens_out) VALUES ('2026-12', 1, 0, 900000000)").run();
  await askHelp(env, DOWN);
  assert.deepEqual(rows(env.WEB), {});
});

test('Help and the Assistant count apart: a good answer of one does not end a stop of the other; the first and the last time are kept', async () => {
  const env = { ...newEnv(), CLAUDE_ASSIST_KEY: 'sk-ant-assist-test-1234567890' };
  assert.equal((await askAssistant(env, refused(401, 'authentication_error'))).result.status, 502);
  await askHelp(env, DOWN);
  await askHelp(env, DOWN, { now: T0 + MIN });
  assert.deepEqual(rows(env.WEB), { 'assist:key': 1, 'help:down': 2 });
  const down = env.WEB.sqlite.prepare("SELECT * FROM assist_usage WHERE month = 'service:help:down'").get();
  assert.deepEqual([down.tokens_in, down.tokens_out], [T0, T0 + MIN]);
  await askHelp(env, GOOD);
  assert.deepEqual(rows(env.WEB), { 'assist:key': 1, 'help:down': 0 });
  await askHelp(env, DOWN, { now: T0 + 9 * MIN });
  assert.equal(env.WEB.sqlite.prepare("SELECT tokens_in FROM assist_usage WHERE month = 'service:help:down'").get().tokens_in, T0 + 9 * MIN, 'a new stop has a new first time');
});

test('one key for both: a refused key is a stop of both, a good answer of either ends it for both; other causes stay apart', async () => {
  for (const same of [{}, { CLAUDE_ASSIST_KEY: 'sk-ant-help-test-0987654321' }]) {
    const env = { ...newEnv(), ...same };
    await askAssistant(env, refused(401, 'authentication_error'));
    await askAssistant(env, DOWN);
    assert.deepEqual(rows(env.WEB), { 'assist:key': 1, 'help:key': 1, 'assist:down': 1 });
    await askHelp(env, GOOD);
    assert.deepEqual(rows(env.WEB), { 'assist:key': 0, 'help:key': 0, 'assist:down': 1 });
  }
});

test('one key for both: a good answer of either also proves the credit and the model, for both; "busy" and "down" stay', async () => {
  const fill = (env) => { for (const p of ['assist', 'help']) for (const c of ['key', 'credit', 'model', 'busy', 'down']) env.WEB.sqlite.prepare('INSERT INTO assist_usage (month, calls, failed) VALUES (?, 1, 1)').run(`service:${p}:${c}`); };
  const left = (env) => Object.entries(rows(env.WEB)).filter(([, n]) => n > 0).map(([k]) => k).sort();
  const same = newEnv();
  fill(same);
  await askHelp(same, GOOD);
  assert.deepEqual(left(same), ['assist:busy', 'assist:down']);
  const own = { ...newEnv(), CLAUDE_ASSIST_KEY: 'sk-ant-assist-test-1234567890' };
  fill(own);
  await askHelp(own, GOOD);
  assert.deepEqual(left(own), ['assist:busy', 'assist:credit', 'assist:down', 'assist:key', 'assist:model']);
});

/** Claude calls a tool. */
const calls = (name, input) => () => new Response(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', content: [{ type: 'tool_use', id: 't', name, input }], stop_reason: 'tool_use', usage: { input_tokens: 5, output_tokens: 5 } }), { status: 200, headers: { 'content-type': 'application/json' } });
const KEYS = ['leg_press', 'leg_curl', 'lat_pulldown', 'plank', 'dumbbell_curl', 'seated_cable_row', 'machine_chest_press', 'incline_dumbbell_press'];
const planOf = (keys) => ({ note: '', days: ['A', 'B'].map((label) => ({ label, day_type: 'full', exercises: keys.map((key) => ({ key, sets: 3, rep_min: 8, rep_max: 12, rest_sec: 60, note: '' })) })) });
const PLAN = { handler: handleAssistPlan, body: { goal: 'general', level: 'beginner', days_per_week: 2, exercises: KEYS.map((key) => ({ key, name: key.replaceAll('_', ' ') })), lang: 'en' } };
const REWRITE = { handler: handleAssistRewrite, body: { body_en: 'We are closed on Sunday.', how: 'more polite' } };

test('each of the three addresses of the Assistant (ask, rewrite, plan) counts a failed and a good answer', async () => {
  for (const [name, how, good] of [
    ['ask', {}, calls(TOOLS[0].name, {})],
    ['rewrite', REWRITE, says('{"title_en":"Closed","body_en":"We are closed on Sunday. Thank you.","title_hi":"","body_hi":""}')],
    ['plan', PLAN, calls('write_plan', planOf(KEYS.slice(0, 4)))],
  ]) {
    const env = newEnv();
    assert.equal((await askAssistant(env, DOWN, how)).result.status, 502, name);
    assert.deepEqual(rows(env.WEB), { 'assist:down': 1 }, name);
    assert.equal((await askAssistant(env, good, how)).result.status, 200, name);
    assert.deepEqual(rows(env.WEB), { 'assist:down': 0 }, name);
  }
});

test('a plan with too few exercises is neither a failure of the service nor a good answer', async () => {
  const env = newEnv();
  const thin = calls('write_plan', planOf(['not_in_the_list']));
  const { result } = await askAssistant(env, thin, PLAN);
  assert.deepEqual([result.status, (await result.json()).reason], [502, 'too_few']);
  assert.deepEqual(rows(env.WEB), {});
  await askAssistant(env, DOWN, PLAN);
  await askAssistant(env, thin, PLAN);
  assert.deepEqual(rows(env.WEB), { 'assist:down': 1 });
});

test('no key at all (switched off on purpose): nothing is counted', async () => {
  const env = { ...newEnv(), CLAUDE_HELP_KEY: '' };
  await askHelp(env, DOWN);
  await askAssistant(env, DOWN);
  assert.deepEqual(rows(env.WEB), {});
});

test('a normal day changes no row; the month rows stay as they were', async () => {
  const env = newEnv();
  await askHelp(env, GOOD);
  assert.equal(env.WEB.sqlite.prepare('SELECT COUNT(*) AS n FROM assist_usage').get().n, 0);
  env.WEB.sqlite.prepare("INSERT INTO assist_usage (month, calls, failed) VALUES ('service:help:down', 3, 0)").run();
  const changes = [];
  const { prepare } = env.WEB;
  env.WEB.prepare = (sql) => {
    const st = prepare(sql);
    return sql.includes('SET failed = 0') ? { bind: (...a) => ({ run: async () => { const r = await st.bind(...a).run(); changes.push(r.meta.changes); return r; } }) } : st;
  };
  await askHelp(env, GOOD);
  env.WEB.prepare = prepare;
  assert.deepEqual(changes, [0]);
  await askAssistant(env, DOWN);
  const month = env.WEB.sqlite.prepare("SELECT calls, failed, tokens_in FROM assist_usage WHERE month = '2026-12'").get();
  assert.deepEqual({ ...month }, { calls: 1, failed: 1, tokens_in: 0 });
});

test('the question never waits for the count, and a count that fails changes nothing for the person', async () => {
  const env = newEnv();
  const real = env.WEB.prepare;
  let asked = 0;
  env.WEB.prepare = (sql) => {
    if (!sql.includes('SET failed = 0') && !sql.includes('tokens_in = CASE')) return real(sql);
    asked += 1;
    const never = { bind: () => never, run: () => new Promise(() => {}) };
    return never;
  };
  const held = await askHelp(env, GOOD, { later: () => {} });
  assert.equal((await held.result.json()).ai, true);
  assert.equal(asked, 1);
  env.WEB.prepare = (sql) => {
    if (sql.includes('SET failed = 0') || sql.includes('tokens_in = CASE')) throw new Error(`D1_ERROR ${WORDS}`);
    return real(sql);
  };
  for (const [claude, ai] of [[GOOD, true], [DOWN, false]]) {
    const { result, lines } = await askHelp(env, claude);
    assert.equal(result.status, 201);
    assert.equal((await result.json()).ai, ai);
    assert.match(lines, /\[ai-service\] not counted Error/);
    assert.ok(!lines.includes('Ravi') && !lines.includes('9876543210'), 'the words of the person in a log line');
  }
});

test('worker.js keeps the count alive after the answer went out, on each of the four addresses', () => {
  const src = readFileSync(new URL('./worker.js', import.meta.url), 'utf8');
  for (const call of ['handleHelp(request, env, undefined, ', 'handleAssist(request, env, ', 'handleAssistRewrite(request, env, ', 'handleAssistPlan(request, env, ']) {
    assert.ok(src.includes(`return ${call}{ later: (job) => ctx?.waitUntil(job) });`), call);
  }
});
