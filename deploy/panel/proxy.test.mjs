// node --test deploy/panel  (CI: ci.yml "Panel Worker tests"). The block-proof address, R-55.
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

import { STAMP, SUPABASE, forwardHeaders, handleProxy, isProxyPath, targetUrl } from './proxy.js';

test('only /sb and /sb/... are ours', () => {
  assert.equal(isProxyPath('/sb'), true);
  assert.equal(isProxyPath('/sb/rest/v1/rpc/member_me'), true);
  assert.equal(isProxyPath('/sbx'), false);
  assert.equal(isProxyPath('/home/'), false);
  assert.equal(isProxyPath('/'), false);
});

test('the path after /sb and the query go to Supabase unchanged', () => {
  const u = new URL('https://forgeai.aakashpahuja.in/sb/rest/v1/member_products?select=*&gym=eq.x');
  assert.equal(targetUrl(u), `${SUPABASE}/rest/v1/member_products?select=*&gym=eq.x`);
  assert.equal(targetUrl(new URL('https://forgeai.aakashpahuja.in/sb')), `${SUPABASE}/`);
  assert.equal(
    targetUrl(new URL('https://forgeai.aakashpahuja.in/sb/storage/v1/object/public/gym-logos/ab/logo.png')),
    `${SUPABASE}/storage/v1/object/public/gym-logos/ab/logo.png`,
  );
});

test('apikey and Authorization go on; our cookies and Cloudflare headers do not', () => {
  const h = forwardHeaders(
    new Headers({ apikey: 'k', Authorization: 'Bearer t', Cookie: 'x=1', 'CF-Connecting-IP': '1.2.3.4', Host: 'forgeai.aakashpahuja.in', 'Content-Type': 'application/json' }),
  );
  assert.equal(h.get('apikey'), 'k');
  assert.equal(h.get('authorization'), 'Bearer t');
  assert.equal(h.get('content-type'), 'application/json');
  assert.equal(h.get('cookie'), null);
  assert.equal(h.get('cf-connecting-ip'), null);
  assert.equal(h.get('host'), null);
});

test('a POST is passed on with its body, method and status; the answer comes back as it is', async () => {
  let seen;
  const fake = async (target, init) => {
    seen = { target, method: init.method, body: await new Response(init.body).text(), apikey: init.headers.get('apikey') };
    return new Response('{"ok":1}', { status: 201, headers: { 'Content-Type': 'application/json', 'X-Test': 'y' } });
  };
  const req = new Request('https://forgeai.aakashpahuja.in/sb/rest/v1/rpc/member_check_in', {
    method: 'POST',
    headers: { apikey: 'k', 'Content-Type': 'application/json' },
    body: '{"p_code":"FORGE1"}',
  });
  const res = await handleProxy(req, new URL(req.url), {}, fake);
  assert.deepEqual(seen, { target: `${SUPABASE}/rest/v1/rpc/member_check_in`, method: 'POST', body: '{"p_code":"FORGE1"}', apikey: 'k' });
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('x-test'), 'y');
  assert.equal(res.headers.get(STAMP), '1'); // a real answer from Supabase
  assert.equal(await res.text(), '{"ok":1}');
});

test('Supabase not answering: a plain 502, never a hang or a crash', async () => {
  const req = new Request('https://forgeai.aakashpahuja.in/sb/rest/v1/', { headers: { apikey: 'k' } });
  const res = await handleProxy(req, new URL(req.url), {}, async () => {
    throw new Error('down');
  });
  assert.equal(res.status, 502);
  assert.equal(res.headers.get(STAMP), 'unreachable');
  assert.match(await res.text(), /could not be reached/);
});

// ---------------------------------------------------------------- F550: the caller's true address, signed

const SECRET = 'made-up-secret-r1221-0123456789abcdef0123456789';
const RPC = 'https://app.mettleup.fit/sb/rest/v1/rpc/staff_sign_in';

/** Sends one request through the proxy. -> {target, method, headers, body, warned} as the gym server gets it. */
async function through(address, init, env) {
  const seen = { warned: [] };
  const fake = async (target, sent) => {
    // The WebSocket branch hands over one Request; every other call an address and its parts.
    const r = target instanceof Request ? target : new Request(target, { ...sent, ...(sent.body ? { duplex: 'half' } : {}) });
    Object.assign(seen, { target: r.url, method: r.method, headers: r.headers, body: await r.text() });
    return new Response('{}', { status: 200 });
  };
  const req = new Request(address, init);
  const warn = console.warn;
  console.warn = (...a) => seen.warned.push(a.join(' '));
  try {
    seen.res = await handleProxy(req, new URL(req.url), env, fake);
  } finally {
    console.warn = warn;
  }
  return seen;
}

const post = (headers = {}) => ({
  method: 'POST',
  headers: { apikey: 'k', Authorization: 'Bearer t', 'Content-Type': 'application/json', ...headers },
  body: '{"p_phone":"9000100001"}',
});

test('F550: a call to the gym server carries the caller\'s address, signed with the shared secret', async () => {
  const from = Math.floor(Date.now() / 1000);
  const seen = await through(RPC, post({ 'CF-Connecting-IP': '203.0.113.5' }), { PHONE_CODE_SECRET: SECRET });
  const parts = String(seen.headers.get('x-mu-caller')).split('|');
  assert.equal(parts.length, 4, `x-mu-caller was ${seen.headers.get('x-mu-caller')}`);
  const [v, ip, at, sig] = parts;
  assert.equal(v, 'v1');
  assert.equal(ip, '203.0.113.5');
  assert.match(at, /^[0-9]{10}$/);
  assert.ok(Number(at) >= from && Number(at) <= from + 5);
  // The gym server computes the same (0178 _caller_ip -> 0061 _phone_sig_ok).
  assert.equal(sig, createHmac('sha256', SECRET).update(`caller|203.0.113.5|${at}`).digest('hex'));
  assert.deepEqual(seen.warned, []);
});

test('F550: two callers are two addresses; an IPv6 address goes on as it is', async () => {
  const env = { PHONE_CODE_SECRET: SECRET };
  const ipOf = async (ip) => String((await through(RPC, post({ 'CF-Connecting-IP': ip }), env)).headers.get('x-mu-caller')).split('|')[1];
  assert.equal(await ipOf('203.0.113.5'), '203.0.113.5');
  assert.equal(await ipOf('198.51.100.9'), '198.51.100.9');
  assert.equal(await ipOf('2001:db8:1:2:3:4:5:6'), '2001:db8:1:2:3:4:5:6');
});

test('F550: an x-mu-caller that a caller types in is replaced, and dropped when we cannot sign', async () => {
  const typed = { 'x-mu-caller': 'v1|192.0.2.66|1766500000|' + 'a'.repeat(64), 'CF-Connecting-IP': '203.0.113.5' };
  const signed = await through(RPC, post(typed), { PHONE_CODE_SECRET: SECRET });
  assert.equal(String(signed.headers.get('x-mu-caller')).split('|')[1], '203.0.113.5');
  assert.equal((await through(RPC, post(typed), {})).headers.get('x-mu-caller'), null);
  const files = await through('https://app.mettleup.fit/sb/storage/v1/object/public/gym-logos/a.png', { headers: typed }, { PHONE_CODE_SECRET: SECRET });
  assert.equal(files.headers.get('x-mu-caller'), null);
  assert.equal(files.headers.get('cf-connecting-ip'), null);
});

test('F550: no secret, no address or a signing fault: the call goes on without the header, one quiet warning', async () => {
  const cases = [
    ['no secret', {}, { 'CF-Connecting-IP': '203.0.113.5' }],
    ['no env', undefined, { 'CF-Connecting-IP': '203.0.113.5' }],
    ['no address', { PHONE_CODE_SECRET: SECRET }, {}],
    // A secret that cannot be read throws inside the signing.
    ['signing fault', { get PHONE_CODE_SECRET() { throw new Error('broken for 203.0.113.5'); } }, { 'CF-Connecting-IP': '203.0.113.5' }],
  ];
  for (const [label, env, headers] of cases) {
    const seen = await through(RPC, post(headers), env);
    assert.equal(seen.res.status, 200, label);
    assert.equal(seen.body, '{"p_phone":"9000100001"}', label);
    assert.equal(seen.headers.get('x-mu-caller'), null, label);
    assert.equal(seen.warned.length, 1, label);
    assert.doesNotMatch(seen.warned[0], /203\.0\.113\.5/, label);
  }
});

test('F550: method, path, query, body and the other headers arrive as sent; only /sb/rest/ is signed', async () => {
  const env = { PHONE_CODE_SECRET: SECRET };
  const seen = await through(`${RPC}?a=1&b=x%20y`, post({ 'CF-Connecting-IP': '203.0.113.5', Prefer: 'return=minimal' }), env);
  assert.equal(seen.target, `${SUPABASE}/rest/v1/rpc/staff_sign_in?a=1&b=x%20y`);
  assert.equal(seen.method, 'POST');
  assert.equal(seen.body, '{"p_phone":"9000100001"}');
  assert.equal(seen.headers.get('apikey'), 'k');
  assert.equal(seen.headers.get('authorization'), 'Bearer t');
  assert.equal(seen.headers.get('prefer'), 'return=minimal');
  assert.equal(seen.headers.get('cf-connecting-ip'), null);
  for (const path of ['/sb', '/sb/auth/v1/token', '/sb/storage/v1/object/x', '/sb/restore']) {
    const other = await through(`https://app.mettleup.fit${path}`, { headers: { 'CF-Connecting-IP': '203.0.113.5' } }, env);
    assert.equal(other.headers.get('x-mu-caller'), null, path);
    assert.deepEqual(other.warned, [], path);
  }
});

test('F550: a WebSocket goes on without our cookies, Cloudflare headers or a typed-in address', async () => {
  const seen = await through('https://app.mettleup.fit/sb/realtime/v1/websocket?vsn=1.0.0', {
    headers: { Upgrade: 'websocket', apikey: 'k', Cookie: 'x=1', 'CF-Connecting-IP': '203.0.113.5', 'x-mu-caller': 'v1|192.0.2.66|1|a' },
  }, { PHONE_CODE_SECRET: SECRET });
  assert.equal(seen.target, `${SUPABASE}/realtime/v1/websocket?vsn=1.0.0`);
  assert.equal(seen.method, 'GET');
  assert.equal(seen.headers.get('upgrade'), 'websocket');
  assert.equal(seen.headers.get('apikey'), 'k');
  for (const k of ['cookie', 'cf-connecting-ip', 'x-mu-caller']) assert.equal(seen.headers.get(k), null, k);
});

// The Worker must hand over its env: without it no call is ever signed, and nothing else would show it.
test('F550: worker.js gives handleProxy its env', async () => {
  const { readFile } = await import('node:fs/promises');
  const source = await readFile(new URL('./worker.js', import.meta.url), 'utf8');
  assert.ok(source.includes('handleProxy(request, url, env)'), 'worker.js does not hand over env');
});

// R-153 step 2: a message sent or an offer started tells HQ to send the phone pop-ups now.
test('pushAfter tells HQ only after a successful send or offer, and never changes the answer', async () => {
  const { pushAfter, wantsPush } = await import('./proxy.js');
  const at = (path, method = 'POST') => [new Request(`https://app.mettleup.fit${path}`, { method, body: method === 'POST' ? '{}' : undefined }), new URL(`https://app.mettleup.fit${path}`)];
  assert.equal(wantsPush(...at('/sb/rest/v1/rpc/owner_send_message'), 200), true);
  assert.equal(wantsPush(...at('/sb/rest/v1/rpc/owner_save_offer'), 200), true);
  assert.equal(wantsPush(...at('/sb/rest/v1/rpc/owner_answer_question'), 200), true); // R-533: a reply goes at once
  assert.equal(wantsPush(...at('/sb/rest/v1/rpc/owner_answer_question'), 400), false);
  assert.equal(wantsPush(...at('/sb/rest/v1/rpc/owner_confirm_challenge_reward'), 200), true); // R-1251: a prize goes at once
  assert.equal(wantsPush(...at('/sb/rest/v1/rpc/owner_confirm_challenge_reward'), 400), false);
  assert.equal(wantsPush(...at('/sb/rest/v1/rpc/owner_send_message'), 400), false);
  // F402: the other answers of the desk too; never when the server refused, and never for a read.
  for (const call of ['owner_decide_plan_request', 'owner_request_report', 'owner_set_order_status', 'owner_talk_reply', 'owner_save_diet_plan', 'owner_save_measurement']) {
    assert.equal(wantsPush(...at(`/sb/rest/v1/rpc/${call}`), 200), true, call);
    assert.equal(wantsPush(...at(`/sb/rest/v1/rpc/${call}`), 400), false, call);
    assert.equal(wantsPush(...at(`/sb/rest/v1/rpc/${call}`, 'GET'), 200), false, call);
  }
  assert.equal(wantsPush(...at('/sb/rest/v1/rpc/member_messages'), 200), false);
  assert.equal(wantsPush(...at('/sb/rest/v1/rpc/owner_send_message', 'GET'), 200), false);

  const kicks = [];
  const waits = [];
  const env = { HQ_PUSH: { fetch: async (u, init) => { kicks.push([u, init.method]); return new Response(null, { status: 202 }); } } };
  const ctx = { waitUntil: (p) => waits.push(p) };
  const answer = new Response('{"id":"x"}', { status: 200 });
  assert.equal(pushAfter(...at('/sb/rest/v1/rpc/owner_send_message'), env, ctx, answer), answer);
  pushAfter(...at('/sb/rest/v1/rpc/member_me'), env, ctx, new Response('{}', { status: 200 }));
  // No binding (an older deploy): nothing happens, the answer is the same.
  assert.equal(pushAfter(...at('/sb/rest/v1/rpc/owner_send_message'), {}, ctx, answer), answer);
  // HQ unreachable: quiet.
  const broken = { HQ_PUSH: { fetch: async () => { throw new Error('down'); } } };
  const warn = console.warn;
  console.warn = () => undefined;
  try {
    pushAfter(...at('/sb/rest/v1/rpc/owner_save_offer'), broken, ctx, answer);
    await Promise.all(waits);
  } finally {
    console.warn = warn;
  }
  assert.deepEqual(kicks, [['https://hq.mettleup.fit/push/run', 'POST']]);
});

// F402: the Worker itself uses pushAfter for every call that goes through the block-proof address. A new challenge can write
// 3,000 notes, so it goes with HQ's next minute.
test('the Worker tells HQ at once after an answer of the desk, once; a new challenge waits for the next minute', async () => {
  const { default: worker } = await import('./worker.js');
  const real = globalThis.fetch;
  const kicks = [];
  const waits = [];
  const env = { HQ_PUSH: { fetch: async (u, init) => { kicks.push([u, init.method]); return new Response(null, { status: 202 }); } } };
  const ctx = { waitUntil: (p) => waits.push(p) };
  const call = async (name, status = 200) => {
    globalThis.fetch = async () => new Response('{"ok":true}', { status, headers: { 'Content-Type': 'application/json' } });
    const res = await worker.fetch(new Request(`https://app.mettleup.fit/sb/rest/v1/rpc/${name}`, { method: 'POST', body: '{}' }), env, ctx);
    await Promise.all(waits);
    return [res.status, await res.json()];
  };
  try {
    assert.deepEqual(await call('owner_decide_plan_request'), [200, { ok: true }]);
    assert.deepEqual(kicks, [['https://hq.mettleup.fit/push/run', 'POST']]);
    await call('owner_decide_plan_request', 400);
    await call('owner_save_challenge');
    await call('member_me');
    assert.equal(kicks.length, 1);
    await call('owner_send_message');
    assert.equal(kicks.length, 2);
  } finally {
    globalThis.fetch = real;
  }
});

// F402: the answer to a pause request waited up to a minute because nobody added its call to PUSH_RPCS. So every kind of
// note that the database writes for a member (member_push_notes) stands here with the desk call that sends it at once, or
// with the reason why it may wait for HQ's next minute. A new kind makes this test red until somebody decides.
const MINUTE = 'minute run: ';
const NOTE_KINDS = {
  plan_request: 'owner_decide_plan_request',
  report_request: 'owner_request_report',
  order: 'owner_set_order_status',
  gym_reply: 'owner_talk_reply',
  diet_plan: 'owner_save_diet_plan',
  measurement: 'owner_save_measurement',
  workout_plan: `${MINUTE}written by a save of the gym records (crm_push), which every desk calls all day`,
  joined: `${MINUTE}written by a save of the gym records (crm_push), which every desk calls all day`,
  desk_added: `${MINUTE}written by a save of the gym records (crm_push), which every desk calls all day`,
  desk_ask: `${MINUTE}written by a save of the gym records (crm_push), which every desk calls all day`,
  fee_request: `${MINUTE}HQ writes it in that same run`,
  challenge: `${MINUTE}one save can write 3,000 notes, and nobody waits for it`,
};

test('every note for a member goes at once, or says why not', async () => {
  const { PUSH_RPCS } = await import('./proxy.js');
  const dir = new URL('../../supabase/migrations/', import.meta.url);
  const found = new Map();
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql'))) {
    const sql = readFileSync(new URL(file, dir), 'utf8');
    for (const m of sql.matchAll(/_push_note\(\s*[^,]+,\s*[^,]+,\s*'([a-z_]+)'/g)) found.set(m[1], file);
    for (const m of sql.matchAll(/(perform\s+(?:public\.)?)?_push_note_rosters\(([^;]*);/g)) {
      const kind = /^\s*'([a-z_]+)',/m.exec(m[2]);
      if (kind) found.set(kind[1], file);
      // A call (not the function itself or its rights) whose kind cannot be read must not pass in silence.
      else assert.ok(!m[1], `${file}: a call of _push_note_rosters without a kind on its own line`);
    }
  }
  for (const [kind, file] of found) assert.ok(NOTE_KINDS[kind], `${file} writes the note "${kind}": add its desk call to PUSH_RPCS, or the reason why it may wait`);
  for (const [kind, call] of Object.entries(NOTE_KINDS)) {
    assert.ok(found.has(kind), `no database file writes the note "${kind}" any more`);
    if (!call.startsWith(MINUTE)) assert.ok(PUSH_RPCS.includes(call), `${kind}: ${call} is not in PUSH_RPCS`);
  }
});
