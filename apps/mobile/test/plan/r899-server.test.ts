/**
 * R-899 G3 (tests first): the server side of buying MettleUp Plus with Apple (Edge Function plus-check).
 * Design: docs/designs/R-899.md section 6 ("Proof, server side", "Test purchases", "Server changes", "Renewals and
 * other notices") and section 12 ("Server"). No network: every Apple certificate and signed transaction below is
 * made here, with throwaway keys, in Apple's shape (root and intermediate P-384 signed with ecdsa-with-SHA384, a
 * P-256 leaf that signs the JWS with ES256, Apple's marker codes 1.2.840.113635.100.6.2.1 on the intermediate and
 * 1.2.840.113635.100.6.11.1 on the leaf).
 *
 * The server's Apple rules must be PURE like verdict.ts (no Deno APIs, WebCrypto only), so this vitest lane runs
 * them. Every test here is `it.fails` (R-899 G3: flip at build): the modules do not exist yet. At G4 flip each to
 * `it` and import the modules statically (as r633-verdict.test.ts did).
 *
 * THE CONTRACT the build implements (names may change at G4 only together with these tests):
 *  supabase/functions/plus-check/apple.ts
 *    APPLE_ROOT_CA_G3_SHA256: hex SHA-256 of the pinned Apple Root CA - G3 (DER), the default trusted root.
 *    verifyAppleJws(jws, { nowMs, roots? }) -> { ok: true, payload } | { ok: false, reason }
 *       x5c chain leaf -> intermediate -> a trusted root (roots = DER bytes; default = Apple Root CA - G3 only),
 *       every signature checked, every certificate in date at nowMs, the marker codes present, the JWS signature
 *       checked with the leaf key (ES256).
 *    appleVerdict(transaction, nowMs, renewal?) -> Verdict (verdict.ts) or null when it is not ours (bundle id not
 *       com.mettleup.app, a product that is not Plus, environment not Production or Sandbox). Sandbox -> test true.
 *       Expired -> owned null (unless renewal.gracePeriodExpiresDate is still ahead: Apple's billing grace).
 *       revocationDate set -> state 'refunded', owned null.
 *    readAppleNotice(body, { nowMs, roots? }) -> { status: 200 | 400, type?, subtype?, verdict? }
 *       App Store Server Notifications V2 ({ signedPayload }); anything it cannot verify -> 400 (Apple retries).
 *  supabase/functions/plus-check/stores.ts
 *    storeReady(store, { googleKey, serverKey }) -> a missing Google key never blocks Apple.
 *    readStoreAsks(raw) -> Play rows as today ({ store: 'play', kind, product, token }, token <= 400) and Apple rows
 *       ({ store: 'apple', jws }, a compact JWS up to 16,000 characters).
 *    recheckStore(row) -> 'apple' for a row saved with store 'apple', else 'play' (older rows have no store).
 */
import { createHash, generateKeyPairSync, sign as nodeSign, type KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

// Not static imports: the files do not exist until the build (a static import would stop this whole file loading).
const APPLE_TS = '../../../../supabase/functions/plus-check/apple';
const STORES_TS = '../../../../supabase/functions/plus-check/stores';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const apple = (): Promise<Any> => import(/* @vite-ignore */ APPLE_TS);
const stores = (): Promise<Any> => import(/* @vite-ignore */ STORES_TS);

// ------------------------------------------------------------------ a tiny DER writer (fixtures only)

const cat = (...p: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(p.reduce((n, x) => n + x.length, 0));
  let i = 0;
  for (const x of p) {
    out.set(x, i);
    i += x.length;
  }
  return out;
};
function tlv(tag: number, body: Uint8Array): Uint8Array {
  const n = body.length;
  let len: number[];
  if (n < 0x80) len = [n];
  else {
    const b: number[] = [];
    for (let v = n; v > 0; v = Math.floor(v / 256)) b.unshift(v & 0xff);
    len = [0x80 | b.length, ...b];
  }
  return cat(new Uint8Array([tag, ...len]), body);
}
const seq = (...p: Uint8Array[]) => tlv(0x30, cat(...p));
const set = (...p: Uint8Array[]) => tlv(0x31, cat(...p));
const ctx = (n: number, ...p: Uint8Array[]) => tlv(0xa0 + n, cat(...p));
const int = (n: number) => {
  const b: number[] = [];
  for (let v = n; v > 0; v = Math.floor(v / 256)) b.unshift(v & 0xff);
  if (b.length === 0 || b[0] & 0x80) b.unshift(0);
  return tlv(0x02, new Uint8Array(b));
};
const bool = (v: boolean) => tlv(0x01, new Uint8Array([v ? 0xff : 0]));
const octets = (b: Uint8Array) => tlv(0x04, b);
const bits = (b: Uint8Array) => tlv(0x03, cat(new Uint8Array([0]), b));
const utf8 = (s: string) => tlv(0x0c, new TextEncoder().encode(s));
const NULL = new Uint8Array([0x05, 0x00]);
function oid(s: string): Uint8Array {
  const p = s.split('.').map(Number);
  const out = [40 * p[0] + p[1]];
  for (const v of p.slice(2)) {
    const b = [v & 0x7f];
    for (let x = Math.floor(v / 128); x > 0; x = Math.floor(x / 128)) b.unshift((x & 0x7f) | 0x80);
    out.push(...b);
  }
  return tlv(0x06, new Uint8Array(out));
}
function time(ms: number): Uint8Array {
  const d = new Date(ms).toISOString(); // 2026-12-04T10:00:00.000Z
  const s = `${d.slice(2, 4)}${d.slice(5, 7)}${d.slice(8, 10)}${d.slice(11, 13)}${d.slice(14, 16)}${d.slice(17, 19)}Z`;
  return tlv(0x17, new TextEncoder().encode(s)); // UTCTime: every fixture date is before 2050
}

const ECDSA_SHA256 = '1.2.840.10045.4.3.2';
const ECDSA_SHA384 = '1.2.840.10045.4.3.3';
const MARK_INTERMEDIATE = '1.2.840.113635.100.6.2.1';
const MARK_LEAF = '1.2.840.113635.100.6.11.1';

interface Cert {
  der: Uint8Array;
  key: KeyObject;
  name: string;
  curve: 'P-256' | 'P-384';
}
interface CertSpec {
  name: string;
  curve: 'P-256' | 'P-384';
  ca: boolean;
  marks: string[];
  notBefore: number;
  notAfter: number;
  /** null = self-signed */
  issuer: Cert | null;
  serial: number;
}
function makeCert(s: CertSpec): Cert {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: s.curve });
  const signer = s.issuer ?? { key: privateKey, name: s.name, curve: s.curve };
  const hash = signer.curve === 'P-384' ? 'sha384' : 'sha256';
  const alg = seq(oid(hash === 'sha384' ? ECDSA_SHA384 : ECDSA_SHA256));
  const nameDer = (cn: string) => seq(set(seq(oid('2.5.4.3'), utf8(cn))), set(seq(oid('2.5.4.10'), utf8('Apple Inc.'))));
  const exts = [
    seq(oid('2.5.29.19'), bool(true), octets(s.ca ? seq(bool(true)) : seq())),
    ...s.marks.map((m) => seq(oid(m), octets(NULL))),
  ];
  const tbs = seq(
    ctx(0, int(2)),
    int(s.serial),
    alg,
    nameDer(signer.name),
    seq(time(s.notBefore), time(s.notAfter)),
    nameDer(s.name),
    new Uint8Array(publicKey.export({ type: 'spki', format: 'der' })),
    ctx(3, seq(...exts)),
  );
  const sig = nodeSign(hash, tbs, { key: signer.key, dsaEncoding: 'der' });
  return { der: seq(tbs, alg, bits(new Uint8Array(sig))), key: privateKey, name: s.name, curve: s.curve };
}

const NOW = Date.parse('2026-12-04T10:00:00Z');
const DAY = 86_400_000;
const YEAR = 365 * DAY;
let serial = 100;
const cert = (over: Partial<CertSpec> & { name: string }): Cert =>
  makeCert({ curve: 'P-384', ca: true, marks: [], notBefore: NOW - 2 * YEAR, notAfter: NOW + 10 * YEAR, issuer: null, serial: serial++, ...over });

// Apple's shape: Root CA - G3 (self-signed) -> WWDR G6 intermediate -> the App Store signing leaf.
const ROOT = cert({ name: 'Test Root CA - G3' });
const INTER = cert({ name: 'Test WWDR - G6', issuer: ROOT, marks: [MARK_INTERMEDIATE] });
const LEAF = cert({ name: 'Test Mac App Store Receipt Signing', curve: 'P-256', ca: false, issuer: INTER, marks: [MARK_LEAF] });
// Attackers and mistakes.
const OTHER_ROOT = cert({ name: 'Not Apple Root' });
const OTHER_INTER = cert({ name: 'Test WWDR - G6', issuer: OTHER_ROOT, marks: [MARK_INTERMEDIATE] });
const OTHER_LEAF = cert({ name: 'Test Mac App Store Receipt Signing', curve: 'P-256', ca: false, issuer: OTHER_INTER, marks: [MARK_LEAF] });
const SELF_LEAF = cert({ name: 'Self Signed Leaf', curve: 'P-256', ca: false, marks: [MARK_LEAF] });
const INTER_NO_MARK = cert({ name: 'Test WWDR - G6', issuer: ROOT });
const LEAF_UNDER_NO_MARK = cert({ name: 'Leaf', curve: 'P-256', ca: false, issuer: INTER_NO_MARK, marks: [MARK_LEAF] });
const LEAF_NO_MARK = cert({ name: 'Leaf without marker', curve: 'P-256', ca: false, issuer: INTER });
const LEAF_EXPIRED = cert({ name: 'Expired leaf', curve: 'P-256', ca: false, issuer: INTER, marks: [MARK_LEAF], notBefore: NOW - 3 * YEAR, notAfter: NOW - 30 * DAY });
// Xcode's local StoreKit test store signs with its own self-signed certificate.
const XCODE = cert({ name: 'StoreKit Testing in Xcode', curve: 'P-256', ca: false, marks: [MARK_LEAF] });

const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64');
const b64url = (b: Uint8Array | string) => Buffer.from(b).toString('base64url');

/** A compact JWS the way Apple signs it: ES256 by the leaf, x5c = [leaf, intermediate, root]. */
function jws(payload: Record<string, unknown>, chain: Cert[] = [LEAF, INTER, ROOT], signer: Cert = chain[0]): string {
  const head = b64url(JSON.stringify({ alg: 'ES256', x5c: chain.map((c) => b64(c.der)) }));
  const body = b64url(JSON.stringify(payload));
  const sig = nodeSign('sha256', Buffer.from(`${head}.${body}`), { key: signer.key, dsaEncoding: 'ieee-p1363' });
  return `${head}.${body}.${b64url(new Uint8Array(sig))}`;
}

const TRUST = { nowMs: NOW, roots: [ROOT.der] };

const tx = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  transactionId: '2000000812345678',
  originalTransactionId: '2000000812345678',
  bundleId: 'com.mettleup.app',
  productId: 'mettleup_plus_monthly',
  type: 'Auto-Renewable Subscription',
  purchaseDate: NOW - 5 * DAY,
  expiresDate: NOW + 25 * DAY,
  signedDate: NOW - 60_000,
  environment: 'Production',
  ...over,
});

// ------------------------------------------------------------------ the fixtures are real X.509 (plain)

describe('R-899 server fixtures (plain: proves the test certificates are well formed)', () => {
  it('node reads every fixture certificate and the chain signatures hold', async () => {
    const { X509Certificate } = await import('node:crypto');
    const x = (c: Cert) => new X509Certificate(Buffer.from(c.der));
    expect(x(ROOT).verify(x(ROOT).publicKey)).toBe(true);
    expect(x(INTER).verify(x(ROOT).publicKey)).toBe(true);
    expect(x(LEAF).verify(x(INTER).publicKey)).toBe(true);
    expect(x(LEAF).verify(x(OTHER_INTER).publicKey)).toBe(false);
    expect(x(LEAF).ca).toBe(false);
    expect(x(INTER).ca).toBe(true);
    expect(Date.parse(x(LEAF_EXPIRED).validTo)).toBeLessThan(NOW);
    expect(jws(tx()).split('.')).toHaveLength(3);
  });
});

// ------------------------------------------------------------------ it.fails: Apple's signed transaction

describe('R-899 Apple signed transaction: the chain and the signature (R-899 G3: flip at build)', () => {
  it.fails('the default trusted root is Apple Root CA - G3, pinned by its SHA-256', async () => {
    const A = await apple();
    // Apple's published SHA-256 of AppleRootCA-G3.cer (apple.com/certificateauthority): check it again at build.
    expect(String(A.APPLE_ROOT_CA_G3_SHA256).toLowerCase().replace(/[^0-9a-f]/g, '')).toBe('63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179');
  });

  it.fails('a fixture root is not Apple: with no roots given, the test chain is refused', async () => {
    const A = await apple();
    expect(await A.verifyAppleJws(jws(tx()), { nowMs: NOW })).toMatchObject({ ok: false });
  });

  it.fails('valid production transaction: accepted, payload read', async () => {
    const A = await apple();
    const r = await A.verifyAppleJws(jws(tx()), TRUST);
    expect(r).toMatchObject({ ok: true, payload: { bundleId: 'com.mettleup.app', productId: 'mettleup_plus_monthly' } });
  });

  it.fails('forged: a payload changed after Apple signed it is refused', async () => {
    const A = await apple();
    const [h, , s] = jws(tx()).split('.');
    const forged = `${h}.${b64url(JSON.stringify(tx({ productId: 'mettleup_plus_lifetime' })))}.${s}`;
    expect(await A.verifyAppleJws(forged, TRUST)).toMatchObject({ ok: false });
  });

  it.fails('forged: signed by a key that is not the leaf\'s', async () => {
    const A = await apple();
    expect(await A.verifyAppleJws(jws(tx(), [LEAF, INTER, ROOT], OTHER_LEAF), TRUST)).toMatchObject({ ok: false });
  });

  it.fails('self-signed chain (one certificate, signs itself) is refused', async () => {
    const A = await apple();
    expect(await A.verifyAppleJws(jws(tx(), [SELF_LEAF]), TRUST)).toMatchObject({ ok: false });
    expect(await A.verifyAppleJws(jws(tx(), [SELF_LEAF, SELF_LEAF, SELF_LEAF]), TRUST)).toMatchObject({ ok: false });
  });

  it.fails('a chain that does not end at the trusted root is refused (another root with Apple\'s marker codes)', async () => {
    const A = await apple();
    expect(await A.verifyAppleJws(jws(tx(), [OTHER_LEAF, OTHER_INTER, OTHER_ROOT]), TRUST)).toMatchObject({ ok: false });
    // The trusted root sent in x5c but the intermediate not signed by it.
    expect(await A.verifyAppleJws(jws(tx(), [OTHER_LEAF, OTHER_INTER, ROOT]), TRUST)).toMatchObject({ ok: false });
  });

  it.fails('a certificate without Apple\'s marker codes is refused (intermediate, then leaf)', async () => {
    const A = await apple();
    expect(await A.verifyAppleJws(jws(tx(), [LEAF_UNDER_NO_MARK, INTER_NO_MARK, ROOT]), TRUST)).toMatchObject({ ok: false });
    expect(await A.verifyAppleJws(jws(tx(), [LEAF_NO_MARK, INTER, ROOT]), TRUST)).toMatchObject({ ok: false });
  });

  it.fails('an expired certificate is refused', async () => {
    const A = await apple();
    expect(await A.verifyAppleJws(jws(tx(), [LEAF_EXPIRED, INTER, ROOT]), TRUST)).toMatchObject({ ok: false });
  });

  it.fails('the local StoreKit test store (Xcode) is never accepted by the server', async () => {
    const A = await apple();
    expect(await A.verifyAppleJws(jws(tx({ environment: 'Xcode' }), [XCODE]), TRUST)).toMatchObject({ ok: false });
    // Even on a good chain, a transaction that says Xcode opens nothing.
    expect(A.appleVerdict(tx({ environment: 'Xcode' }), NOW)).toBeNull();
  });

  it.fails('junk is refused, never thrown', async () => {
    const A = await apple();
    for (const j of ['', 'a.b', 'a.b.c', `${b64url('{"alg":"none"}')}.${b64url('{}')}.`, 'x'.repeat(20_000)]) {
      expect(await A.verifyAppleJws(j, TRUST)).toMatchObject({ ok: false });
    }
  });
});

describe('R-899 Apple verdict: what one transaction opens (R-899 G3: flip at build)', () => {
  it.fails('production monthly, paid up: Plus monthly, not a test', async () => {
    const A = await apple();
    expect(A.appleVerdict(tx(), NOW)).toMatchObject({ owned: 'monthly', known: true, state: 'active', test: false });
  });

  it.fails('production yearly and lifetime', async () => {
    const A = await apple();
    expect(A.appleVerdict(tx({ productId: 'mettleup_plus_yearly', expiresDate: NOW + 300 * DAY }), NOW)).toMatchObject({ owned: 'yearly', state: 'active' });
    expect(A.appleVerdict(tx({ productId: 'mettleup_plus_lifetime', type: 'Non-Consumable', expiresDate: undefined }), NOW)).toMatchObject({
      owned: 'lifetime',
      until: null,
      state: 'active',
    });
  });

  it.fails('sandbox (Apple\'s reviewer, TestFlight): Plus, saved as a test, never money', async () => {
    const A = await apple();
    const r = await A.verifyAppleJws(jws(tx({ environment: 'Sandbox' })), TRUST);
    expect(r.ok).toBe(true);
    expect(A.appleVerdict(r.payload, NOW)).toMatchObject({ owned: 'monthly', test: true });
  });

  it.fails('wrong bundle id or a product that is not Plus: not ours', async () => {
    const A = await apple();
    expect(A.appleVerdict(tx({ bundleId: 'com.other.app' }), NOW)).toBeNull();
    expect(A.appleVerdict(tx({ productId: 'mettleup_plus' }), NOW)).toBeNull(); // the Google Play id is not an Apple product
    expect(A.appleVerdict(tx({ productId: 'something_else' }), NOW)).toBeNull();
  });

  it.fails('expired: opens nothing; Apple\'s billing grace still ahead: stays open (no extra days of our own)', async () => {
    const A = await apple();
    const ended = tx({ expiresDate: NOW - DAY });
    expect(A.appleVerdict(ended, NOW)).toMatchObject({ owned: null, state: 'ended' });
    expect(A.appleVerdict(ended, NOW, { gracePeriodExpiresDate: NOW + 5 * DAY })).toMatchObject({ owned: 'monthly' });
    expect(A.appleVerdict(ended, NOW, { gracePeriodExpiresDate: NOW - 1 })).toMatchObject({ owned: null });
  });

  it.fails('revoked (refunded): opens nothing on any phone, for a subscription and for lifetime', async () => {
    const A = await apple();
    expect(A.appleVerdict(tx({ revocationDate: NOW - DAY, revocationReason: 0 }), NOW)).toMatchObject({ owned: null, state: 'refunded' });
    expect(
      A.appleVerdict(tx({ productId: 'mettleup_plus_lifetime', type: 'Non-Consumable', expiresDate: undefined, revocationDate: NOW - DAY }), NOW),
    ).toMatchObject({ owned: null, state: 'refunded' });
  });
});

// ------------------------------------------------------------------ it.fails: App Store Server Notifications V2

const notice = (type: string, subtype: string | undefined, t: Record<string, unknown>, renewal: Record<string, unknown> = {}, env = 'Production') => ({
  signedPayload: jws({
    notificationType: type,
    subtype,
    notificationUUID: `uuid-${type}`,
    version: '2.0',
    signedDate: NOW,
    data: {
      bundleId: 'com.mettleup.app',
      environment: env,
      signedTransactionInfo: jws({ ...t, environment: env }),
      signedRenewalInfo: jws({ originalTransactionId: t.originalTransactionId, autoRenewStatus: 1, environment: env, ...renewal }),
    },
  }),
});

describe('R-899 Apple notices (R-899 G3: flip at build)', () => {
  const cases: [string, string | undefined, Record<string, unknown>, Record<string, unknown>, Record<string, unknown>][] = [
    ['SUBSCRIBED', 'INITIAL_BUY', tx(), {}, { owned: 'monthly' }],
    ['DID_RENEW', undefined, tx({ expiresDate: NOW + 30 * DAY }), {}, { owned: 'monthly' }],
    ['DID_FAIL_TO_RENEW', 'GRACE_PERIOD', tx({ expiresDate: NOW - DAY }), { gracePeriodExpiresDate: NOW + 6 * DAY }, { owned: 'monthly' }],
    ['GRACE_PERIOD_EXPIRED', undefined, tx({ expiresDate: NOW - 7 * DAY }), { gracePeriodExpiresDate: NOW - DAY }, { owned: null }],
    ['EXPIRED', 'VOLUNTARY', tx({ expiresDate: NOW - DAY }), { autoRenewStatus: 0 }, { owned: null }],
    ['DID_CHANGE_RENEWAL_PREF', 'UPGRADE', tx(), { autoRenewProductId: 'mettleup_plus_yearly' }, { owned: 'monthly' }],
    ['REFUND', undefined, tx({ revocationDate: NOW - 60_000 }), {}, { owned: null, state: 'refunded' }],
    ['REFUND_REVERSED', undefined, tx(), {}, { owned: 'monthly' }],
    ['REVOKE', undefined, tx({ revocationDate: NOW - 60_000 }), {}, { owned: null }],
  ];
  for (const [type, subtype, t, renewal, want] of cases) {
    it.fails(`${type}: verified, answered 200, and its verdict is right`, async () => {
      const A = await apple();
      const r = await A.readAppleNotice(notice(type, subtype, t, renewal), TRUST);
      expect(r).toMatchObject({ status: 200, type });
      expect(r.verdict).toMatchObject(want);
    });
  }

  it.fails('a sandbox notice gives a test verdict', async () => {
    const A = await apple();
    const r = await A.readAppleNotice(notice('SUBSCRIBED', 'INITIAL_BUY', tx(), {}, 'Sandbox'), TRUST);
    expect(r).toMatchObject({ status: 200, verdict: { test: true } });
  });

  it.fails('a notice it cannot verify gets 400 (Apple retries; nothing is lost in silence)', async () => {
    const A = await apple();
    const good = notice('SUBSCRIBED', 'INITIAL_BUY', tx());
    const [h, p] = good.signedPayload.split('.');
    const forged = { signedPayload: `${h}.${p}.${b64url(new Uint8Array(64))}` };
    expect(await A.readAppleNotice(forged, TRUST)).toMatchObject({ status: 400 });
    expect(await A.readAppleNotice({ signedPayload: jws({ notificationType: 'SUBSCRIBED' }, [OTHER_LEAF, OTHER_INTER, OTHER_ROOT]) }, TRUST)).toMatchObject({
      status: 400,
    });
    for (const junk of [null, {}, { signedPayload: 'a.b.c' }, { message: { data: 'e30=' } }, 'text']) {
      expect(await A.readAppleNotice(junk, TRUST)).toMatchObject({ status: 400 });
    }
  });

  it.fails('a verified notice whose transaction inside is forged gets 400', async () => {
    const A = await apple();
    const body = {
      signedPayload: jws({
        notificationType: 'REFUND_REVERSED',
        notificationUUID: 'x',
        data: { bundleId: 'com.mettleup.app', environment: 'Production', signedTransactionInfo: jws(tx(), [OTHER_LEAF, OTHER_INTER, OTHER_ROOT]) },
      }),
    };
    expect(await A.readAppleNotice(body, TRUST)).toMatchObject({ status: 400 });
  });
});

// ------------------------------------------------------------------ it.fails: the door (stores.ts and index.ts)

describe('R-899 plus-check per store (R-899 G3: flip at build)', () => {
  it.fails('no Google key: Apple still works; Google answers not ready as before', async () => {
    const S = await stores();
    expect(S.storeReady('apple', { googleKey: false, serverKey: true })).toBe(true);
    expect(S.storeReady('play', { googleKey: false, serverKey: true })).toBe(false);
    expect(S.storeReady('play', { googleKey: true, serverKey: true })).toBe(true);
    expect(S.storeReady('apple', { googleKey: true, serverKey: false })).toBe(false);
  });

  it.fails('an Apple token over 3,000 characters is accepted (up to 16,000); Play tokens keep their 400 limit', async () => {
    const S = await stores();
    const long = jws(tx({ note: 'p'.repeat(1500) }));
    expect(long.length).toBeGreaterThan(3000);
    expect(S.readStoreAsks([{ store: 'apple', jws: long }])).toEqual([{ store: 'apple', jws: long }]);
    const tooLong = `${long.split('.')[0]}.${'A'.repeat(16_001)}.${long.split('.')[2]}`;
    expect(S.readStoreAsks([{ store: 'apple', jws: tooLong }])).toEqual([]);
    expect(S.readStoreAsks([{ store: 'apple', jws: 'not a jws' }])).toEqual([]);
    expect(S.readStoreAsks([{ kind: 'subscription', product: 'mettleup_plus', token: 'a'.repeat(401) }])).toEqual([]);
    expect(S.readStoreAsks([{ kind: 'subscription', product: 'mettleup_plus', token: 'a'.repeat(400) }])).toMatchObject([{ store: 'play', token: 'a'.repeat(400) }]);
  });

  it.fails('an Apple row is re-checked through Apple, never Google; older rows (no store) go to Google', async () => {
    const S = await stores();
    expect(S.recheckStore({ store: 'apple' })).toBe('apple');
    expect(S.recheckStore({ store: 'play' })).toBe('play');
    expect(S.recheckStore({ store: null })).toBe('play');
    expect(S.recheckStore({})).toBe('play');
  });

  it.fails('index.ts uses the per-store rules and the Apple notice path', () => {
    const src = readFileSync(join(__dirname, '../../../../supabase/functions/plus-check/index.ts'), 'utf8');
    expect(src).toMatch(/storeReady\(/);
    expect(src).toMatch(/readStoreAsks\(/);
    expect(src).toMatch(/recheckStore\(/);
    expect(src).toMatch(/readAppleNotice\(/);
  });
});

// Keeps the hash helper honest for whoever pins the real root at build (plain).
describe('R-899 pinning helper (plain)', () => {
  it('sha256 of a fixture root is 64 hex characters', () => {
    expect(createHash('sha256').update(ROOT.der).digest('hex')).toMatch(/^[0-9a-f]{64}$/);
  });
});
