/**
 * R-870 (openspec/changes/plus-buying-safe, design D2, D3, D4, D6, D7): the REAL server function plus-check
 * (supabase/functions/plus-check/index.ts) in a made-up world (test/helpers/plusCheckWorld.ts). No network, no database.
 * What the database itself decides (whose purchase it is) is proven in supabase/tests/0229_plus_buyers.sql.
 */
import { createHash, createSign, generateKeyPairSync } from 'node:crypto';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { openPlusCheck, post, type World } from '../helpers/plusCheckWorld';

// Not a static import: the function is Deno code, and the app's type check must not read it.
const INDEX_TS = '../../../../supabase/functions/plus-check/index';

// Apple's real root signs nothing here: in this world a transaction is good when it has three parts (r899-server.test.ts
// proves the real check of the signature).
vi.mock('../../../../supabase/functions/plus-check/apple', async () => {
  const real = await vi.importActual<Record<string, unknown>>('../../../../supabase/functions/plus-check/apple');
  return {
    ...real,
    verifyAppleJws: async (jws: string) => ({ ok: true, payload: JSON.parse(Buffer.from(jws.split('.')[1], 'base64url').toString('utf8')) as unknown }),
  };
});

const ANN = 'aaaaaaaa-0000-4000-8000-000000000001';
const BEN = 'bbbbbbbb-0000-4000-8000-000000000002';
const TAG = '3f0c1b52-8a4e-4a53-9d1f-2b7c6a5e4d10';
const OLD_TAG = '77777777-8a4e-4a53-9d1f-2b7c6a5e4d10';
const TOK = 'tok-1';
const hash = (s: string): string => createHash('sha256').update(s).digest('hex');
const b64 = (x: unknown): string => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');

const pair = generateKeyPairSync('rsa', { modulusLength: 2048 });
const SA = JSON.stringify({ client_email: 'made-up@example.test', private_key: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const AUD = 'https://example.test/plus-check?google=1';
const MAIL = 'notices@example.test';
const ENV = { GOOGLE_PLAY_SA: SA, SUPABASE_URL: 'https://example.test', SUPABASE_SERVICE_ROLE_KEY: 'made-up', RTDN_AUDIENCE: AUD, RTDN_PUSH_EMAIL: MAIL };
const JWK = { ...pair.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' };

const inDays = (n: number): string => new Date(Date.now() + n * 86_400_000).toISOString();
const month = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
  acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
  lineItems: [{ productId: 'mettleup_plus', expiryTime: inDays(20), offerDetails: { basePlanId: 'monthly' } }],
  externalAccountIdentifiers: { obfuscatedExternalAccountId: TAG },
  ...over,
});
const sub = (token = TOK) => ({ kind: 'subscription', product: 'mettleup_plus', token, state: 'purchased' });
const appleRow = (over: Record<string, unknown> = {}) => ({
  store: 'apple',
  jws: `${b64({ alg: 'ES256' })}.${b64({
    originalTransactionId: '2000000812345678',
    bundleId: 'com.mettleup.app',
    productId: 'mettleup_plus_monthly',
    expiresDate: Date.now() + 20 * 86_400_000,
    signedDate: Date.now() - 1000,
    environment: 'Production',
    appAccountToken: TAG.toUpperCase(),
    ...over,
  })}.c2ln`,
});

let w: World & { close: () => void };
const quiet = { log: console.log, error: console.error };
async function open(over: Partial<World> = {}): Promise<void> {
  w = await openPlusCheck(
    {
      env: { ...ENV },
      users: { ann: ANN, ben: BEN },
      play: () => ({ status: 200, body: month() }),
      keys: () => [JWK],
      ...over,
      rpc: {
        plus_check_start: () => ({ data: { allowed: true, tag: TAG } }),
        plus_purchase_save: (a) => ({ data: { user_id: a.p_user, state: a.p_state } }),
        plus_account_best: () => ({ data: [] }),
        plus_account_waits: () => ({ data: false }),
        ...over.rpc,
      },
    },
    () => import(/* @vite-ignore */ INDEX_TS),
  );
}
beforeEach(() => {
  vi.resetModules(); // the function keeps Google's keys in memory: each test starts with none
  console.log = () => undefined; // what the function logs is not of interest here
  console.error = () => undefined;
});
afterEach(() => {
  w.close();
  Object.assign(console, quiet);
});
const saves = () => w.args.plus_purchase_save ?? [];

describe('R-870: a purchase is kept first, then Google is told', () => {
  it('the order is save, acknowledge, save again; the codes of the buyer go along', async () => {
    await open({
      play: () => ({
        status: 200,
        body: month({
          acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
          externalAccountIdentifiers: undefined,
          outOfAppPurchaseContext: { expiredExternalAccountIdentifiers: { obfuscatedExternalAccountId: OLD_TAG }, expiredPurchaseToken: 'tok-0' },
        }),
      }),
    });
    const r = await post(w, '', { tokens: [sub()] }, 'ann');
    expect(r).toMatchObject({ status: 200, body: { ok: true, owned: 'monthly', known: true, store: 'google', tag: TAG } });
    expect(w.log).toEqual(['plus_check_start', 'play', 'plus_purchase_save', 'ack', 'plus_purchase_save', 'plus_account_best']);
    expect(saves().map((a) => a.p_acknowledged)).toEqual([false, true]);
    expect(saves()[0]).toMatchObject({ p_token: TOK, p_user: ANN, p_buyer_tag: null, p_old_tag: OLD_TAG, p_replaces: 'tok-0', p_store: 'google', p_store_ref: null, p_signed_at: null });
    expect(Object.keys(saves()[0])).toHaveLength(16);
  });

  it('Apple: the moment a person bought goes along; a renewal and a Google purchase have none', async () => {
    await open();
    const at = Date.now() - 86_400_000;
    const iso = new Date(at).toISOString();
    for (const [transactionReason, purchaseDate, want] of [['PURCHASE', at, iso], [undefined, at, null], ['RENEWAL', at, null], ['PURCHASE', 'x', null], ['PURCHASE', 1e300, null]] as const) {
      await post(w, '', { tokens: [appleRow({ transactionReason, purchaseDate })] }, 'ann');
      expect(saves().at(-1)).toMatchObject({ p_store: 'apple', p_bought_at: want });
    }
    await post(w, '', { tokens: [sub()] }, 'ann');
    expect(saves().at(-1)).toMatchObject({ p_store: 'google', p_bought_at: null });
  });

  it("Apple's extra days, with no key of Apple: the kept row counts, not the older copy of the phone, now and a day later", async () => {
    const row = { token: String(appleRow().jws), kind: 'subscription', product: 'mettleup_plus_monthly', base_plan: 'monthly', state: 'active', expires_at: inDays(9), last_checked: new Date().toISOString(), test: false, store: 'apple', store_ref: '2000000812345678' };
    await open({ rpc: { plus_purchase_save: () => ({ data: { user_id: ANN, state: 'active', newer: true, runs: Date.parse(row.expires_at) > Date.now() } }), plus_account_best: () => ({ data: [row] }) } });
    const over = appleRow({ expiresDate: Date.now() - 86_400_000 });
    expect((await post(w, '', { tokens: [over] }, 'ann')).body).toMatchObject({ ok: true, owned: 'monthly', store: 'apple' });
    row.last_checked = inDays(-3);
    row.token = String(over.jws);
    expect((await post(w, '', { tokens: [over] }, 'ann')).body).toMatchObject({ ok: true, owned: 'monthly' });
    expect((await post(w, '', { tokens: [] }, 'ann')).body).toMatchObject({ ok: true, owned: 'monthly' });
    row.expires_at = inDays(-1); // the extra days are over too
    expect((await post(w, '', { tokens: [over] }, 'ann')).body).toMatchObject({ ok: true, owned: null });
  });

  it("the same extra days on another account's row, or on a row of nobody: told, or \"unclear\", never \"owns nothing\"", async () => {
    const over = appleRow({ expiresDate: Date.now() - 86_400_000 });
    let kept: Record<string, unknown> = { user_id: ANN, state: 'active', newer: true, runs: true };
    await open({ rpc: { plus_purchase_save: () => ({ data: kept }) } });
    expect((await post(w, '', { tokens: [over] }, 'ben')).body).toMatchObject({ ok: true, owned: null, other: true });
    kept = { ...kept, user_id: null };
    expect((await post(w, '', { tokens: [over] })).body).toEqual({ error: 'UNCLEAR' });
    kept = { user_id: ANN, state: 'active', newer: true, runs: false }; // the kept row is over too
    expect((await post(w, '', { tokens: [over] }, 'ben')).body.other).toBeUndefined();
  });

  it('one purchase is good and another one is not kept: Plus is open, and the phone is told to confirm nothing new', async () => {
    await open({ rpc: { plus_purchase_save: (a) => (a.p_token === 'tok-2' ? { error: { code: '57014' } } : { data: { user_id: a.p_user, state: a.p_state } }) } });
    expect((await post(w, '', { tokens: [sub(), sub('tok-2')] }, 'ann')).body).toMatchObject({ ok: true, owned: 'monthly', trouble: true });
    expect((await post(w, '', { tokens: [sub()] }, 'ann')).body.trouble).toBeUndefined();
  });

  it('a purchase with the code of its buyer', async () => {
    await open();
    await post(w, '', { tokens: [sub()] }, 'ann');
    expect(saves()).toHaveLength(1);
    expect(saves()[0]).toMatchObject({ p_buyer_tag: TAG, p_old_tag: null, p_replaces: null, p_acknowledged: true });
  });

  it('NEGATIVE: the save fails: no acknowledge, and the answer is "unclear", never "owned"', async () => {
    await open({
      play: () => ({ status: 200, body: month({ acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING' }) }),
      rpc: { plus_purchase_save: () => ({ error: { code: '57014' } }) },
    });
    expect((await post(w, '', { tokens: [sub()] }, 'ann')).body).toEqual({ error: 'UNCLEAR' });
    expect(w.log).not.toContain('ack');
  });

  it('Google refuses the acknowledge: Plus is open, the kept row still says "not acknowledged"', async () => {
    await open({ ack: () => 500, play: () => ({ status: 200, body: month({ acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING' }) }) });
    expect((await post(w, '', { tokens: [sub()] }, 'ann')).body).toMatchObject({ owned: 'monthly' });
    expect(saves().map((a) => a.p_acknowledged)).toEqual([false]);
  });

  it('Apple: kept with the code of its buyer; a failed save or a missing number is "unclear"', async () => {
    await open();
    expect((await post(w, '', { tokens: [appleRow()] }, 'ann')).body).toMatchObject({ ok: true, owned: 'monthly', store: 'apple' });
    expect(saves()[0]).toMatchObject({ p_store: 'apple', p_store_ref: '2000000812345678', p_buyer_tag: TAG, p_old_tag: null, p_bought_at: null });
    expect((await post(w, '', { tokens: [appleRow({ originalTransactionId: undefined })] }, 'ann')).body).toEqual({ error: 'UNCLEAR' });
    w.rpc.plus_purchase_save = () => ({ error: { code: '57014' } });
    expect((await post(w, '', { tokens: [appleRow()] }, 'ann')).body).toEqual({ error: 'UNCLEAR' });
  });
});

describe('R-870: whose purchase it is', () => {
  it('another account owns it: said, with the help code; its own purchase counts more', async () => {
    await open({ rpc: { plus_purchase_save: () => ({ data: { user_id: ANN, state: 'active' } }) } });
    const r = (await post(w, '', { tokens: [sub()] }, 'ben')).body;
    expect(r).toMatchObject({ ok: true, owned: null, other: true, help: `${TAG.slice(0, 8)}-${hash(TOK).slice(0, 8)}` });
    expect(JSON.stringify(r)).not.toContain(ANN);
    w.rpc.plus_account_best = () => ({
      data: [{ token: 'tok-2', kind: 'subscription', product: 'mettleup_plus', base_plan: 'yearly', state: 'active', expires_at: inDays(200), last_checked: new Date().toISOString(), test: false, store: 'google' }],
    });
    const both = (await post(w, '', { tokens: [sub()] }, 'ben')).body;
    expect(both).toMatchObject({ owned: 'yearly', store: 'google' });
    expect(both.other).toBeUndefined();
  });

  it('Apple: the help code is made from the number of the purchase', async () => {
    await open({ rpc: { plus_purchase_save: () => ({ data: { user_id: ANN, state: 'active' } }) } });
    expect((await post(w, '', { tokens: [appleRow()] }, 'ben')).body).toMatchObject({ other: true, help: `${TAG.slice(0, 8)}-${hash('apple:2000000812345678').slice(0, 8)}` });
  });

  it('nobody signed in and the purchase has an account: "unclear", as before', async () => {
    await open({ rpc: { plus_purchase_save: () => ({ data: { user_id: ANN, state: 'active' } }) } });
    expect((await post(w, '', { tokens: [sub()] })).body).toEqual({ error: 'UNCLEAR' });
    expect(w.log).not.toContain('plus_check_start');
  });

  it("another account's purchase that is over is not told", async () => {
    await open({
      play: () => ({ status: 200, body: month({ subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED' }) }),
      rpc: { plus_purchase_save: () => ({ data: { user_id: ANN, state: 'ended' } }) },
    });
    const r = (await post(w, '', { tokens: [sub()] }, 'ben')).body;
    expect(r).toMatchObject({ ok: true, owned: null });
    expect(r.other).toBeUndefined();
  });
});

describe('R-870: a payment that waits, and a list the server cannot read', () => {
  it('a waiting payment of the account is told, only when nothing is owned', async () => {
    await open({ rpc: { plus_account_waits: () => ({ data: true }) } });
    expect((await post(w, '', { tokens: [] }, 'ann')).body).toMatchObject({ ok: true, owned: null, waiting: true });
    w.log.length = 0;
    const owns = (await post(w, '', { tokens: [sub()] }, 'ann')).body;
    expect(owns.waiting).toBeUndefined();
    expect(w.log).not.toContain('plus_account_waits');
  });

  it('a waiting plan is kept as waiting, also when Google gives it no end yet', async () => {
    await open({ play: () => ({ status: 200, body: month({ subscriptionState: 'SUBSCRIPTION_STATE_PENDING', lineItems: [{ productId: 'mettleup_plus', offerDetails: { basePlanId: 'monthly' } }] }) }) });
    expect((await post(w, '', { tokens: [sub()] }, 'ann')).body).toMatchObject({ ok: true, owned: null });
    expect(saves()[0]).toMatchObject({ p_state: 'pending', p_product: 'mettleup_plus', p_base_plan: 'monthly', p_expires_at: null, p_buyer_tag: TAG });
    expect(w.log).not.toContain('ack');
  });

  it('NEGATIVE: the waiting payments cannot be read: "unclear", never "owns nothing"', async () => {
    await open({ rpc: { plus_account_waits: () => ({ error: { code: '57014' } }) } });
    expect((await post(w, '', { tokens: [] }, 'ann')).body).toEqual({ error: 'UNCLEAR' });
  });

  it('NEGATIVE: a row that is left out is "unclear"; the same row two times is fine', async () => {
    await open({ play: () => ({ status: 404 }) });
    expect((await post(w, '', { tokens: [sub('x'.repeat(401))] }, 'ann')).body).toEqual({ error: 'UNCLEAR' });
    expect((await post(w, '', { tokens: [1, 2, 3, 4, 5, 6].map((n) => sub(`t${n}`)) }, 'ann')).body).toEqual({ error: 'UNCLEAR' });
    expect((await post(w, '', { tokens: [{ store: 'apple', jws: 'no' }] }, 'ann')).body).toEqual({ error: 'UNCLEAR' });
    expect((await post(w, '', { tokens: [sub(), sub()] }, 'ann')).body).toMatchObject({ ok: true, owned: null });
  });
});

describe('R-870: how often an account asks', () => {
  it('over the limit: BUSY, and no store is asked', async () => {
    await open({ rpc: { plus_check_start: () => ({ data: { allowed: false, tag: TAG } }) } });
    expect(await post(w, '', { tokens: [sub()] }, 'ann')).toEqual({ status: 200, body: { error: 'BUSY' } });
    expect(w.log).toEqual(['plus_check_start']);
  });

  it('the limit itself fails: the check goes on, only without the code', async () => {
    await open({ rpc: { plus_check_start: () => ({ error: { code: '57014' } }) } });
    const r = (await post(w, '', { tokens: [sub()] }, 'ann')).body;
    expect(r).toMatchObject({ ok: true, owned: 'monthly' });
    expect(r.tag).toBeUndefined();
  });
});

const claims = { iss: 'https://accounts.google.com', aud: AUD, email: MAIL, email_verified: true, iat: Date.now() / 1000 - 10, exp: Date.now() / 1000 + 3600 };
function signed(over: Record<string, unknown> = {}, kid = 'k1'): string {
  const body = `${b64({ alg: 'RS256', kid })}.${b64({ ...claims, ...over })}`;
  return `${body}.${createSign('RSA-SHA256').update(body).sign(pair.privateKey).toString('base64url')}`;
}
const notice = (n: Record<string, unknown>) => ({ message: { data: Buffer.from(JSON.stringify({ packageName: 'com.mettleup.app', ...n })).toString('base64') } });
const bought = notice({ subscriptionNotification: { purchaseToken: TOK, notificationType: 4 } });
const send = async (body: unknown = bought, bearer: string | undefined = signed()) => (await post(w, '?google=1', body, bearer)).status;

describe('R-870: only Google can send a notice, and none is lost', () => {
  it('a good notice: Google is asked again and the purchase is kept with nobody asking', async () => {
    await open();
    expect(await send()).toBe(200);
    expect(saves()[0]).toMatchObject({ p_user: null, p_buyer_tag: TAG, p_state: 'active' });
    expect(w.log).not.toContain('plus_check_start');
  });

  it('a refund of the plan for life: the product comes from the kept row', async () => {
    const paths: string[] = [];
    await open({ tables: { plus_purchases: { product: 'mettleup_plus_lifetime' } }, play: (p) => { paths.push(p); return { status: 200, body: { purchaseState: 1, obfuscatedExternalAccountId: TAG } }; } });
    expect(await send(notice({ voidedPurchaseNotification: { purchaseToken: TOK, productType: 2 } }))).toBe(200);
    expect(paths).toEqual([`purchases/products/mettleup_plus_lifetime/tokens/${TOK}`]);
    expect(saves()[0]).toMatchObject({ p_kind: 'lifetime', p_state: 'refunded', p_buyer_tag: TAG });
  });

  it('NEGATIVE: one of the two settings is missing: 404', async () => {
    for (const k of ['RTDN_AUDIENCE', 'RTDN_PUSH_EMAIL']) {
      vi.resetModules();
      await open({ env: { ...ENV, [k]: '' } });
      expect(await send(), k).toBe(404);
      expect(w.log).toEqual([]);
    }
  });

  it('NEGATIVE: from somebody else: 401, and nothing is asked or kept', async () => {
    await open();
    expect((await post(w, '?google=1', bought)).status).toBe(401);
    expect(await send(bought, signed({ email: 'other@example.test' }))).toBe(401);
    expect(await send(bought, signed({ aud: 'https://example.test' }))).toBe(401);
    expect(await send(bought, 'made-up')).toBe(401);
    expect(w.log.filter((x) => x !== 'keys')).toEqual([]);
  });

  it("Google's keys: kept for an hour; an unknown key number reads them again, one time a minute; not readable is 503", async () => {
    await open();
    expect(await send()).toBe(200);
    expect(await send()).toBe(200);
    expect(await send(bought, signed({}, 'k2'))).toBe(401);
    expect(w.log.filter((x) => x === 'keys')).toHaveLength(1); // read less than a minute ago
    w.close();
    vi.resetModules();
    await open({ keys: () => null });
    expect(await send()).toBe(503);
    expect(await send()).toBe(503);
    expect(w.log.filter((x) => x === 'keys')).toHaveLength(1); // false notices never make us ask Google more
  });

  it('a notice that cannot be read, a test notice, another app: 200, nothing is asked', async () => {
    await open();
    for (const b of ['no json', {}, { message: { data: '%%%' } }, notice({ testNotification: { version: '1.0' } }), notice({ packageName: 'com.other' }), notice({ subscriptionNotification: { purchaseToken: 'x/y' } })]) {
      expect(await send(b)).toBe(200);
    }
    expect(w.log.filter((x) => x !== 'keys')).toEqual([]);
  });

  it('no key of ours: 503, so Google sends it again', async () => {
    for (const k of ['GOOGLE_PLAY_SA', 'SUPABASE_SERVICE_ROLE_KEY']) {
      vi.resetModules();
      await open({ env: { ...ENV, [k]: '' } });
      expect(await send(), k).toBe(503);
    }
  });

  it('Google is away or refuses us: 503; Google calls the question wrong or gives an unknown state: 200', async () => {
    for (const [status, want] of [[500, 503], [429, 503], [403, 503], [401, 503], [400, 200], [404, 200]] as const) {
      vi.resetModules();
      await open({ play: () => ({ status }) });
      expect(await send(), `Google ${status}`).toBe(want);
      expect(saves()).toHaveLength(0);
    }
    vi.resetModules();
    await open({ play: () => ({ status: 200, body: month({ subscriptionState: 'SOMETHING_NEW' }) }) });
    expect(await send()).toBe(200);
  });

  it('the save fails: 503', async () => {
    await open({ rpc: { plus_purchase_save: () => ({ error: { code: '57014' } }) } });
    expect(await send()).toBe(503);
  });

  it('a notice of a deleted account: the database keeps nothing, and Google does not send it again', async () => {
    await open({ rpc: { plus_purchase_save: () => ({ data: { user_id: null, state: null, kept: false } }) } });
    expect(await send()).toBe(200);
  });

  it('NEGATIVE: the old address opens nothing', async () => {
    await open();
    expect((await post(w, '?rtdn=made-up', bought)).body).toMatchObject({ ok: true, owned: null });
    expect(w.log).toEqual([]);
  });
});
