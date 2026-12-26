// node --test deploy/panel/phoneInboundTimer.test.mjs. R-1325: the 10-minute timer of the Worker empties the proofs that were
// given more than 2 minutes ago (what the clean-up does with each row: phoneInbound.test.mjs).
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sqliteD1 } from './sqliteD1.mjs';
import worker from './worker.js';

test('R-1325: the 10-minute timer empties a proof given 3 minutes ago and keeps one given now', async () => {
  const WEB = sqliteD1();
  const now = Date.now();
  const add = (id, proofAt) =>
    WEB.sqlite
      .prepare('INSERT INTO phone_inbound (id_key, phone_key, purpose, code_key, created_at, expires_at, state, sender_box, proof_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(id, 'p', 'join', `c-${id}`, now - 200_000, now + 400_000, 'verified', 'box', proofAt);
  add('old', now - 180_000);
  add('new', now);
  const jobs = [];
  await worker.scheduled({ cron: '*/10 * * * *' }, { WEB }, { waitUntil: (p) => jobs.push(p) });
  await Promise.all(jobs);
  const box = (id) => WEB.sqlite.prepare('SELECT sender_box FROM phone_inbound WHERE id_key = ?').get(id).sender_box;
  assert.equal(box('old'), null);
  assert.equal(box('new'), 'box');
});
