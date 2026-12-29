// node --test deploy/panel/usageHiccup.test.mjs  (CI). R-1418 (audit D-30): a short fault of our small database never says "not
// switched on yet" (the panel hides the whole assistant on that word); it says "try again in a minute".
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { TRY_AGAIN, TRY_OR_TYPE, hiccup } from './usageHiccup.js';

test('only a table that was never made is "not switched on yet"; every other fault passes by itself', () => {
  for (const e of [new Error('D1_ERROR: no such table: ai_usage: SQLITE_ERROR'), 'no such table: assist_usage'])
    assert.deepEqual(hiccup(e, 'Not on.'), { reason: 'off', error: 'Not on.' });
  for (const e of [new Error('D1_ERROR: Network connection lost.'), new Error('D1_ERROR: database is locked'), new Error(''), undefined, null, 'no such column: calls'])
    assert.deepEqual(hiccup(e, 'Not on.'), { reason: 'busy', error: TRY_AGAIN });
  assert.equal(hiccup(new Error('x'), 'Not on.', TRY_OR_TYPE).error, TRY_OR_TYPE);
});
