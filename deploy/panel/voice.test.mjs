// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). R-206 spoken feedback, 30 Oct 2026.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { deleteOldCrashes } from './crash.js';
import { sqliteD1 } from './sqliteD1.mjs';
import { takeOne } from './aiMatch.js';
import { ALL_PER_DAY, ALL_WORDS, GROQ_URL, MAX_BYTES, NETWORK_WORDS, PER_ADDRESS_PER_DAY, PER_INSTALL_PER_DAY, cleanText, deleteOldVoiceCounts, handleVoice, indiaDay, takeClip } from './voice.js';

const ENV = (db) => ({ WEB: db, FEEDBACK_SALT: 'salt', GROQ_API_KEY: 'gsk_test' });
const NOW = new Date('2026-10-30T10:00:00Z');

function clip(bytes = 4000, type = 'audio/mp4', sender = 'install-1234') {
  const form = new FormData();
  form.append('audio', new File([new Uint8Array(bytes)], 'feedback.m4a', { type }));
  if (sender) form.append('sender', sender);
  return new Request('https://x/api/feedback/voice', { method: 'POST', body: form, headers: { 'CF-Connecting-IP': '1.2.3.4' } });
}

/** A Groq stand-in that records what it was sent. */
function groq(status = 200, body = { text: 'Rest timer is too loud' }) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  };
  return { calls, fetchImpl };
}

test('a clip comes back as text; the key goes only to Groq, the clip and model with it', async () => {
  const db = sqliteD1();
  const g = groq();
  const res = await handleVoice(clip(), ENV(db), { now: NOW, fetchImpl: g.fetchImpl });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { text: 'Rest timer is too loud' });
  assert.equal(g.calls.length, 1);
  assert.equal(g.calls[0].url, GROQ_URL);
  assert.equal(g.calls[0].init.headers.Authorization, 'Bearer gsk_test');
  const sent = g.calls[0].init.body;
  assert.equal(sent.get('model'), 'whisper-large-v3');
  assert.equal(sent.get('file').size, 4000);
  // Only a count is kept, under the install's id.
  const rows = db.sqlite.prepare("SELECT * FROM ai_usage WHERE kind = 'voice'").all();
  assert.deepEqual(rows.map((r) => [r.day, r.gym_id, r.calls]), [['2026-10-30', 'v:install-1234', 1]]);
  assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM feedback').get().n, 0);
});

test('switched off without the key: a calm answer, Groq never called', async () => {
  const g = groq();
  const res = await handleVoice(clip(), { WEB: sqliteD1(), FEEDBACK_SALT: 's' }, { now: NOW, fetchImpl: g.fetchImpl });
  assert.equal(res.status, 503);
  assert.equal((await res.json()).reason, 'off');
  assert.equal(g.calls.length, 0);
});

test('refuses: not POST, no clip, too big, too small, wrong kind of file', async () => {
  const env = ENV(sqliteD1());
  const g = groq();
  assert.equal((await handleVoice(new Request('https://x/', { method: 'GET' }), env, { fetchImpl: g.fetchImpl })).status, 405);
  const empty = new FormData();
  empty.append('sender', 'install-1234');
  assert.equal((await handleVoice(new Request('https://x/', { method: 'POST', body: empty }), env, { fetchImpl: g.fetchImpl })).status, 400);
  assert.equal((await handleVoice(clip(MAX_BYTES + 1), env, { fetchImpl: g.fetchImpl })).status, 413);
  assert.equal((await handleVoice(clip(100), env, { fetchImpl: g.fetchImpl })).status, 422);
  assert.equal((await handleVoice(clip(4000, 'image/png'), env, { fetchImpl: g.fetchImpl })).status, 400);
  assert.equal(g.calls.length, 0);
});

test('daily limits: per install, then all together', async () => {
  const db = sqliteD1();
  for (let i = 0; i < PER_INSTALL_PER_DAY; i++) assert.equal(await takeClip(db, 'v:a', '2026-10-30'), i + 1);
  assert.equal(await takeClip(db, 'v:a', '2026-10-30'), null);
  assert.equal(await takeClip(db, 'v:a', '2026-10-31'), 1, 'a new India day starts again');
  assert.equal(await takeClip(db, 'v:b', '2026-10-30', 5, PER_INSTALL_PER_DAY + 1), 1);
  assert.equal(await takeClip(db, 'v:c', '2026-10-30', 5, PER_INSTALL_PER_DAY + 1), null, 'all together used up');
  // The import's AI counts ('columns') never use up the voice allowance.
  db.sqlite.prepare("INSERT INTO ai_usage (day, gym_id, kind, calls) VALUES ('2026-10-29', 'g', 'columns', 999)").run();
  assert.equal(await takeClip(db, 'v:d', '2026-10-29', 5, 10), 1);
  assert.ok(ALL_PER_DAY < 2000, 'under Groq free 2,000 a day');

  const g = groq();
  const used = sqliteD1();
  for (let i = 0; i < PER_INSTALL_PER_DAY; i++) await takeClip(used, 'v:install-1234', indiaDay(NOW));
  const res = await handleVoice(clip(), ENV(used), { now: NOW, fetchImpl: g.fetchImpl });
  assert.equal(res.status, 429);
  assert.deepEqual(await res.json(), { reason: 'limit', error: 'You have spoken a lot today. Type your message, or try tomorrow.' });
  assert.equal(g.calls.length, 0);
});

test('a new made-up install id per clip still stops at the address cap', async () => {
  const db = sqliteD1();
  const g = groq();
  const codes = [];
  for (let i = 0; i <= PER_ADDRESS_PER_DAY; i++) {
    const res = await handleVoice(clip(4000, 'audio/mp4', `fake-id-${String(i).padStart(4, '0')}`), ENV(db), { now: NOW, fetchImpl: g.fetchImpl });
    codes.push(res.status);
  }
  assert.equal(codes.filter((c) => c === 200).length, PER_ADDRESS_PER_DAY);
  assert.equal(codes.at(-1), 429);
  assert.equal(g.calls.length, PER_ADDRESS_PER_DAY, 'Groq not called once the address is used up');
  // Address rows never use up the all-together clip count.
  const clips = db.sqlite.prepare("SELECT SUM(calls) AS n FROM ai_usage WHERE kind = 'voice'").get().n;
  assert.equal(clips, PER_ADDRESS_PER_DAY);
});

test('one IPv6 network is one address: a new address of it for each clip stops at the address cap too', async () => {
  const db = sqliteD1();
  const g = groq();
  const from = (i) => {
    const r = clip(4000, 'audio/mp4', `fake-id-${String(i).padStart(4, '0')}`);
    r.headers.set('CF-Connecting-IP', `2001:db8:1:2::${(i + 1).toString(16)}`);
    return handleVoice(r, ENV(db), { now: NOW, fetchImpl: g.fetchImpl });
  };
  for (let i = 0; i < PER_ADDRESS_PER_DAY; i++) assert.equal((await from(i)).status, 200);
  const over = await from(PER_ADDRESS_PER_DAY);
  assert.deepEqual([over.status, await over.json()], [429, { reason: 'limit', error: NETWORK_WORDS }], 'this member spoke for the first time');
  assert.equal(g.calls.length, PER_ADDRESS_PER_DAY);
});

test('spoken clips never use up the AI import allowance of the gyms', async () => {
  const db = sqliteD1();
  db.sqlite.prepare("INSERT INTO ai_usage (day, gym_id, kind, calls) VALUES ('2026-10-30', 'v:x', 'voice', 5000), ('2026-10-30', 'v:ip:y', 'voice-ip', 5000)").run();
  assert.equal(await takeOne(db, 'gym-1', '2026-10-30'), 1);
});

test('no install id: counted under a hash of the address, never the address itself', async () => {
  const db = sqliteD1();
  await handleVoice(clip(4000, 'audio/mp4', ''), ENV(db), { now: NOW, fetchImpl: groq().fetchImpl });
  const who = db.sqlite.prepare("SELECT gym_id FROM ai_usage WHERE kind = 'voice'").get().gym_id;
  assert.match(who, /^v:ip:[0-9a-f]{24}$/);
  assert.ok(!who.includes('1.2.3.4'));
});

test('Groq busy, broken, silent or saying nothing: clear answers for the app', async () => {
  const run = async (g) => {
    const res = await handleVoice(clip(), ENV(sqliteD1()), { now: NOW, fetchImpl: g.fetchImpl });
    return [res.status, (await res.json()).reason];
  };
  assert.deepEqual(await run(groq(429, { error: 'rate' })), [429, 'busy']);
  assert.deepEqual(await run(groq(404, { error: 'model_decommissioned' })), [502, 'failed']);
  assert.deepEqual(await run(groq(200, 'not json')), [422, 'empty']);
  assert.deepEqual(await run(groq(200, { text: ' [Music] ' })), [422, 'empty']);
  assert.deepEqual(await run({ fetchImpl: async () => { throw new Error('timeout'); } }), [502, 'failed']);
});

test('cleanText: drops sound tags and extra spaces, keeps Hindi', () => {
  assert.equal(cleanText('  [Music]  rest   timer (music playing) बहुत तेज़ है '), 'rest timer बहुत तेज़ है');
  assert.equal(cleanText(null), '');
  assert.equal(cleanText('a'.repeat(3000)).length, 2000);
});

test('#72: the daily clean-up deletes crash reports older than 90 days, never feedback', async () => {
  const db = sqliteD1();
  const add = (at, status) =>
    db.sqlite.prepare("INSERT INTO feedback (at, source, text, status) VALUES (?, 'member', 'x', ?)").run(at, status);
  add('2026-07-01T00:00:00.000Z', 'crash'); // 121 days old: goes
  add('2026-08-15T00:00:00.000Z', 'crash'); // 76 days old: stays
  add('2026-01-01T00:00:00.000Z', 'new'); // old feedback: stays (kept 1 year, another rule)
  assert.equal(await deleteOldCrashes(db, NOW), 1);
  assert.deepEqual(db.sqlite.prepare('SELECT at, status FROM feedback ORDER BY at').all().map((r) => r.status), ['new', 'crash']);
});

test('the daily clean-up deletes spoken-feedback counts older than 7 days, and nothing else', async () => {
  const db = sqliteD1();
  const ins = db.sqlite.prepare('INSERT INTO ai_usage (day, gym_id, kind, calls) VALUES (?, ?, ?, 1)');
  ins.run('2026-10-20', 'v:old', 'voice');
  ins.run('2026-10-20', 'v:ip:old', 'voice-ip');
  ins.run('2026-10-20', 'gym-1', 'match');
  ins.run('2026-10-25', 'v:new', 'voice');
  const now = new Date('2026-10-30T06:00:00Z');
  assert.equal(await deleteOldVoiceCounts(db, now), 2);
  const left = db.sqlite.prepare('SELECT gym_id FROM ai_usage ORDER BY gym_id').all().map((r) => r.gym_id);
  assert.deepEqual(left, ['gym-1', 'v:new']);
});

/** R-1418: our small database stops answering for each request whose text has `word`. */
const lost = (db, word) => ({ ...db, sqlite: db.sqlite, prepare: (sql) => { if (sql.includes(word)) throw new Error('D1_ERROR: Network connection lost.'); return db.prepare(sql); } });

test('R-1418: our small database is away for a moment: "try again", never "not switched on yet"', async () => {
  const g = groq();
  const res = await handleVoice(clip(), ENV(lost(sqliteD1(), 'ai_usage')), { now: NOW, fetchImpl: g.fetchImpl });
  assert.equal(res.status, 503);
  assert.deepEqual(await res.json(), { reason: 'busy', error: 'Something went wrong on our side. Try again in a minute, or type your message.' });
  assert.equal(g.calls.length, 0);
});

test('R-1418: the clips of everybody together are used up: the words do not say that this member spoke a lot', async () => {
  const db = sqliteD1();
  const g = groq();
  db.sqlite.prepare("INSERT INTO ai_usage (day, gym_id, kind, calls) VALUES (?, 'v:others', 'voice', ?)").run(indiaDay(NOW), ALL_PER_DAY);
  const res = await handleVoice(clip(), ENV(db), { now: NOW, fetchImpl: g.fetchImpl });
  assert.equal(res.status, 429);
  assert.deepEqual(await res.json(), { reason: 'limit', error: ALL_WORDS });
  assert.equal(g.calls.length, 0);
});
