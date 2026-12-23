// node --test deploy/hq/alarmMail.test.mjs. F551 (R-1223): the alarm email. Cloudflare's sender is a stand-in.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { ALARM_TO, sendAlarmMail } from './alarmMail.js';

async function logged(fn) {
  const keep = [console.log, console.warn, console.error];
  const lines = [];
  console.log = console.warn = console.error = (...a) => lines.push(a.join(' '));
  try {
    return { out: await fn(), lines };
  } finally {
    [console.log, console.warn, console.error] = keep;
  }
}

test('one email from alarm@mettleup.fit to the owner only, whatever the caller asks', async () => {
  const sent = [];
  const env = { ALARM_MAIL: { send: async (m) => sent.push(m) } };
  const { out } = await logged(() => sendAlarmMail(env, { to: 'member@example.com', subject: 'S', text: 'T' }));
  assert.equal(out, true);
  assert.deepEqual(sent, [{ from: { email: 'alarm@mettleup.fit', name: 'MettleUp alarm' }, to: ALARM_TO, subject: 'S', text: 'T' }]);
});

test('no binding, or a refused send: false and one log line with the code, never a throw', async () => {
  const none = await logged(() => sendAlarmMail({}, { subject: 'S', text: 'T' }));
  assert.equal(none.out, false);
  assert.equal(none.lines.length, 1);
  const refuse = { ALARM_MAIL: { send: async () => { throw Object.assign(new Error('no'), { code: 'E_SENDER_NOT_VERIFIED' }); } } };
  const bad = await logged(() => sendAlarmMail(refuse, { subject: 'S', text: 'T' }));
  assert.equal(bad.out, false);
  assert.equal(bad.lines.length, 1);
  assert.match(bad.lines[0], /E_SENDER_NOT_VERIFIED/);
});

test('wrangler.jsonc: the binding may send to that one address only', () => {
  const conf = readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8');
  assert.ok(conf.includes(`"send_email": [{ "name": "ALARM_MAIL", "destination_address": "${ALARM_TO}" }]`));
});
