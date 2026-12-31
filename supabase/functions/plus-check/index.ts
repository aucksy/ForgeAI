// R-633 (No Gaps, Full lane; design note docs/designs/R-633.md, "G2 round 1" A1, A8, A9, A13, A17). Supabase Edge
// Function "plus-check", deployed with verify_jwt OFF (like phone-account): a member who is not signed in may still
// ask, and Google's own answer is the check. Nothing calls it until the owner says "payments live"
// (MEMBER_PAYMENTS_LIVE in @forgeai/theme stays false).
//
//   POST { tokens: [{ kind, product, token, state }] }
//     -> { ok: true, owned, known, until, today, tag?, store?, waiting?, other?, help? }
//        owned: 'monthly' | 'yearly' | 'lifetime' | null
//     |  { error: NOT_READY | UNCLEAR | BUSY | BAD_REQUEST }
//   POST ?google=1  (Google Play's real-time notices through Pub/Sub, with Google's signed token)
//     ->  200 { ok: true } | 401 | 404 (not set up) | 503 (Google sends it again)
//
// 1. Each purchase token the phone sends (at most 5, each at most 400 characters; odd rows are left out) is checked
//    with Google Play (subscriptionsv2.get or products.get). The phone's own "state" is never trusted.
// 2. The verdict (./verdict.ts, the same pure rules the app's tests run) decides; then plus_purchase_save (migration 0229)
//    keeps it, tied to the account that PAID (R-870: the random code in the purchase, ./buyer.ts; without one the first
//    account that asks, A1). Only then a purchase Google still waits on is acknowledged (Google refunds it after 3 days
//    otherwise): Google takes the code of the plan before away at that moment. An 'unknown' verdict is never saved, and a
//    purchase that could not be saved is "could not ask", never "owned".
// 3. A signed-in caller (optional bearer token = the member's own sign-in) also gets the account's own paid-up
//    purchases (plus_account_best, A13), so Plus works on any phone they sign in on; a row last checked over a day
//    ago, or whose paid-up end has passed, is asked of Google again first.
// 4. The answer names only the best option, its paid-up end (India day) and today's India day by the server's clock.
//    It never carries a purchase token, an account id or another account's data.
// A real-time notice (A8) is never believed: only its purchase token is used, and Google is asked again. It must carry
// Google's signed token for our address and our sender (R-870, ./push.ts).
// 5. A signed-in account asks at most 60 times in one clock hour (plus_check_start, 0229); over it the answer is BUSY and
//    no store is asked. A limit that cannot be read lets the check go on.
//
// Secrets (set by the owner at go-live, never in this repo): GOOGLE_PLAY_SA (the Play service account's JSON key),
// PLAY_PACKAGE (default com.mettleup.app), RTDN_PUSH_EMAIL and RTDN_AUDIENCE (the sender and the address in the Pub/Sub
// push subscription; without both, notices are not taken).
// No GOOGLE_PLAY_SA -> every check answers NOT_READY (status 200) and the app keeps Google Play's answer on the phone.
// Logs carry counts and outcomes only: never a purchase token, an account id or a key.
//
// R-899 (design note docs/designs/R-899.md sections 6 and 12): MettleUp Plus bought on iPhone with Apple.
//   The phone also sends Apple rows { store: 'apple', jws } (Apple's signed transaction, up to 16,000 characters).
//   Each is checked by ./apple.ts (the chain must end at Apple Root CA - G3, Apple's marker codes, dates, bundle id,
//   product, expiry, revocation; Sandbox = a test). Readiness is per store (./stores.ts): a missing Google key never
//   blocks Apple. Kept rows are re-checked with the store that sold them (migration 0128 adds the store column).
//   POST ?apple=<anything>  App Store Server Notifications V2 ({ signedPayload }) -> 200 | 400 (anything that cannot
//   be verified, logged; Apple retries) | 503 (server key missing; Apple retries).
//   App Store Server API (Apple's latest word, so a missed refund notice is still seen) is used ONLY when its key is
//   set: APPLE_IAP_KEY (the .p8 text), APPLE_IAP_KEY_ID, APPLE_IAP_ISSUER_ID (the owner adds them at go-live). Without
//   it the phone's own Apple-signed transaction and Apple's notices are what count.
//   Google Play behaviour is unchanged: with no Apple row asked, no Google key still answers NOT_READY.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import { APPLE_BUNDLE_ID, appleOption, applePaidUpEnd, appleVerdict, readAppleNotice, verifyAppleJws } from './apple.ts';
import { appleBuyerTag, appleBoughtAt, buyerTag, oldPurchase, type BuyerTag } from './buyer.ts';
import { verifyPush } from './push.ts';
import { APPLE_JWS_MAX, PLAY_TOKEN_RE, PRODUCT_RE, readStoreAsks, recheckStore, storeReady, unreadAsks, type StoreAsk } from './stores.ts';

import {
  isPlusProduct,
  isUnclear,
  istDay,
  plusAnswer,
  productVerdict,
  purchaseFor,
  subscriptionExpiry,
  subscriptionPlan,
  subscriptionVerdict,
  type Verdict,
} from './verdict.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function answer(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
}

const PKG = Deno.env.get('PLAY_PACKAGE') || 'com.mettleup.app';
const API = 'https://androidpublisher.googleapis.com/androidpublisher/v3/applications';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/androidpublisher';
const LIFETIME_PRODUCT = 'mettleup_plus_lifetime'; // a voided-purchase notice does not name the product
const OUTSIDE_MS = 8000; // every outside call gives up after 8 seconds
const RECHECK_MS = 24 * 60 * 60 * 1000;
// Purchase tokens and product ids go into Google's web address, so only their own characters are let through.
const TOKEN_RE = PLAY_TOKEN_RE;

type Kind = 'subscription' | 'lifetime';
type Ask = { kind: Kind; product: string | null; token: string };
/**
 * One token checked: google = false when Google could not be asked (network, keys, server trouble); owner = the
 * account the kept purchase is tied to (null = none yet, or not known).
 */
type Checked = {
  verdict: Verdict | null;
  google: boolean;
  owner?: string | null;
  /** The key of the kept row (its first 8 letters go into the help code of "another account owns it"). */
  hash?: string;
  /** Google said the question itself is wrong (400): asking again cannot help. */
  wrong?: boolean;
};
// (For an Apple row, `google` means the same for Apple: false = Apple could not be asked; appleRef = Apple's
// originalTransactionId of the purchase checked.)
/** keptCounts: the kept row knows more and opens Plus now (extra days, a newer month): it answers, not this copy. */
type CheckedApple = Checked & { appleRef?: string | null; keptCounts?: boolean };

// ------------------------------------------------------------------ outside calls
function outside(url: string, init: RequestInit = {}): Promise<Response> {
  return fetch(url, { ...init, signal: AbortSignal.timeout(OUTSIDE_MS) });
}

// ------------------------------------------------------------------ Google sign-in (service account, RS256)
type ServiceAccount = { client_email: string; private_key: string };
let cachedToken: { value: string; until: number } | null = null;
let cachedKey: { pem: string; key: CryptoKey } | null = null;

function readServiceAccount(): ServiceAccount | null {
  const raw = Deno.env.get('GOOGLE_PLAY_SA') ?? '';
  if (!raw) return null;
  try {
    const j = JSON.parse(raw) as Partial<ServiceAccount>;
    if (typeof j.client_email !== 'string' || typeof j.private_key !== 'string') return null;
    return { client_email: j.client_email, private_key: j.private_key };
  } catch {
    return null;
  }
}

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function signingKey(pem: string): Promise<CryptoKey> {
  if (cachedKey && cachedKey.pem === pem) return cachedKey.key;
  const body = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\\n/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  cachedKey = { pem, key };
  return key;
}

async function googleToken(sa: ServiceAccount): Promise<string | null> {
  const now = Date.now();
  if (cachedToken && cachedToken.until > now + 60_000) return cachedToken.value;
  try {
    const enc = new TextEncoder();
    const iat = Math.floor(now / 1000);
    const head = b64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
    const claims = b64url(enc.encode(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: TOKEN_URL, iat, exp: iat + 3600 })));
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', await signingKey(sa.private_key), enc.encode(`${head}.${claims}`));
    const r = await outside(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${head}.${claims}.${b64url(new Uint8Array(sig))}`,
      }),
    });
    if (!r.ok) {
      console.error('[plus-check] google sign-in refused', r.status);
      return null;
    }
    const j = (await r.json()) as { access_token?: unknown; expires_in?: unknown };
    if (typeof j.access_token !== 'string') return null;
    const life = typeof j.expires_in === 'number' ? j.expires_in : 3600;
    cachedToken = { value: j.access_token, until: now + life * 1000 };
    return cachedToken.value;
  } catch (e) {
    console.error('[plus-check] google sign-in failed', e instanceof Error ? e.name : 'error');
    return null;
  }
}

/** GET one of Google's answers. null body + google true = Google says no such purchase (a made-up token). */
async function googleGet(sa: ServiceAccount, path: string): Promise<{ body: unknown; google: boolean; wrong?: boolean }> {
  const t = await googleToken(sa);
  if (!t) return { body: null, google: false };
  try {
    const r = await outside(`${API}/${encodeURIComponent(PKG)}/${path}`, { headers: { Authorization: `Bearer ${t}` } });
    if (r.ok) return { body: await r.json(), google: true };
    // 404 / 410: Google has no such purchase (made up, or gone). G5 review: a 400 is not "no purchase" (it can be a
    // product mismatch on a real one), so it counts as "could not ask" and never clears a paying member.
    if (r.status === 404 || r.status === 410) return { body: null, google: true };
    if (r.status === 401) cachedToken = null;
    console.error('[plus-check] google answered', r.status);
    return { body: null, google: false, wrong: r.status === 400 };
  } catch (e) {
    console.error('[plus-check] google not reached', e instanceof Error ? e.name : 'error');
    return { body: null, google: false };
  }
}

async function googleAck(sa: ServiceAccount, path: string): Promise<boolean> {
  const t = await googleToken(sa);
  if (!t) return false;
  try {
    const r = await outside(`${API}/${encodeURIComponent(PKG)}/${path}:acknowledge`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
      body: '{}',
    });
    if (!r.ok) console.error('[plus-check] acknowledge refused', r.status);
    return r.ok;
  } catch (e) {
    console.error('[plus-check] acknowledge failed', e instanceof Error ? e.name : 'error');
    return false;
  }
}

// ------------------------------------------------------------------ check one purchase, then keep it
type Admin = ReturnType<typeof createClient>;

async function checkOne(sa: ServiceAccount, admin: Admin, a: Ask, user: string | null): Promise<Checked> {
  const tok = encodeURIComponent(a.token);
  let verdict: Verdict;
  let product: string | null = a.product;
  let basePlan: string | null = null;
  let expires: string | null = null;
  let ackPath: string | null = null;
  let said: unknown = null; // Google's own answer: it also says who paid

  if (a.kind === 'subscription') {
    const g = await googleGet(sa, `purchases/subscriptionsv2/tokens/${tok}`);
    if (!g.google) return { verdict: null, google: false, wrong: g.wrong };
    if (g.body === null) return { verdict: null, google: true };
    said = g.body;
    verdict = subscriptionVerdict(g.body, Date.now());
    const plan = subscriptionPlan(g.body);
    if (plan.productId && PRODUCT_RE.test(plan.productId)) product = plan.productId;
    if (!isPlusProduct('subscription', plan.productId)) return { verdict: null, google: true }; // not Plus
    basePlan = plan.basePlan;
    expires = subscriptionExpiry(g.body);
    if (product) ackPath = `purchases/subscriptions/${encodeURIComponent(product)}/tokens/${tok}`;
  } else {
    if (!product || !isPlusProduct('lifetime', product)) return { verdict: null, google: true }; // not Plus
    const g = await googleGet(sa, `purchases/products/${encodeURIComponent(product)}/tokens/${tok}`);
    if (!g.google) return { verdict: null, google: false, wrong: g.wrong };
    if (g.body === null) return { verdict: null, google: true };
    said = g.body;
    verdict = productVerdict(g.body);
    ackPath = `purchases/products/${encodeURIComponent(product)}/tokens/${tok}`;
  }

  if (verdict.state === 'unknown') return { verdict, google: true };
  verdict = { ...verdict, store: 'google' };
  const replaces = verdict.replaces ?? oldPurchase(said);
  const row: SaveRow = {
    p_token: a.token,
    p_kind: a.kind,
    p_product: product,
    p_base_plan: basePlan,
    p_state: verdict.state,
    p_expires_at: expires,
    p_acknowledged: !verdict.needsAck,
    p_test: verdict.test,
    p_user: user,
    p_replaces: replaces && TOKEN_RE.test(replaces) ? replaces : null,
    p_store: 'google',
    p_store_ref: null,
    p_signed_at: null,
    p_bought_at: null,
  };
  // R-870: keep it first, then tell Google. Google takes the code of the plan before away once it is told, so a failed
  // save must leave the purchase as it was: the next check still finds who paid.
  const kept = await savePurchase(admin, row, buyerTag(a.kind, said));
  if (!kept) return { verdict: null, google: false };
  if (verdict.owned !== null && verdict.needsAck && ackPath && (await googleAck(sa, ackPath))) {
    await savePurchase(admin, { ...row, p_acknowledged: true }, buyerTag(a.kind, said));
  }
  return { verdict, google: true, owner: ownerOf(kept), hash: await sha256Hex(a.token) };
}

type SaveRow = {
  p_token: string;
  p_kind: Kind;
  p_product: string | null;
  p_base_plan: string | null;
  p_state: string;
  p_expires_at: string | null;
  p_acknowledged: boolean;
  p_test: boolean;
  p_user: string | null;
  p_replaces: string | null;
  p_store: 'google' | 'apple';
  p_store_ref: string | null;
  p_signed_at: string | null;
  /** Apple only: when a person bought it; null = Apple renewed it by itself. */
  p_bought_at: string | null;
};
type Kept = { user_id?: unknown; state?: unknown; newer?: unknown; runs?: unknown };

/** Keep one purchase with the code of who paid (0229). null = it could not be kept: the caller answers "could not ask". */
async function savePurchase(admin: Admin, row: SaveRow, tag: BuyerTag): Promise<Kept | null> {
  const { data, error } = await admin.rpc('plus_purchase_save', { ...row, p_buyer_tag: tag.fresh, p_old_tag: tag.old });
  if (!error && data) return data as Kept;
  console.error('[plus-check] save failed', row.p_store, error?.code ?? 'no answer');
  return null;
}

const ownerOf = (kept: Kept): string | null => (typeof kept.user_id === 'string' ? kept.user_id : null);

/** The verdict a kept, recently checked account row stands for (no Google call). */
function rowVerdict(r: AccountRow): Verdict | null {
  if (r.state !== 'active') return null;
  const store = recheckStore(r) === 'apple' ? 'apple' : 'google';
  if (r.kind === 'lifetime') {
    return { owned: 'lifetime', known: true, until: null, state: 'active', needsAck: false, test: r.test, replaces: null, store };
  }
  const end = r.expires_at ? Date.parse(r.expires_at) : NaN;
  if (!Number.isFinite(end) || end <= Date.now()) return null;
  const known = r.base_plan === 'monthly' || r.base_plan === 'yearly';
  return {
    owned: known ? (r.base_plan as 'monthly' | 'yearly') : 'monthly',
    known,
    until: istDay(end),
    state: 'active',
    needsAck: false,
    test: r.test,
    replaces: null,
    store,
  };
}

type AccountRow = {
  token: string;
  kind: Kind;
  product: string | null;
  base_plan: string | null;
  state: string;
  expires_at: string | null;
  last_checked: string;
  test: boolean;
  /** 0128: 'google' | 'apple'; missing on a function not yet updated = Google. */
  store?: string | null;
  /** 0128: Apple's originalTransactionId. */
  store_ref?: string | null;
};

async function signedInUser(admin: Admin, req: Request): Promise<string | null> {
  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get('authorization') ?? '');
  if (!m) return null;
  try {
    const { data, error } = await admin.auth.getUser(m[1]);
    return error || !data?.user ? null : data.user.id; // the anon key (no sign-in) lands here as null
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ Google Play's real-time notices (A8)
async function sha256Hex(s: string): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** The notice -> what to ask Google again (never the notice's own state), or null for junk. 'none' = a test notice. */
function readNotice(body: unknown): Ask | 'none' | null {
  if (typeof body !== 'object' || body === null) return null;
  const msg = (body as { message?: { data?: unknown } }).message;
  if (!msg || typeof msg.data !== 'string' || msg.data.length > 20000) return null;
  let n: Record<string, unknown>;
  try {
    const text = new TextDecoder().decode(Uint8Array.from(atob(msg.data), (c) => c.charCodeAt(0)));
    n = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
  if (typeof n !== 'object' || n === null) return null;
  if (n.packageName !== undefined && n.packageName !== PKG) return 'none'; // another app's notice: nothing to do
  const sub = n.subscriptionNotification as Record<string, unknown> | undefined;
  const one = n.oneTimeProductNotification as Record<string, unknown> | undefined;
  const voided = n.voidedPurchaseNotification as Record<string, unknown> | undefined;
  const token = (sub?.purchaseToken ?? one?.purchaseToken ?? voided?.purchaseToken) as unknown;
  if (sub || one || voided) {
    if (typeof token !== 'string' || !TOKEN_RE.test(token)) return null;
  }
  if (sub) return { kind: 'subscription', product: null, token: token as string };
  if (one) {
    const sku = typeof one.sku === 'string' && PRODUCT_RE.test(one.sku) ? one.sku : LIFETIME_PRODUCT;
    return { kind: 'lifetime', product: sku, token: token as string };
  }
  if (voided) {
    if (voided.productType === 1) return { kind: 'subscription', product: null, token: token as string };
    return { kind: 'lifetime', product: null, token: token as string }; // product read from the kept row below
  }
  if (n.testNotification) return 'none';
  return null;
}

/** 'kept' = done; 'useless' = no repeat can help (Google calls the question wrong, or gives a state we do not know). */
async function handleNotice(sa: ServiceAccount, admin: Admin, a: Ask): Promise<'kept' | 'useless' | 'away'> {
  let ask = a;
  if (ask.kind === 'lifetime' && !ask.product) {
    const { data } = await admin.from('plus_purchases').select('product').eq('token_hash', await sha256Hex(ask.token)).maybeSingle();
    const kept = (data as { product?: unknown } | null)?.product;
    ask = { ...ask, product: typeof kept === 'string' && PRODUCT_RE.test(kept) ? kept : LIFETIME_PRODUCT };
  }
  const c = await checkOne(sa, admin, ask, null); // p_user null: nobody asks; the code in the purchase says who paid
  console.log('[plus-check] notice', ask.kind, c.google ? (c.verdict?.state ?? 'no purchase') : 'google or our database not reached');
  if (c.wrong || isUnclear(c.verdict)) return 'useless';
  return c.google ? 'kept' : 'away';
}

// Google's public keys (they change about every two weeks): kept for an hour; a key number we do not know asks again,
// at most one time a minute.
const GOOGLE_KEYS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const KEYS_MS = 60 * 60 * 1000;
const KEYS_AGAIN_MS = 60 * 1000;
let cachedKeys: { keys: unknown[]; at: number } | null = null;
/** The last time Google was asked for them, with or without an answer. */
let keysAskedAt = 0;

async function googleKeys(maxAgeMs: number): Promise<unknown[] | null> {
  if (cachedKeys && Date.now() - cachedKeys.at < maxAgeMs) return cachedKeys.keys;
  if (Date.now() - keysAskedAt < KEYS_AGAIN_MS) return cachedKeys?.keys ?? null; // false notices never make us ask more
  keysAskedAt = Date.now();
  try {
    const r = await outside(GOOGLE_KEYS_URL);
    const keys = r.ok ? ((await r.json()) as { keys?: unknown }).keys : null;
    if (!Array.isArray(keys) || keys.length === 0) throw new Error('no keys');
    cachedKeys = { keys, at: Date.now() };
    return keys;
  } catch {
    console.error('[plus-check] google keys not read');
    return cachedKeys?.keys ?? null;
  }
}

/** A notice from Google Play through Pub/Sub (design D7). 503 = Google sends it again, so no notice is lost. */
async function googleNotice(req: Request, url: string, key: string): Promise<Response> {
  const audience = Deno.env.get('RTDN_AUDIENCE') ?? '';
  const email = Deno.env.get('RTDN_PUSH_EMAIL') ?? '';
  if (!audience || !email) return new Response('not found', { status: 404, headers: CORS });
  const header = req.headers.get('authorization');
  if (!header) return answer({ error: 'SIGN_IN' }, 401);
  const check = (keys: unknown[]) => verifyPush(header, { nowMs: Date.now(), audience, email, keys });
  let keys = await googleKeys(KEYS_MS);
  if (!keys) return answer({ error: 'NOT_READY' }, 503);
  let from = await check(keys);
  if (!from.ok && from.reason === 'key') {
    keys = await googleKeys(KEYS_AGAIN_MS);
    if (keys) from = await check(keys);
  }
  if (!from.ok) {
    console.error('[plus-check] notice refused:', from.reason);
    return answer({ error: 'SIGN_IN' }, 401);
  }
  let ask: Ask | 'none' | null = null;
  try {
    ask = readNotice(await req.json());
  } catch {
    ask = null;
  }
  if (ask === null) console.error('[plus-check] notice not readable');
  if (ask === null || ask === 'none') return answer({ ok: true }); // sending it again cannot help
  const sa = readServiceAccount();
  if (!sa || !url || !key) return answer({ error: 'NOT_READY' }, 503);
  try {
    const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const done = await handleNotice(sa, admin, ask);
    return done === 'away' ? answer({ error: 'NOT_READY' }, 503) : answer({ ok: true });
  } catch (e) {
    console.error('[plus-check] notice failed', e instanceof Error ? e.name : 'error');
    return answer({ error: 'NOT_READY' }, 503);
  }
}

// ------------------------------------------------------------------ Apple (R-899)
const APPLE_API_PROD = 'https://api.storekit.itunes.apple.com';
const APPLE_API_SANDBOX = 'https://api.storekit-sandbox.itunes.apple.com';
const APPLE_REF_RE = /^[0-9]{1,40}$/;

type AppleKey = { pem: string; keyId: string; issuer: string };
let cachedAppleJwt: { value: string; until: number } | null = null;
let cachedAppleKey: { pem: string; key: CryptoKey } | null = null;

/** The App Store Server API key, only when the owner has set all three secrets (never made or typed by us). */
function readAppleKey(): AppleKey | null {
  const pem = Deno.env.get('APPLE_IAP_KEY') ?? '';
  const keyId = Deno.env.get('APPLE_IAP_KEY_ID') ?? '';
  const issuer = Deno.env.get('APPLE_IAP_ISSUER_ID') ?? '';
  return pem && keyId && issuer ? { pem, keyId, issuer } : null;
}

async function appleJwt(k: AppleKey): Promise<string | null> {
  const now = Date.now();
  if (cachedAppleJwt && cachedAppleJwt.until > now + 60_000) return cachedAppleJwt.value;
  try {
    if (!cachedAppleKey || cachedAppleKey.pem !== k.pem) {
      const body = k.pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\\n/g, '').replace(/\s+/g, '');
      const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
      const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
      cachedAppleKey = { pem: k.pem, key };
    }
    const enc = new TextEncoder();
    const iat = Math.floor(now / 1000);
    const head = b64url(enc.encode(JSON.stringify({ alg: 'ES256', kid: k.keyId, typ: 'JWT' })));
    const claims = b64url(enc.encode(JSON.stringify({ iss: k.issuer, iat, exp: iat + 1200, aud: 'appstoreconnect-v1', bid: APPLE_BUNDLE_ID })));
    // WebCrypto's ECDSA signature is already the raw r||s a JWS wants.
    const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, cachedAppleKey.key, enc.encode(`${head}.${claims}`));
    cachedAppleJwt = { value: `${head}.${claims}.${b64url(new Uint8Array(sig))}`, until: now + 1200 * 1000 };
    return cachedAppleJwt.value;
  } catch (e) {
    console.error('[plus-check] apple key unusable', e instanceof Error ? e.name : 'error');
    return null;
  }
}

/** GET one App Store Server API answer. null body + apple true = Apple has no such purchase. */
async function appleGet(k: AppleKey, test: boolean, path: string): Promise<{ body: unknown; apple: boolean }> {
  const t = await appleJwt(k);
  if (!t) return { body: null, apple: false };
  try {
    const r = await outside(`${test ? APPLE_API_SANDBOX : APPLE_API_PROD}${path}`, { headers: { Authorization: `Bearer ${t}` } });
    if (r.ok) return { body: await r.json(), apple: true };
    if (r.status === 404) return { body: null, apple: true };
    if (r.status === 401) cachedAppleJwt = null;
    console.error('[plus-check] apple answered', r.status);
    return { body: null, apple: false };
  } catch (e) {
    console.error('[plus-check] apple not reached', e instanceof Error ? e.name : 'error');
    return { body: null, apple: false };
  }
}

type AppleSigned = { jws: string; tx: Record<string, unknown>; renewal: Record<string, unknown> | null };

/** Apple's own latest signed word on one purchase (App Store Server API), verified like any other Apple JWS. */
async function appleLatest(k: AppleKey, ref: string, test: boolean, lifetime: boolean): Promise<{ got: AppleSigned | null; apple: boolean }> {
  const trust = { nowMs: Date.now() };
  const pick = (o: unknown, key: string): unknown => (typeof o === 'object' && o !== null ? (o as Record<string, unknown>)[key] : undefined);
  let txJws: unknown;
  let renewalJws: unknown;
  if (lifetime) {
    const g = await appleGet(k, test, `/inApps/v1/transactions/${ref}`);
    if (!g.apple || g.body === null) return { got: null, apple: g.apple };
    txJws = pick(g.body, 'signedTransactionInfo');
  } else {
    const g = await appleGet(k, test, `/inApps/v1/subscriptions/${ref}`);
    if (!g.apple || g.body === null) return { got: null, apple: g.apple };
    const groups = pick(g.body, 'data');
    for (const grp of Array.isArray(groups) ? groups : []) {
      const last = pick(grp, 'lastTransactions');
      for (const lt of Array.isArray(last) ? last : []) {
        if (String(pick(lt, 'originalTransactionId')) !== ref) continue;
        txJws = pick(lt, 'signedTransactionInfo');
        renewalJws = pick(lt, 'signedRenewalInfo');
      }
    }
    if (txJws === undefined) return { got: null, apple: true };
  }
  const t = await verifyAppleJws(txJws, trust);
  if (!t.ok) {
    console.error('[plus-check] apple answer not verified', t.reason);
    return { got: null, apple: false };
  }
  let renewal: Record<string, unknown> | null = null;
  if (typeof renewalJws === 'string') {
    const r = await verifyAppleJws(renewalJws, trust);
    if (r.ok) renewal = r.payload;
  }
  return { got: { jws: txJws as string, tx: t.payload, renewal }, apple: true };
}

const appleRef = (tx: Record<string, unknown>): string | null => {
  const ref = String(tx.originalTransactionId ?? '');
  return APPLE_REF_RE.test(ref) ? ref : null;
};

/** Keep one verified Apple transaction (one row per original transaction id; migrations 0128 and 0229). */
async function saveApple(admin: Admin, s: AppleSigned, verdict0: Verdict, user: string | null): Promise<CheckedApple> {
  const ref = appleRef(s.tx);
  const verdict: Verdict = { ...verdict0, store: 'apple' };
  if (verdict.state === 'unknown') return { verdict, google: true, appleRef: ref };
  // R-870: a purchase that cannot be kept is "could not ask", never "owned".
  if (!ref || s.jws.length > APPLE_JWS_MAX) {
    console.error('[plus-check] apple transaction cannot be kept', ref ? 'too long' : 'no number');
    return { verdict: null, google: false, appleRef: ref };
  }
  const option = appleOption(s.tx.productId);
  const end = applePaidUpEnd(s.tx, s.renewal);
  const row = await savePurchase(
    admin,
    {
      p_token: s.jws,
      p_kind: option === 'lifetime' ? 'lifetime' : 'subscription',
      p_product: typeof s.tx.productId === 'string' ? s.tx.productId : null,
      p_base_plan: option === 'lifetime' ? null : option,
      p_state: verdict.state,
      p_expires_at: option !== 'lifetime' && end !== null ? new Date(end).toISOString() : null,
      p_acknowledged: true, // Apple needs no acknowledgement from us (StoreKit's finish() is the phone's)
      p_test: verdict.test,
      p_user: user,
      p_replaces: null,
      p_store: 'apple',
      p_store_ref: ref,
      p_signed_at: typeof s.tx.signedDate === 'number' ? new Date(s.tx.signedDate).toISOString() : null,
      p_bought_at: appleBoughtAt(s.tx),
    },
    { fresh: appleBuyerTag(s.tx), old: null },
  );
  if (!row) return { verdict: null, google: false, appleRef: ref };
  const owner = ownerOf(row);
  const hash = await sha256Hex(`apple:${ref}`);
  // A later signed transaction is already kept (a refund notice, then a phone's older copy): the kept state stands.
  if (row.newer === true && row.state !== 'active') {
    const kept = (['pending', 'ended', 'refunded'] as const).find((x) => x === row.state) ?? 'ended';
    return { verdict: { ...verdict, owned: null, known: false, state: kept }, google: true, owner, appleRef: ref, hash };
  }
  return { verdict, google: true, owner, appleRef: ref, hash, keptCounts: row.newer === true && row.runs === true && !verdict.owned };
}

/** A phone's Apple row: Apple's signed transaction checked here; with the API key, Apple's latest word wins. */
async function checkApple(admin: Admin, jws: string, user: string | null): Promise<CheckedApple> {
  const v = await verifyAppleJws(jws, { nowMs: Date.now() });
  if (!v.ok) {
    console.log('[plus-check] apple transaction refused', v.reason);
    return { verdict: null, google: true }; // like a made-up Google token: owns nothing
  }
  let signed: AppleSigned = { jws, tx: v.payload, renewal: null };
  let verdict = appleVerdict(signed.tx, Date.now());
  const ref = appleRef(signed.tx);
  if (!verdict) return { verdict: null, google: true, appleRef: ref }; // not ours (another app, not Plus, Xcode's test store)
  const k = readAppleKey();
  if (k && ref) {
    const latest = await appleLatest(k, ref, verdict.test, verdict.owned === 'lifetime' || appleOption(signed.tx.productId) === 'lifetime');
    if (latest.got) {
      const lv = appleVerdict(latest.got.tx, Date.now(), latest.got.renewal);
      if (lv) {
        signed = latest.got;
        verdict = lv;
      }
    }
    // Apple not reached: the phone's own Apple-signed transaction still counts (it is Apple's word, only older).
  }
  return saveApple(admin, signed, verdict, user);
}

/** A kept Apple row asked about again: Apple's latest word with the key; without it, the kept signed transaction. */
async function recheckApple(admin: Admin, r: AccountRow, user: string | null): Promise<Checked> {
  const k = readAppleKey();
  const ref = r.store_ref && APPLE_REF_RE.test(r.store_ref) ? r.store_ref : null;
  if (k && ref) {
    const latest = await appleLatest(k, ref, r.test, r.kind === 'lifetime');
    if (!latest.apple) return { verdict: null, google: false };
    if (!latest.got) return { verdict: null, google: true };
    const lv = appleVerdict(latest.got.tx, Date.now(), latest.got.renewal);
    return lv ? saveApple(admin, latest.got, lv, user) : { verdict: null, google: true };
  }
  // Without the key the kept row knows more than its own transaction: a notice may have brought Apple's extra days.
  const stillPaid = rowVerdict(r);
  if (stillPaid) return { verdict: stillPaid, google: true };
  const v = await verifyAppleJws(r.token, { nowMs: Date.now() });
  if (!v.ok) return { verdict: null, google: false }; // could not re-read it: the kept row keeps counting while paid up
  const verdict = appleVerdict(v.payload, Date.now());
  return verdict ? saveApple(admin, { jws: r.token, tx: v.payload, renewal: null }, verdict, user) : { verdict: null, google: true };
}

/** App Store Server Notifications V2: verified by ./apple.ts, then kept (the account stays whoever checked it first). */
async function appleNotice(req: Request, url: string, key: string): Promise<Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    console.error('[plus-check] apple notice refused: not JSON');
    return answer({ error: 'BAD_REQUEST' }, 400);
  }
  const n = await readAppleNotice(body, { nowMs: Date.now() });
  if (n.status !== 200) {
    console.error('[plus-check] apple notice refused:', n.reason ?? 'unverified');
    return answer({ error: 'BAD_REQUEST' }, 400);
  }
  if (!url || !key) {
    console.error('[plus-check] apple notice not kept: no server key');
    return answer({ error: 'NOT_READY' }, 503); // Apple retries
  }
  if (n.verdict && n.transaction && n.verdict.state !== 'unknown') {
    const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    // The notice's own signed transaction is what is kept (it is Apple's word, checked above).
    if (n.transactionJws) {
      const c = await saveApple(admin, { jws: n.transactionJws, tx: n.transaction, renewal: n.renewal ?? null }, n.verdict, null);
      // R-870: our database is away: Apple sends the notice again. A transaction that can never be kept is not asked again.
      if (!c.google && c.appleRef && n.transactionJws.length <= APPLE_JWS_MAX) return answer({ error: 'NOT_READY' }, 503);
    }
  }
  console.log('[plus-check] apple notice', n.type ?? '?', n.subtype ?? '', '->', n.verdict ? n.verdict.state : 'nothing to keep');
  return answer({ ok: true });
}

// ------------------------------------------------------------------ the door
Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return answer({ error: 'METHOD' }, 405);

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const door = new URL(req.url).searchParams;

  // R-870: a real-time notice from Google Play (through Pub/Sub).
  if (door.has('google')) return googleNotice(req, url, key);

  // R-899: App Store Server Notifications V2 (the address set in App Store Connect carries ?apple=).
  if (door.has('apple')) return appleNotice(req, url, key);

  // A phone asking.
  let asks: StoreAsk[];
  let unread: boolean;
  try {
    const b = (await req.json()) as { tokens?: unknown };
    asks = readStoreAsks(b?.tokens);
    unread = unreadAsks(b?.tokens, asks);
  } catch {
    return answer({ error: 'BAD_REQUEST' }, 400);
  }

  // Readiness per store: no Google key never blocks Apple. With no Apple row asked, Google's rules are unchanged.
  const sa = readServiceAccount();
  const keys = { googleKey: !!sa, serverKey: !!(url && key) };
  const askedApple = asks.some((a) => a.store === 'apple');
  if (!storeReady(askedApple ? 'apple' : 'play', keys)) {
    console.log('[plus-check] not ready (no Play key or no server key)');
    return answer({ error: 'NOT_READY' });
  }
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const user = await signedInUser(admin, req);

  // R-870: how often this account asks, and its own code. A limit that cannot be read never stops a check.
  let tag: string | null = null;
  if (user) {
    const { data, error } = await admin.rpc('plus_check_start', { p_user: user });
    if (error) console.error('[plus-check] the limit was not read', error.code ?? 'error');
    const start = (data ?? null) as { allowed?: unknown; tag?: unknown } | null;
    if (!error && start?.allowed === false) {
      console.log('[plus-check] busy: too many checks of one account this hour');
      return answer({ error: 'BUSY' });
    }
    if (typeof start?.tag === 'string') tag = start.tag;
  }

  const verdicts: (Verdict | null)[] = [];
  let googleTrouble = unread;
  let others: string | null = null; // a purchase that opens Plus, tied to another account
  const appleRefsChecked = new Set<string>();
  for (const a of asks) {
    let c: Checked;
    let keptRuns = false;
    if (a.store === 'apple') {
      const ca = await checkApple(admin, a.jws, user);
      if (ca.appleRef && !ca.keptCounts) appleRefsChecked.add(ca.appleRef);
      keptRuns = ca.keptCounts === true;
      if (keptRuns && !ca.owner) googleTrouble = true; // nobody's row that runs: the phone uses its store's own answer
      c = ca;
    } else if (sa && storeReady('play', keys)) {
      c = await checkOne(sa, admin, a, user);
    } else {
      c = { verdict: null, google: false }; // a Play row with no Google key: "could not ask"
    }
    if (!c.google || isUnclear(c.verdict)) googleTrouble = true;
    const whose = purchaseFor(c.owner ?? null, user);
    if (whose === 'unclear') googleTrouble = true;
    if (whose !== 'yours') console.log('[plus-check] a purchase tied to another account; it opens nothing here');
    if (whose === 'notYours' && (c.verdict?.owned || keptRuns)) others = (c.hash ?? '').slice(0, 8) || others;
    verdicts.push(whose === 'yours' ? c.verdict : null);
  }

  // A13: the account's own paid-up purchases, so Plus follows the member to any phone.
  let accountRows = 0;
  if (user) {
    const { data, error } = await admin.rpc('plus_account_best', { p_user: user });
    if (error) {
      console.error('[plus-check] account rows failed', error.code ?? 'error');
      googleTrouble = true; // treated like "could not ask": never answer "owns nothing" on a failed read
    }
    const rows = (Array.isArray(data) ? data : []) as AccountRow[];
    accountRows = rows.length;
    for (const r of rows) {
      const isApple = recheckStore(r) === 'apple';
      if (isApple ? appleRefsChecked.has(String(r.store_ref)) : asks.some((a) => a.store === 'play' && a.token === r.token)) continue; // checked just now
      if (!isApple && !TOKEN_RE.test(r.token)) continue;
      const checked = Date.parse(r.last_checked);
      const ended = r.kind === 'subscription' && !(r.expires_at && Date.parse(r.expires_at) > Date.now());
      const stale = !Number.isFinite(checked) || Date.now() - checked > RECHECK_MS || ended;
      if (!stale) {
        verdicts.push(rowVerdict(r));
        continue;
      }
      let c: Checked;
      if (isApple) {
        c = await recheckApple(admin, r, user); // an Apple row is re-checked through Apple, never Google
      } else if (sa) {
        const product = r.product && PRODUCT_RE.test(r.product) ? r.product : r.kind === 'lifetime' ? LIFETIME_PRODUCT : null;
        c = await checkOne(sa, admin, { kind: r.kind, product, token: r.token }, user);
      } else {
        c = { verdict: null, google: false }; // no Google key (only reachable when an Apple row was asked)
      }
      if (!c.google || isUnclear(c.verdict)) {
        googleTrouble = true;
        verdicts.push(ended ? null : rowVerdict(r)); // store away: a still-paid-up row keeps counting
      } else {
        verdicts.push(c.verdict);
      }
    }
  }

  // R-870: a payment of this account that waits on another phone: never sold a second time.
  const owns = verdicts.some((v) => v?.owned);
  let waiting = false;
  if (user && !owns && !googleTrouble) {
    const { data, error } = await admin.rpc('plus_account_waits', { p_user: user });
    if (error) {
      console.error('[plus-check] waiting payments not read', error.code ?? 'error');
      googleTrouble = true;
    }
    waiting = data === true;
  }

  console.log('[plus-check] checked', asks.length, 'phone +', accountRows, 'account ->', owns ? 'owned' : 'none', googleTrouble ? '(store trouble)' : '');
  return answer(plusAnswer({ verdicts, trouble: googleTrouble, others, waiting, tag, today: istDay(Date.now()) }));
});
