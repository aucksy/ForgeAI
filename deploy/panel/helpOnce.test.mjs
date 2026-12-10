// R-946: a help question sent again with the same once-only id (the answer to the first was lost, or the phone tried
// the backup box) is saved ONCE and asked of the AI once; the retry gets the first answer. node --test, one file.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { handleFeedback } from './feedback.js';
import { handleHelp, HELP_STILL_SAVING } from './help.js';
import { sqliteD1 } from './sqliteD1.mjs';

const SENDER = 'install-12345678';
const ONCE = 'Ab3dEf6hIj9kLm2n-0a1b2c3d';
const NOW = new Date('2026-12-09T10:00:00Z');

const post = (path, body) =>
  new Request(`https://x${path}`, { method: 'POST', body: JSON.stringify(body), headers: { 'CF-Connecting-IP': '1.2.3.4' } });

function fakeClaude(answer) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push(JSON.parse(init.body));
    return new Response(
      JSON.stringify({ id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [{ type: 'text', text: JSON.stringify({ answer, covered: true }) }], stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 5 } }),
      { status: 200, headers: { 'content-type': 'application/json' } },
    );
  };
  return { calls, fetchImpl };
}

const env = () => ({ WEB: sqliteD1(), FEEDBACK_SALT: 'salt', CLAUDE_HELP_KEY: 'sk-ant-test-key-1234567890' });
const rows = (e) => e.WEB.sqlite.prepare('SELECT COUNT(*) AS n FROM feedback').get().n;
const ask = (e, ai, body) => handleHelp(post('/api/help', { source: 'member', text: 'How do I start?', sender: SENDER, ...body }), e, NOW, { fetchImpl: ai.fetchImpl });

test('the same once id twice: one saved question, one AI call, the retry gets the first answer', async () => {
  const e = env();
  const ai = fakeClaude('Tap Workout, then Start.');
  const one = await (await ask(e, ai, { once: ONCE })).json();
  const res = await ask(e, ai, { once: ONCE });
  assert.equal(res.status, 201);
  const two = await res.json();
  assert.equal(rows(e), 1);
  assert.equal(ai.calls.length, 1);
  assert.deepEqual([two.ok, two.id, two.answer, two.ai, two.again], [true, one.id, 'Tap Workout, then Start.', true, true]);
  // The store keeps ids and flags only, never the question or the answer.
  const kept = e.WEB.sqlite.prepare("SELECT answer FROM once_keys WHERE scope = 'help'").get().answer;
  assert.ok(!kept.includes('Workout') && !kept.includes('start'));
});

test('a new id, another phone, or no id at all: each is a new question', async () => {
  const e = env();
  const ai = fakeClaude('Answer.');
  await ask(e, ai, { once: ONCE });
  await ask(e, ai, { once: 'Zz3dEf6hIj9kLm2n-0a1b2c3d' });
  await ask(e, ai, { once: ONCE, sender: 'install-other-1' });
  await ask(e, ai, {});
  await ask(e, ai, {});
  assert.equal(rows(e), 5);
});

test('the backup box with the same id after the help box saved: nothing new, the first question answered', async () => {
  const e = env();
  const ai = fakeClaude('Answer.');
  const one = await (await ask(e, ai, { once: ONCE })).json();
  const res = await handleFeedback(post('/api/feedback', { source: 'member', text: 'How do I start?', sender: SENDER, once: ONCE }), e, NOW);
  assert.equal(res.status, 201);
  const j = await res.json();
  assert.deepEqual([j.ok, j.id, j.again], [true, one.id, true]);
  assert.equal(rows(e), 1);
});

test('the backup box saved first: the help box retry with that id saves nothing and asks no AI', async () => {
  const e = env();
  const ai = fakeClaude('Answer.');
  await handleFeedback(post('/api/feedback', { source: 'member', text: 'How do I start?', sender: SENDER, once: ONCE }), e, NOW);
  const res = await ask(e, ai, { once: ONCE });
  assert.equal(res.status, 201);
  assert.equal(rows(e), 1);
  assert.equal(ai.calls.length, 0);
});

test('a refusal is not kept: the same id sent right after goes through', async () => {
  const e = env();
  const ai = fakeClaude('Answer.');
  const bad = await ask(e, ai, { once: ONCE, text: '' });
  assert.equal(bad.status, 400);
  const ok = await ask(e, ai, { once: ONCE });
  assert.equal(ok.status, 201);
  assert.equal(rows(e), 1);
});

test('the first try still running: "Still saving", nothing saved twice', async () => {
  const e = env();
  const ai = fakeClaude('Answer.');
  e.WEB.sqlite
    .prepare("INSERT INTO once_keys (scope, gym_id, actor, key, state, at) VALUES ('help', '', ?, ?, 'running', ?)")
    .run(SENDER, ONCE, new Date().toISOString());
  const res = await ask(e, ai, { once: ONCE });
  assert.equal(res.status, 409);
  assert.deepEqual(await res.json(), { error: HELP_STILL_SAVING });
  assert.equal(HELP_STILL_SAVING, 'Still saving. Wait a moment, then check before sending again.');
  assert.equal(rows(e), 0);
});

// G5 code review A1 (10 Dec 2026): a try cut off during the paid AI wait (the phone's line dropped, the Worker was
// stopped) had saved the question but left its once row 'running' with no answer; a retry after 60 s took it over and
// saved and paid a second time. Now the question id is noted before the AI wait, and the take-over answers from it.
test('a try cut off while the AI answers: a retry after 60 s saves nothing new and asks no AI', async () => {
  const e = env();
  let release;
  const calls = [];
  const hanging = {
    fetchImpl: (url, init) => {
      calls.push(init);
      return new Promise((r) => (release = r));
    },
  };
  const first = ask(e, hanging, { once: ONCE });
  for (let i = 0; i < 50 && calls.length === 0; i++) await new Promise((r) => setTimeout(r, 10));
  assert.equal(calls.length, 1, 'the first try reached the AI');
  const row = e.WEB.sqlite.prepare("SELECT state, answer FROM once_keys WHERE scope = 'help'").get();
  assert.equal(row.state, 'running');
  assert.match(row.answer, /"id":\d+/, 'the saved question id is noted before the AI wait');
  // The first try never finishes (cut off): 61 s later the phone sends again with the same id.
  e.WEB.sqlite.prepare("UPDATE once_keys SET at = ? WHERE scope = 'help'").run(new Date(Date.now() - 61_000).toISOString());
  const ai = fakeClaude('Answer.');
  const res = await ask(e, ai, { once: ONCE });
  assert.equal(res.status, 201);
  const j = await res.json();
  assert.equal(j.again, true);
  assert.equal(rows(e), 1, 'one saved question');
  assert.equal(ai.calls.length, 0, 'no second paid AI call');
  release(new Response('{}', { status: 500 }));
  await first.catch(() => {});
});
