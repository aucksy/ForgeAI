// node --test deploy/panel/robotPhones.test.mjs. F551 (R-1223): the iPhone and Android tests that start a real "Verify
// with WhatsApp" take their number from the reserved list, else the WhatsApp alarm counts them as people who got no answer.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { ROBOT_PHONES, ROBOT_PREFIX, markRobot } from './robotPhones.mjs';

const ios = readFileSync(new URL('../../.github/workflows/ios.yml', import.meta.url), 'utf8');
const android = readFileSync(new URL('../../apps/mobile/qa/run-device-qa.sh', import.meta.url), 'utf8');

test('the Android test that starts a real try (part u1023, flow uat1a) uses the reserved list', () => {
  const made = android.split(/\r?\n/).filter((l) => /p1a=\$\(/.test(l));
  assert.ok(made.length >= 2);
  assert.ok(made[0].includes(`p1a=$(printf '${ROBOT_PREFIX}%02d' $(( $(date +%s) % 100 )))`), made[0].trim());
  assert.deepEqual([...new Set([...android.matchAll(/-e P1A="?([^"\s]+)/g)].map((m) => m[1]))], ['$p1a']);
  // Each place there that makes a phone number from the clock takes it from the list (uat1a, the two of part u1131, and part u580).
  const places = [...android.matchAll(/printf '([6-9]\d{2,})(%0\dd)'/g)].map((m) => m[1] + m[2]);
  assert.ok(places.length >= 4);
  assert.deepEqual([...new Set(places)], [`${ROBOT_PREFIX}%02d`]);
});

// TF-306: the two phone settings run at the same time; the live server takes one ask a minute for a number.
test('the two numbers of part u1131 never meet: not each other, and not those of the other phone setting', () => {
  const part = android.slice(android.indexOf('part_u1131() {'), android.indexOf('uat_flow uatr1131p'));
  assert.ok(part.includes('local own=0; [ "$QA_PROFILE" = owner ] && own=25'));
  const add = (name) => {
    const m = part.match(new RegExp(`${name}=\\$\\(printf '98765001%02d' \\$\\(\\( \\$\\(date \\+%s\\) % 25 \\+ own( \\+ 50)? \\)\\)\\)`));
    assert.ok(m, name);
    return m[1] ? 50 : 0;
  };
  const starts = [0, 25].flatMap((own) => [own + add('ps'), own + add('pk')]);
  assert.deepEqual([...starts].sort((x, y) => x - y), [0, 25, 50, 75]);
});

test('markRobot: a number of the list gets the mark in front of its key, everybody else keeps the plain key', () => {
  assert.equal(markRobot('9876500100', 'abc'), 'robot-abc');
  assert.equal(markRobot('9876500199', 'abc'), 'robot-abc');
  for (const phone of ['9876500200', '9876500099', '9000000001', null]) assert.equal(markRobot(phone, 'abc'), 'abc');
});

test('the iPhone tests that start a real try (ios-r917, ios-f580, ios-r866) use the reserved list', () => {
  const made = ios.split(/\r?\n/).filter((l) => /^\s*num=\$\(/.test(l));
  assert.equal(made.length, 3, 'a new place that makes a number: use the reserved list there too');
  for (const line of made) assert.ok(line.includes(`print('${ROBOT_PREFIX}'+`) && line.includes('%100).zfill(2)'), line.trim());
});

test('each NUM that a phone test gets is one of those numbers', () => {
  const given = [...ios.matchAll(/-e NUM="?([^"\s]+)/g)].map((m) => m[1]);
  assert.ok(given.length >= 3);
  assert.deepEqual([...new Set(given)], ['$num']);
});

test('the formula stays in the list, and the parts of one run get different numbers', () => {
  const crc = (text) => {
    let c = ~0;
    for (const b of Buffer.from(text)) {
      c ^= b;
      for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
    return (~c) >>> 0;
  };
  const numberFor = (run, tag) => `${ROBOT_PREFIX}${String((run * 7 + crc(tag)) % 100).padStart(2, '0')}`;
  for (const run of [47649913666, 47122703945, 1]) {
    const numbers = ['big', 'small', 'r866', 'f580'].map((tag) => numberFor(run, tag));
    assert.equal(new Set(numbers).size, 4);
    for (const n of numbers) assert.ok(ROBOT_PHONES.includes(n));
  }
});
