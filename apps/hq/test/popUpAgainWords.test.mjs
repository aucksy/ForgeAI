// node --test apps/hq/test  (CI: ci.yml "HQ Worker and page tests"). R-1249 (C-93): the Log says when only the pop-up of a
// reply was tried again. deploy/hq/api.js picks the name with a condition, so "every action the server logs has words"
// (logic.test.mjs) does not see it: here both names are read from that line, and their words are read in full.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { actionWords } from '../public/logic.js';

test('R-1249: the Log line of a reply that is sent again has its words, for a new pop-up and for no pop-up', () => {
  const api = readFileSync(new URL('../../../deploy/hq/api.js', import.meta.url), 'utf8');
  const names = [...api.matchAll(/secondLine\(\w+ \? '([a-z_]+)' : '([a-z_]+)'/g)].flatMap((m) => [m[1], m[2]]);
  assert.deepEqual(names, ['help_pop_up_again', 'help_same_reply']);
  assert.deepEqual(names.map(actionWords), ['Only the pop-up was tried again', 'The same reply was already saved, nothing was sent']);
});
