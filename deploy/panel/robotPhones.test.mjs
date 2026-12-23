// node --test deploy/panel/robotPhones.test.mjs. F551 (R-1223): the made-up numbers of our phone tests carry a mark, so the WhatsApp
// alarm does not count them. The phone tests themselves move to these numbers with the next full phone round (task 1.6b).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ROBOT_PHONES, markRobot } from './robotPhones.mjs';

test('markRobot: a number of the list gets the mark in front of its key, everybody else keeps the plain key', () => {
  assert.equal(ROBOT_PHONES.length, 100);
  assert.equal(markRobot('9876500100', 'abc'), 'robot-abc');
  assert.equal(markRobot('9876500199', 'abc'), 'robot-abc');
  for (const phone of ['9876500200', '9876500099', '9000000001', null]) assert.equal(markRobot(phone, 'abc'), 'abc');
});
