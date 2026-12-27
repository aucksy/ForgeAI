// node --test deploy/panel  (CI). R-1374 (audit D-64, D-30): a gym server or Meta that never answers holds nobody up.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { sendWhatsApp } from './phoneCode.js';
import { replyText } from './phoneInbound.js';
import worker, { RPC_MS } from './worker.js';

const quiet = { log() {}, warn() {}, error() {} };

/** Every time limit fires after 20 ms; the asked limits are kept. Without a limit the guard ends the test. */
async function silent(work) {
  const real = { timeout: AbortSignal.timeout, fetch: globalThis.fetch, error: console.error, warn: console.warn };
  const asked = [];
  AbortSignal.timeout = (ms) => {
    asked.push(ms);
    return real.timeout.call(AbortSignal, 20);
  };
  console.error = console.warn = () => {};
  try {
    const guard = new Promise((_, stop) => setTimeout(() => stop(new Error('no time limit')), 1500));
    return { asked, out: await Promise.race([work((f) => { globalThis.fetch = f; }), guard]) };
  } finally {
    Object.assign(AbortSignal, { timeout: real.timeout });
    Object.assign(globalThis, { fetch: real.fetch });
    Object.assign(console, { error: real.error, warn: real.warn });
  }
}
const never = (_url, init) =>
  new Promise((_, stop) => {
    // keepalive-ok: the guard timer of silent() keeps Node alive.
    init?.signal?.addEventListener('abort', () => stop(init.signal.reason));
  });
/** Says 200 at once; the body never comes. */
const halfWay = (_url, init) => Promise.resolve({ status: 200, ok: true, json: () => never(null, init) });
/** The line breaks after "200": no time limit fires. */
const broken = () => Promise.resolve({ status: 200, ok: true, json: () => Promise.reject(new TypeError('terminated')) });
const page = () => worker.fetch(new Request('https://join.mettleup.fit/example-fitness'), { GYM_PAGES: 'live' }, { waitUntil() {} });

for (const [name, net] of [['no answer', never], ['an answer that stops half-way', halfWay], ['an answer that breaks off', broken]]) {
  test(`the gym server, ${name}: the page says that the problem is ours, not "no such page"`, async () => {
    const { asked, out } = await silent((use) => {
      use(net);
      return page();
    });
    assert.equal(out.status, 503);
    assert.match(await out.text(), /There is a problem on our side/);
    assert.ok(asked.includes(RPC_MS));
  });
}

test('the limit is shorter than the 15 seconds that the pages wait', () => assert.ok(RPC_MS < 15_000 && RPC_MS > 10_000));

test('Meta never answers: the WhatsApp reply gives up, and so does the old code message', async () => {
  const env = { WHATSAPP_TOKEN: 'fake', WHATSAPP_PHONE_NUMBER_ID: '111' };
  const reply = await silent(() => replyText(env, '919000000001', 'Hello', quiet, never));
  assert.deepEqual([reply.out, reply.asked], [false, [8000]]);
  const code = await silent(() => sendWhatsApp(env, '9000000001', '123456', never));
  assert.deepEqual([code.out.ok, code.asked], [false, [8000]]);
});
