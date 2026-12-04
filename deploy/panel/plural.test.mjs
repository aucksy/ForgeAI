// R-894: the panel Worker's count words say "1 day", never "1 days".
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { joinCharge } from './joinPay.js';
import { countOf } from './plural.js';

test('countOf: one in the singular, none and many in the plural, text counts too', () => {
  assert.equal(countOf(1, 'day'), '1 day');
  assert.equal(countOf('1', 'day'), '1 day');
  assert.equal(countOf(0, 'day'), '0 days');
  assert.equal(countOf(7, 'exercise'), '7 exercises');
  assert.equal(countOf(2, 'person', 'people'), '2 people');
});

test('a one-day trial fee is labelled "Trial, 1 day" on the pay page', () => {
  assert.equal(joinCharge({ totalP: 100_000, planName: 'Monthly' }, { feeP: 10_000, days: 1 }).label, 'Trial, 1 day');
  assert.equal(joinCharge({ totalP: 100_000, planName: 'Monthly' }, { feeP: 10_000, days: 3 }).label, 'Trial, 3 days');
});
