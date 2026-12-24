// R-1001 (C-89, 12 Dec 2026): the sign-in code message MettleUp's team sends a new or locked-out gym owner carries the
// admin app's address (alone on the last line, so WhatsApp links it) and the mobile number to type. The family guard:
// every exported HQ message builder whose text carries a sign-in code also carries the address, and the address is
// the admin app's own (apps/dashboard/src/crm/shop/invite.ts INVITE_ORIGIN, read as text).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import * as logic from '../public/logic.js';

const { ADMIN_APP_URL, codeMessage } = logic;

test('the message names the gym, the code, the number, the 30 minutes, and ends with the address alone', () => {
  const m = codeMessage('Iron Gym', '123456', '9876543210');
  assert.equal(
    m,
    'Here is your MettleUp sign-in code for Iron Gym: 123456. Do not share it with anyone.\n' +
      'To open the MettleUp admin app, tap the link below, then tap "Sign in". Type your mobile number 9876543210 and this code. It works once, for 30 minutes. If it stops working, reply to this message and we will send a new one.\n' +
      '\n' +
      'https://app.mettleup.fit',
  );
  const lines = m.split('\n');
  assert.equal(lines[lines.length - 1], ADMIN_APP_URL);
});

test('with no number known it still says what to type, and still carries the address', () => {
  for (const phone of [undefined, '', '12345']) {
    const m = codeMessage('Iron Gym', '123456', phone);
    assert.match(m, /Type your mobile number and this code\./);
    assert.ok(m.endsWith(`\n\n${ADMIN_APP_URL}`));
  }
});

test('the address is the admin app\'s own (no drift from the admin app)', () => {
  const invite = readFileSync(new URL('../../dashboard/src/crm/shop/invite.ts', import.meta.url), 'utf8');
  const m = /export const INVITE_ORIGIN = '([^']+)'/.exec(invite);
  assert.ok(m, 'INVITE_ORIGIN not found in invite.ts');
  assert.equal(ADMIN_APP_URL, m[1]);
});

test('family guard: every exported HQ message with a sign-in code carries the admin app address', () => {
  let checked = 0;
  for (const [name, f] of Object.entries(logic)) {
    if (typeof f !== 'function' || !/Message$/.test(name)) continue;
    let text = '';
    try {
      text = String(f('Iron Gym', '123456', '9876543210'));
    } catch {
      continue;
    }
    if (!/sign-in code/i.test(text)) continue;
    checked += 1;
    assert.ok(text.includes(ADMIN_APP_URL), `${name} sends a sign-in code with no admin app address`);
  }
  assert.ok(checked >= 1, 'no message builder was checked');
});

test('the HQ page passes the owner\'s number in both places that make a code', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /codeCard\(r\.name, r\.code, `Gym made: \$\{r\.name\}, gym code \$\{r\.joinCode\}\.`, cleanMobile\(mobile\.value\)\)/);
  assert.match(app, /codeCard\(g\.name, r\.code, `For \$\{r\.name\}, \$\{r\.phone\}\.`, r\.phone, madeSure,/);
  assert.match(app, /const msg = codeMessage\(gymName, code, phone\);/);
});
