// R-1264 (D4): files that come without a run of this Worker do not use the 100,000 free requests of the day. Pages and calls do
// need the Worker (host rules, the LANDING switch, /sb), so this list is held word for word.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { test } from 'node:test';

const raw = readFileSync(new URL('./wrangler.jsonc', import.meta.url), 'utf8');
const list = JSON.parse(/"run_worker_first": (\[[^\]]*\])/.exec(raw)[1]);
const free = list.filter((p) => p.startsWith('!')).map((p) => p.slice(1));
const isFree = (path) => free.some((p) => (p.endsWith('/*') ? path.startsWith(p.slice(0, -1)) : path === p));

test('the list is the one of the plan', () => {
  assert.deepEqual(list, ['/*', '!/assets/*', '!/sw.js', '!/manifest.webmanifest', '!/favicon.ico', '!/favicon.svg', '!/icons/*', '!/brand/*', '!/vendor/*', '!/move.js']);
});

test('pages and calls still start the Worker', () => {
  for (const p of ['/', '/index.html', '/start', '/sb/rest/v1/rpc/crm_pull', '/api/switches', '/j/ABC123', '/c/ABC123', '/m/ABC123', '/f/ABC123', '/r', '/help', '/home/', '/member-site/', '/gym-page/', '/privacy.html', '/privacy', '/join.html', '/robots.txt', '/.well-known/assetlinks.json']) {
    assert.equal(isFree(p), false, p);
  }
});

test('each free path is a file or a folder that we ship', () => {
  for (const p of free.filter((x) => x !== '/assets/*')) {
    const at = new URL(`../../apps/dashboard/public${p.replace(/\/\*$/, '')}`, import.meta.url);
    assert.ok(existsSync(at), p);
    assert.equal(statSync(at).isDirectory(), p.endsWith('/*'), p);
  }
});

test('the Worker writes no free file itself, so nothing is lost when it does not run', () => {
  // A path that worker.js or hosts.js answers with its own words would change when the Worker is not asked.
  const code = ['worker.js', 'hosts.js'].map((f) => readFileSync(new URL(`./${f}`, import.meta.url), 'utf8')).join('\n');
  assert.doesNotMatch(code, /pathname === '\/(?:sw\.js|manifest\.webmanifest|favicon\.(?:ico|svg)|move\.js)'/);
});
