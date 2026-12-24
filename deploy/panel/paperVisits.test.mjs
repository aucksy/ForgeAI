// node --test deploy/panel. R-1246 (24 Dec 2026): totals of the visits from the two printed pamphlets.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { countPaperVisit, paperRow } from './paperVisits.js';
import { sqliteD1 } from './sqliteD1.mjs';

const PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36';
const NOW = new Date('2026-12-24T19:00:00Z'); // 25 Dec 00:30 in India
const ask = (query, { method = 'GET', agent = PHONE } = {}) => {
  const u = `https://gyms.mettleup.fit/${query}`;
  return [new Request(u, { method, headers: agent ? { 'User-Agent': agent } : {} }), new URL(u)];
};
const row = (query, o) => paperRow(...ask(query, o), NOW);

test('only the two pamphlet links count, on the India day', () => {
  assert.equal(row('?from=paper-en'), '2026-12-25:paper-en');
  assert.equal(row('?from=paper-hi&x=1'), '2026-12-25:paper-hi');
  for (const other of ['', '?from=member', '?from=paper', '?from=paper-en2', '?from=PAPER-EN', '?x=paper-en']) assert.equal(row(other), null, other);
});

test('a robot, a link picture and a form are no visit', () => {
  for (const agent of ['WhatsApp/2.24', 'facebookexternalhit/1.1', 'Googlebot/2.1', 'curl/8.4', '']) assert.equal(row('?from=paper-en', { agent }), null, agent);
  assert.equal(row('?from=paper-en', { method: 'HEAD' }), null);
  assert.equal(row('?from=paper-en', { method: 'POST' }), null);
});

test('the totals add up, hold nothing about a person, and leave the help money row alone', async () => {
  const WEB = sqliteD1();
  await WEB.prepare("INSERT INTO help_usage (month, calls, tokens_in) VALUES ('2026-12', 7, 900)").run();
  const env = { WEB };
  for (const q of ['?from=paper-en', '?from=paper-en', '?from=paper-hi', '?from=member']) {
    const [request, url] = ask(q);
    await countPaperVisit(request, env, url, NOW);
  }
  const rows = (await WEB.prepare('SELECT * FROM help_usage ORDER BY month').all()).results.map((r) => ({ ...r }));
  const none = { failed: 0, tokens_in: 0, tokens_out: 0 };
  assert.deepEqual(rows, [
    { month: '2026-12', calls: 7, failed: 0, tokens_in: 900, tokens_out: 0 },
    { month: '2026-12-25:paper-en', calls: 2, ...none },
    { month: '2026-12-25:paper-hi', calls: 1, ...none },
  ]);
});

test('a database fault never reaches the page', async () => {
  const [request, url] = ask('?from=paper-en');
  assert.equal(await countPaperVisit(request, { WEB: { prepare() { throw new Error('down'); } } }, url, NOW), false);
  assert.equal(await countPaperVisit(request, {}, url, NOW), false);
});

test('the Worker counts beside the page, for both websites, and never waits for it', () => {
  const worker = readFileSync(new URL('./worker.js', import.meta.url), 'utf8');
  const at = worker.indexOf("where.kind === 'landing' || where.kind === 'members'");
  const part = worker.slice(at, worker.indexOf('env.ASSETS.fetch', at));
  assert.match(part, /ctx\.waitUntil\(countPaperVisit\(request, env, url\)\)/);
});
