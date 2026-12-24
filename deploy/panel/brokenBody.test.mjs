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
  assert.equal(status, 201, 'the message is saved, and the person still gets the help pages');
  assert.match(log, /\[help\] Claude call failed SyntaxError: the answer was not JSON/);
  assert.doesNotMatch(log, /Asha|98765/);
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
