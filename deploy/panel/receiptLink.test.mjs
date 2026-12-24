// node --test deploy/panel. F484 / R-1181: the private receipt link's Worker side (receiptLink.js): the page /r and the
// call /api/receipt. Made-up people, amounts and secrets only (90001 177xx).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inspect } from 'node:util';

import { RECEIPT_CSP, handleReceipt, receiptPage } from './receiptLink.js';
import { sqliteD1 } from './sqliteD1.mjs';

const GOOD = 'a1b2c3d4e5f6'.repeat(4);
const WRONG = '0f'.repeat(24);
const RECEIPT = {
  today: '2026-12-19',
  endsOn: '2027-03-18',
  otherPaidP: 0,
  gym: { name: 'Iron Temple', address: '12 Fake Road', phone: '9000117799', logoUrl: null, bg: null, upiId: 'iron@okhdfc' },
  member: { fullName: 'Sita Devi', phone: '9000117701' },
  payment: { receiptNo: '2026-27-0042', amountP: 100000, method: 'upi', paidOn: '2026-12-19', reference: null, note: null, voided: false, collectedByName: 'Meena Desk' },
  plan: null,
};
const OK = { status: 200, data: { ok: true, receipt: RECEIPT } };
const ENDED = { status: 200, data: { error: 'ENDED' } };
/** What must never be in a log line. */
const PRIVATE = [GOOD, WRONG, GOOD.slice(0, 12), 'Sita', 'Devi', '9000117701', '100000', '1,000', '2026-27-0042', 'iron@okhdfc', 'Iron Temple'];

/** The headers of design D7, on the page and on every answer. */
const HEADERS = {
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
};
const hasHeaders = (res, what) => {
  for (const [k, v] of Object.entries(HEADERS)) assert.equal(res.headers.get(k), v, `${what}: ${k}`);
};

const post = (body, ip = '1.1.1.1') =>
  new Request('https://app.mettleup.fit/api/receipt', {
    method: 'POST',
    body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
  });

/** A fake gym server: records each call; the good link has a receipt, every other one is ENDED (or `reply` for all). */
function fakeRpc(reply) {
  const calls = [];
  const rpc = async (fn, args) => {
    calls.push({ fn, args });
    if (reply instanceof Error) throw reply;
    return reply ?? (args.p_ticket === GOOD ? OK : ENDED);
  };
  return { calls, rpc };
}

/** A fake D1 (the real migrations) that counts every statement asked of it. */
function fakeEnv(assets = {}) {
  const WEB = sqliteD1();
  const asked = { d1: 0, pages: [] };
  const real = WEB.prepare;
  WEB.prepare = (sql) => {
    asked.d1 += 1;
    return real(sql);
  };
  // The static files' own answer: its headers as public/_headers sets them, and "not modified" when it is asked that way.
  const ASSETS = {
    fetch: async (req) => {
      asked.pages.push(req);
      if (req.headers.get('If-None-Match') || req.headers.get('If-Modified-Since')) return new Response(null, { status: 304 });
      return new Response('<!doctype html><title>Your gym receipt</title>', {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Security-Policy': "default-src 'self'; script-src 'self' https://static.cloudflareinsights.com",
          'Cache-Control': 'public, max-age=0, must-revalidate',
          'Referrer-Policy': 'strict-origin-when-cross-origin',
          ETag: '"abc"',
          'Last-Modified': 'Fri, 18 Dec 2026 10:00:00 GMT',
          'Set-Cookie': 'x=1',
          ...assets,
        },
      });
    },
  };
  return { env: { ASSETS, WEB, FEEDBACK_SALT: 'salt', LANDING: 'live' }, asked };
}

/** Every console line written while `fn` runs, as one text (an Error with its message and stack). */
async function logged(fn) {
  const names = ['log', 'info', 'warn', 'error', 'debug'];
  const old = Object.fromEntries(names.map((n) => [n, console[n]]));
  const lines = [];
  for (const n of names) console[n] = (...a) => lines.push(a.map((x) => (typeof x === 'string' ? x : inspect(x, { depth: 9 }))).join(' '));
  try {
    await fn();
  } finally {
    Object.assign(console, old);
  }
  return lines.join('\n');
}

const pageRequest = (path, init = {}) =>
  new Request(`https://app.mettleup.fit${path}`, { ...init, headers: { 'If-None-Match': '"abc"', 'If-Modified-Since': 'Fri, 18 Dec 2026 10:00:00 GMT', ...(init.headers ?? {}) } });

function checkPage(res, what) {
  assert.equal(res.status, 200, `${what}: always 200, never a 304`);
  hasHeaders(res, what);
  assert.equal(res.headers.get('Content-Type'), 'text/html; charset=utf-8', what);
  // Two policies would be read back joined by a comma: exactly one goes out, ours.
  assert.equal(res.headers.get('Content-Security-Policy'), RECEIPT_CSP, `${what}: one security policy`);
  assert.equal(res.headers.get('Strict-Transport-Security'), 'max-age=31536000', `${what}: as public/_headers sets it on every page`);
  assert.deepEqual(
    [...res.headers.keys()].sort(),
    ['cache-control', 'content-security-policy', 'content-type', 'referrer-policy', 'strict-transport-security', 'x-content-type-options', 'x-frame-options', 'x-robots-tag'],
    `${what}: nothing else is copied from the static file`,
  );
}

test('the page: /r, /r/, /receipt and /receipt.html give /receipt with the headers of the plan, never a 304', async () => {
  for (const path of ['/r', '/r/', '/receipt', '/receipt.html', '/r?x=1']) {
    const { env, asked } = fakeEnv();
    const res = await receiptPage(pageRequest(path), env);
    checkPage(res, path);
    assert.match(await res.text(), /Your gym receipt/);
    assert.equal(asked.pages.length, 1);
    assert.equal(asked.pages[0].url, 'https://app.mettleup.fit/receipt', path);
    assert.equal(asked.d1, 0);
  }
});

test('the page has one security policy also when the static file sends none; HEAD has no body; a POST is refused', async () => {
  const { env } = fakeEnv({ 'Content-Security-Policy': '' });
  checkPage(await receiptPage(pageRequest('/r'), env), 'no policy');
  const head = await receiptPage(pageRequest('/r', { method: 'HEAD' }), env);
  checkPage(head, 'HEAD');
  assert.equal(await head.text(), '');
  const refused = await receiptPage(pageRequest('/r', { method: 'POST', body: 'x' }), env);
  assert.equal(refused.status, 405);
  hasHeaders(refused, 'POST /r');
});

test('the policy: our own scripts and calls only, pictures of the gym server, never inside another site', () => {
  assert.equal(
    RECEIPT_CSP,
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' data: https://hdxzqbdiokjklnypfisq.supabase.co; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  );
});

test('a good link: 200 with the receipt, asked once with the secret in the body', async () => {
  const { env, asked } = fakeEnv();
  const { calls, rpc } = fakeRpc();
  const res = await handleReceipt(post({ t: GOOD }), env, rpc);
  assert.equal(res.status, 200);
  hasHeaders(res, '200');
  assert.match(res.headers.get('Content-Type'), /^application\/json/);
  assert.deepEqual(await res.json(), { ok: true, receipt: RECEIPT });
  assert.deepEqual(calls, [{ fn: 'receipt_link_open', args: { p_ticket: GOOD } }]);
  assert.equal(asked.d1, 0);
});

test('an ended link and text that is not a link get the same 404 ENDED; the second kind never reaches the gym server', async () => {
  const { env } = fakeEnv();
  const ended = fakeRpc();
  const first = await handleReceipt(post({ t: WRONG }), env, ended.rpc);
  assert.equal(first.status, 404);
  hasHeaders(first, 'ENDED');
  const words = await first.text();
  assert.equal(words, '{"error":"ENDED"}');
  assert.equal(ended.calls.length, 1);
  const bad = [
    { t: GOOD.slice(1) }, { t: `${GOOD}a` }, { t: GOOD.toUpperCase() }, { t: `${GOOD}\n` }, { t: ` ${GOOD}` }, { t: '' }, { t: null }, { t: 5 }, { t: [GOOD] },
    { t: { $ne: 1 } }, {}, [], null, 5, '', 'not json', '{"t":',
  ];
  for (const b of bad) {
    const { calls, rpc } = fakeRpc(OK);
    const res = await handleReceipt(post(b), env, rpc);
    assert.equal(res.status, 404, JSON.stringify(b));
    assert.equal(await res.text(), words, JSON.stringify(b));
    assert.equal(calls.length, 0, `${JSON.stringify(b)} is not asked`);
  }
});

test('a body over 200 bytes: 413, not asked; any other method: 405', async () => {
  const { env } = fakeEnv();
  const { calls, rpc } = fakeRpc();
  const long = await handleReceipt(post(JSON.stringify({ t: GOOD, x: 'y'.repeat(200) })), env, rpc);
  assert.equal(long.status, 413);
  hasHeaders(long, '413');
  // Bytes, not letters: 70 Hindi letters are 210 bytes.
  assert.equal((await handleReceipt(post('अ'.repeat(70)), env, rpc)).status, 413);
  // Exactly 200 bytes is read.
  const at = JSON.stringify({ t: GOOD, x: '' });
  assert.equal((await handleReceipt(post(JSON.stringify({ t: GOOD, x: 'y'.repeat(200 - at.length) })), env, rpc)).status, 200);
  for (const method of ['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS']) {
    const res = await handleReceipt(new Request('https://app.mettleup.fit/api/receipt', { method }), env, rpc);
    assert.equal(res.status, 405, method);
    hasHeaders(res, method);
  }
  assert.equal(calls.length, 1);
});

test('before migration 0177: 503 NOT_READY; a server fault, no answer, or an answer nobody knows: 503 TRY_AGAIN', async () => {
  const { env } = fakeEnv();
  const cases = [
    [{ status: 404, data: { code: 'PGRST202', message: `Could not find receipt_link_open(${GOOD})` } }, 'NOT_READY'],
    [{ status: 404, data: null }, 'NOT_READY'],
    [{ status: 500, data: { message: 'boom' } }, 'TRY_AGAIN'],
    [{ status: 401, data: { code: '42501' } }, 'TRY_AGAIN'],
    [{ status: 200, data: null }, 'TRY_AGAIN'],
    [{ status: 200, data: { ok: true } }, 'TRY_AGAIN'],
    [{ status: 200, data: { error: 'OTHER' } }, 'TRY_AGAIN'],
    // A fault that carries a receipt is still a fault.
    [{ status: 500, data: { ok: true, receipt: RECEIPT } }, 'TRY_AGAIN'],
    [new Error('fetch failed'), 'TRY_AGAIN'],
  ];
  await logged(async () => {
    for (const [reply, error] of cases) {
      const res = await handleReceipt(post({ t: GOOD }), env, fakeRpc(reply).rpc);
      assert.equal(res.status, 503, error);
      hasHeaders(res, error);
      assert.deepEqual(await res.json(), { error });
    }
  });
});

test('no limit on wrong links: after 1000 of them a good link from the same address still opens; no D1 row is written', async () => {
  const { env, asked } = fakeEnv();
  const { rpc } = fakeRpc();
  await logged(async () => {
    for (let i = 0; i < 1000; i += 1) {
      const res = await handleReceipt(post({ t: i % 2 ? WRONG : 'short' }), env, rpc);
      assert.equal(res.status, 404);
    }
    assert.equal((await handleReceipt(post({ t: GOOD }), env, rpc)).status, 200);
  });
  assert.equal(asked.d1, 0);
});

test('the logs hold result codes only: no secret, name, number, amount or receipt number', async () => {
  const { env } = fakeEnv();
  const leak = `Sita Devi 9000117701 paid 100000 for 2026-27-0042 with ${GOOD}`;
  const text = await logged(async () => {
    for (const reply of [OK, ENDED, new Error(leak), { status: 500, data: { message: leak, details: leak } }, { status: 404, data: { code: 'PGRST202', message: leak } }, { status: 200, data: { error: leak } }, { status: 200, data: { ok: true, receipt: null, hint: leak } }]) {
      await handleReceipt(post({ t: GOOD }), env, fakeRpc(reply).rpc);
    }
    for (const b of [{ t: WRONG }, { t: `${GOOD}a` }, `{"t":"${GOOD}`, JSON.stringify({ t: GOOD, x: 'Sita '.repeat(60) })]) await handleReceipt(post(b), env, fakeRpc().rpc);
    await receiptPage(pageRequest('/r'), env);
  });
  assert.match(text, /\[receipt\] 404 ENDED/);
  assert.match(text, /\[receipt\] 503 TRY_AGAIN/);
  assert.match(text, /\[receipt\] 503 NOT_READY/);
  for (const p of PRIVATE) assert.ok(!text.includes(p), `the log holds "${p}"`);
});

test('the Worker: the page and the call at their addresses on app.mettleup.fit; the neighbours stay as they are', async () => {
  const worker = (await import('./worker.js')).default;
  const { env, asked } = fakeEnv();
  const ctx = { waitUntil() {} };
  for (const path of ['/r', '/r/', '/receipt', '/receipt.html']) checkPage(await worker.fetch(pageRequest(path), env, ctx), `worker ${path}`);
  assert.deepEqual([...new Set(asked.pages.map((p) => new URL(p.url).pathname))], ['/receipt']);
  // The call, with the gym server faked at the network.
  const realFetch = globalThis.fetch;
  const sent = [];
  globalThis.fetch = async (url, init) => {
    sent.push([String(url), init.method, init.body]);
    return new Response(JSON.stringify(OK.data), { status: 200 });
  };
  try {
    const res = await worker.fetch(post({ t: GOOD }), env, ctx);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true, receipt: RECEIPT });
  } finally {
    globalThis.fetch = realFetch;
  }
  // The secret goes in the body, never in an address.
  assert.deepEqual(sent, [['https://hdxzqbdiokjklnypfisq.supabase.co/rest/v1/rpc/receipt_link_open', 'POST', JSON.stringify({ p_ticket: GOOD })]]);
  assert.equal((await worker.fetch(new Request('https://app.mettleup.fit/api/receipt'), env, ctx)).status, 405);
  // Other addresses that only look alike are the panel's own, with the static file's own headers.
  for (const path of ['/receipts', '/r/abc', '/receipt/2026-27-0042', '/renewals']) {
    const res = await worker.fetch(new Request(`https://app.mettleup.fit${path}`), env, ctx);
    assert.notEqual(res.headers.get('Content-Security-Policy'), RECEIPT_CSP, path);
  }
  assert.equal(asked.d1, 0);
});
