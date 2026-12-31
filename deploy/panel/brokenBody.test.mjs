// node --test deploy/panel  (CI: ci.yml "Worker tests"). R-1230 / D-92: a text that cannot be read never reaches the log.
// JSON.parse quotes the start of the text in its message, so logging that message put about 10 letters of a visitor's
// form (a name, a part of a phone number) into the server log.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

import { handleFriend } from './friend.js';
import { handleLead } from './leads.js';

const BROKEN = 'Asha 9876500001 wants to join';
const post = (path) => new Request(`https://join.mettleup.fit${path}`, { method: 'POST', body: BROKEN });
const noRpc = async () => { throw new Error('the gym server must not be asked'); };
const env = { WEB: {}, FEEDBACK_SALT: 'salt', PHONE_CODE_SECRET: 'secret' };

async function logOf(run) {
  const lines = [];
  const was = [console.warn, console.error, console.log];
  console.warn = console.error = console.log = (...a) => lines.push(a.map(String).join(' '));
  try {
    const res = await run();
    return { status: res.status, answer: await res.text(), log: lines.join('\n') };
  } finally {
    [console.warn, console.error, console.log] = was;
  }
}

const FORMS = {
  lead: () => handleLead(post('/api/lead'), env),
  friend: () => handleFriend(post('/api/friend'), env, noRpc),
  'gym page question': async () => (await import('./gymPageServe.js')).handleAsk(post('/api/page/ask'), env, noRpc),
  'page chat': async () => (await import('./pageChat.js')).handleChat(post('/api/page/chat'), env, { waitUntil() {} }, noRpc),
};
for (const [name, run] of Object.entries(FORMS)) {
  test(`D-92: a broken ${name} form is refused, and the log says why without a letter of it`, async () => {
    const { status, answer, log } = await logOf(run);
    assert.equal(status, 400);
    assert.match(log, /not JSON \(29 characters\)/);
    assert.doesNotMatch(log + answer, /Asha|98765/);
  });
}

test('D-92: the log words of the AI helpers never quote an answer that is not JSON; another error keeps its words', async () => {
  let broken;
  try {
    JSON.parse(BROKEN);
  } catch (e) {
    broken = e;
  }
  assert.match(broken.message, /Asha/, 'the reader quotes the text: that is why');
  const { safeMessage } = await import('./aiMatch.js');
  const { scrub } = await import('./assist.js');
  for (const words of [safeMessage, scrub]) {
    assert.equal(words(broken, {}), 'SyntaxError: the answer was not JSON');
    assert.equal(words(new Error('the AI answered 503'), {}), 'Error: the AI answered 503');
  }
});

test('R-1243 (D-92): the help AI answers with a text that is not JSON: the log says so without a letter of it', async () => {
  const { handleHelp } = await import('./help.js');
  const { sqliteD1 } = await import('./sqliteD1.mjs');
  const e = { WEB: sqliteD1(), FEEDBACK_SALT: 'salt', CLAUDE_HELP_KEY: 'sk-ant-test-key-1234567890' };
  const fetchImpl = async () => new Response(BROKEN, { status: 200, headers: { 'content-type': 'application/json' } });
  const ask = new Request('https://x/api/help', { method: 'POST', body: JSON.stringify({ source: 'member', text: 'hi', sender: 'install-12345678' }), headers: { 'CF-Connecting-IP': '1.2.3.4' } });
  const { status, log } = await logOf(() => handleHelp(ask, e, new Date(), { fetchImpl }));
  assert.equal(status, 201, 'the message is saved, as with every failed answer');
  assert.match(log, /\[help\] Claude call failed SyntaxError: the answer was not JSON/);
  assert.doesNotMatch(log, /Asha|98765/);
});

// R-1249: the log keeps the status and a short code of a refused call.
const CLIP = () => {
  const f = new FormData();
  f.append('audio', new File([new Uint8Array(4000)], 'ask.webm', { type: 'audio/webm' }));
  f.append('seconds', '5');
  return f;
};
const SAID = 'Asha 9876500001';
const REFUSALS = [
  [JSON.stringify({ error: { message: `could not read: ${SAID}`, type: 'invalid_request_error', code: 'model_not_found' } }), 'model_not_found'],
  [JSON.stringify({ error: { message: SAID, code: SAID } }), 'none'],
  [JSON.stringify({ error: { message: SAID, code: 'Asha' } }), 'none'],
  [`<html>${SAID}</html>`, 'none'],
];
for (const status of [429, 500]) {
  test(`R-1249: the voice service answers ${status}: the log keeps the status and a short code`, async () => {
    const { handleVoice } = await import('./voice.js');
    const { handleAssistVoice } = await import('./assist.js');
    const { sqliteD1 } = await import('./sqliteD1.mjs');
    for (const [body, code] of REFUSALS) {
      const fetchImpl = async (url) => {
        const u = String(url);
        if (u.includes('/rpc/staff_me')) return Response.json({ gymId: 'gym-a', person: { role: 'owner' }, hasPeople: true });
        if (u.includes('/rpc/owner_ai_status')) return Response.json({ ok: true, paid: true });
        assert.match(u, /^https:\/\/api\.groq\.com/);
        return new Response(body, { status });
      };
      const e = { WEB: sqliteD1(), FEEDBACK_SALT: 'salt', GROQ_API_KEY: 'gsk-test-key-123456' };
      const member = await logOf(() => handleVoice(new Request('https://x/api/feedback/voice', { method: 'POST', body: CLIP() }), e, { fetchImpl }));
      assert.equal(member.status, status === 429 ? 429 : 502);
      const owner = await logOf(() => handleAssistVoice(new Request('https://x/api/assist/voice', { method: 'POST', body: CLIP(), headers: { 'X-Forge-Key': 'owner-key-1234567890abcd' } }), e, { fetchImpl }));
      assert.equal(owner.status, 502);
      for (const out of [member, owner]) {
        assert.match(out.log, new RegExp(`[Gg]roq.*${status}.*code ${code}`));
        assert.doesNotMatch(out.log + out.answer, /Asha|98765/);
      }
    }
  });
}

test('R-1249: Claude or the gym server refuses a request of the AI Assistant: the log keeps the status and a short code', async () => {
  const { handleAssist, handleAssistPlan, handleAssistRewrite } = await import('./assist.js');
  const { whoIsAsking } = await import('./aiMatch.js');
  const { sqliteD1 } = await import('./sqliteD1.mjs');
  const fetchImpl = async (url) => {
    const u = String(url);
    if (u.includes('/rpc/staff_me')) return Response.json({ gymId: 'gym-a', person: { role: 'owner' }, hasPeople: true });
    if (u.includes('/rpc/owner_ai_status')) return Response.json({ ok: true, paid: true });
    assert.match(u, /^https:\/\/api\.anthropic\.com/);
    return new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: SAID } }), { status: 400, headers: { 'content-type': 'application/json' } });
  };
  const exercises = Array.from({ length: 12 }, (_, i) => ({ key: `ex_${i}`, name: `Exercise ${i}`, kind: 'weight_reps', primary: 'chest' }));
  for (const [run, body] of [
    [handleAssist, { text: 'Who came?' }],
    [handleAssistRewrite, { body_en: 'Hello all', how: 'shorter' }],
    [handleAssistPlan, { goal: 'muscle', level: 'beginner', days_per_week: 3, exercises, lang: 'en' }],
  ]) {
    const e = { WEB: sqliteD1(), CLAUDE_ASSIST_KEY: 'sk-ant-assist-test-key-1234567890' };
    const ask = new Request('https://x/api/assist', { method: 'POST', body: JSON.stringify(body), headers: { 'X-Forge-Key': 'owner-key-1234567890abcd' } });
    const { status, log } = await logOf(() => run(ask, e, { fetchImpl }));
    assert.equal(status, 502, run.name);
    assert.match(log, /call failed .*status 400, code invalid_request_error/, run.name);
    assert.doesNotMatch(log, /Asha|98765/, run.name);
  }
  const { log } = await logOf(async () => Response.json(await whoIsAsking('owner-key-1234567890abcd', async () => new Response(JSON.stringify({ code: '42883', message: SAID }), { status: 404 }))));
  assert.match(log, /refused staff_me: 404, code 42883/);
  assert.doesNotMatch(log, /Asha|98765/);
});

test('still works: R-1249: the gym server answers 502 with a page that is not JSON: HQ gets a code, the log no letter of the page', async () => {
  const { DbError, rpc } = await import('../hq/db.js');
  const fetchImpl = async () => new Response(`<html>${BROKEN}</html>`, { status: 502 });
  let err;
  const { log } = await logOf(async () => {
    err = await rpc({ SUPABASE_URL: 'https://db.example', SUPABASE_HQ_KEY: 'k' }, 'hq_gyms', {}, { fetchImpl }).catch((e) => e);
    return new Response('');
  });
  assert.ok(err instanceof DbError);
  assert.deepEqual([err.code, err.status], ['UNKNOWN', 503]);
  assert.match(log, /hq_gyms answered 502, code none/);
  assert.doesNotMatch(log + err.message, /Asha|98765|html/);
});

test('D-92: no server file logs the reader\'s own message for a text that is not JSON', () => {
  const bad = [];
  for (const dir of ['../panel/', '../hq/']) {
    const at = new URL(dir, import.meta.url);
    for (const f of readdirSync(at).filter((x) => x.endsWith('.js'))) {
      readFileSync(new URL(f, at), 'utf8').split('\n').forEach((line, i) => {
        if (/not JSON/.test(line) && /\.message|safeMessage|String\(e\)|[(,] ?e\)/.test(line)) bad.push(`${dir}${f}:${i + 1}`);
      });
    }
  }
  assert.deepEqual(bad, []);
});

test('R-1249: Google or Claude refuses the import, or Google refuses the English helper of HQ: the log keeps the status and a short code', async () => {
  const { runChain } = await import('./aiMatch.js');
  const { checkTier, rewrite } = await import('../hq/english.js');
  const google = (status, word) => new Response(JSON.stringify({ error: { code: status, message: `Invalid value: ${SAID}`, status: word } }), { status });
  for (const [status, word] of [[400, 'INVALID_ARGUMENT'], [403, 'PERMISSION_DENIED']]) {
    const lines = [];
    const log = (m) => lines.push(m);
    const fetchImpl = async (url) =>
      String(url).includes('googleapis')
        ? google(status, word)
        : new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: SAID } }), { status: 400, headers: { 'content-type': 'application/json' } });
    const columns = [{ header: 'Name', samples: ['Xxxx'] }];
    assert.equal((await runChain({ GEMINI_API_KEY: 'g-key-1234567890', ANTHROPIC_API_KEY: 'c-key-1234567890' }, columns, { fetchImpl, pauseMs: 0, log })).error, 'failed');
    assert.match(lines.join('\n'), new RegExp(`gemini failed.*HTTP ${status}, code ${word}[\\s\\S]*claude failed.*status 400, code invalid_request_error`));
    await checkTier({ HQ_GEMINI_KEY: 'g-key-1234567890' }, { fetchImpl, log });
    const paid = { get: async () => ({ tier: 'paid' }), put: async () => {} };
    await rewrite({ HQ_GEMINI_KEY: 'g-key-1234567890', BACKUP: paid }, { source: 'member', question: 'Q', draft: 'D' }, { fetchImpl, log });
    assert.equal(lines.filter((l) => l.startsWith('[hq-english]') && l.includes(String(status))).length, 2);
    assert.doesNotMatch(lines.join('\n'), /Asha|98765/);
  }
});

test('R-1249: the chat on a gym page and every other caller of Claude: a refused call is logged by its status and a short code', async () => {
  const { default: Anthropic } = await import('@anthropic-ai/sdk');
  const { scrub } = await import('./assist.js');
  const { safeMessage } = await import('./aiMatch.js');
  const refused = Anthropic.APIError.generate(400, { type: 'error', error: { type: 'invalid_request_error', message: SAID } }, undefined, new Headers());
  assert.match(refused.message, /Asha/, 'the message of the package holds the answer');
  for (const words of [scrub, safeMessage]) assert.match(words(refused, {}), /^\w+, status 400, code invalid_request_error$/);
  // Each file that makes a client writes its fault with one of these three.
  for (const f of readdirSync(new URL('./', import.meta.url)).filter((n) => /\.js$/.test(n))) {
    const src = readFileSync(new URL(f, import.meta.url), 'utf8');
    if (/new Anthropic\(/.test(src)) assert.match(src, /aiFault\(e\)|failed\(scrub\(e, env\)\)|safeMessage\(e, env\)/, f);
  }
});
