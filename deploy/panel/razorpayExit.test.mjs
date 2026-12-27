// node --test deploy/panel. R-1249: the cloud step that asks Razorpay tries again only when the check ends with 75. A call
// that threw in the middle ended it with 1, also when the cause was Razorpay's limit (429; run 51568336017). The real script
// runs here with a pretend Razorpay: no key, no network.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./razorpayTestMode.check.mjs', import.meta.url));

/** Razorpay takes the keys and makes the link; the first read says "created"; every read after it answers `status`. */
const pretend = (status) => `
  let reads = 0;
  const say = (s, b) => new Response(JSON.stringify(b), { status: s });
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    if (!u.startsWith('https://api.razorpay.com/v1/payment_links')) throw new Error('no other address');
    if (init.method === 'POST') return say(200, { id: 'plink_Test1', short_url: 'https://rzp.io/x' });
    if (u.includes('?')) return say(200, {});
    reads += 1;
    return reads === 1 ? say(200, { status: 'created', amount_paid: 0, payments: [] }) : say(${status}, { error: { description: 'refused' } });
  };`;

function run(status) {
  const r = spawnSync(process.execPath, ['--import', `data:text/javascript,${encodeURIComponent(pretend(status))}`, SCRIPT], {
    encoding: 'utf8',
    timeout: 60_000,
    env: { ...process.env, NODE_TEST_CONTEXT: '', RAZORPAY_TEST_KEY_ID: 'rzp_test_pretend1234', RAZORPAY_TEST_KEY_SECRET: 'pretendSecret000' },
  });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
}

test('a call throws in the middle after a 429: the check ends with 75, so the cloud step tries again', () => {
  const { code, out } = run(429);
  assert.match(out, /STATUS_REFUSED/, 'it stopped where run 51568336017 stopped');
  assert.equal(code, 75, out);
});

test('still works: a call throws in the middle with no 429: the check ends with 1, a real fault', () => {
  const { code, out } = run(400);
  assert.match(out, /STATUS_REFUSED/);
  assert.equal(code, 1, out);
});
