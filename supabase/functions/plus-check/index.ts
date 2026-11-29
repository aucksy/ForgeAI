// R-633 (No Gaps, Full lane; design note docs/designs/R-633.md, "G2 round 1" A1, A8, A9, A13, A17). Supabase Edge
// Function "plus-check", deployed with verify_jwt OFF (like phone-account): a member who is not signed in may still
// ask, and Google's own answer is the check. Nothing calls it until the owner says "payments live"
// (MEMBER_PAYMENTS_LIVE in @forgeai/theme stays false).
//
//   POST { tokens: [{ kind, product, token, state }] }
//     -> { ok: true, owned, known, until, today }   owned: 'monthly' | 'yearly' | 'lifetime' | null
//     |  { error: NOT_READY | UNCLEAR | BAD_REQUEST }
//   POST ?rtdn=<secret>  (Google Play's real-time notices through Pub/Sub)  ->  200 { ok: true } | 400 | 404
//
// 1. Each purchase token the phone sends (at most 5, each at most 400 characters; odd rows are left out) is checked
//    with Google Play (subscriptionsv2.get or products.get). The phone's own "state" is never trusted.
// 2. The verdict (./verdict.ts, the same pure rules the app's tests run) decides; a purchase Google still waits on is
//    acknowledged here (Google refunds it after 3 days otherwise); then plus_purchase_save (migration 0124) keeps it,
//    tied to the FIRST account that checks it (A1). An 'unknown' verdict is never saved.
// 3. A signed-in caller (optional bearer token = the member's own sign-in) also gets the account's own paid-up
//    purchases (plus_account_best, A13), so Plus works on any phone they sign in on; a row last checked over a day
//    ago, or whose paid-up end has passed, is asked of Google again first.
// 4. The answer names only the best option, its paid-up end (India day) and today's India day by the server's clock.
//    It never carries a purchase token, an account id or another account's data.
// A real-time notice (A8) is never believed: only its purchase token is used, and Google is asked again.
//
// Secrets (set by the owner at go-live, never in this repo): GOOGLE_PLAY_SA (the Play service account's JSON key),
// PLAY_PACKAGE (default com.mettleup.app), RTDN_SECRET (the ?rtdn= value in the Pub/Sub push address).
// No GOOGLE_PLAY_SA -> every check answers NOT_READY (status 200) and the app keeps Google Play's answer on the phone.
// Logs carry counts and outcomes only: never a purchase token, an account id or a key.
import { createClient } from 'jsr:@supabase/supabase-js@2';

import {
  bestVerdict,
  isPlusProduct,
  isUnclear,
  istDay,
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
const MAX_TOKENS = 5;
// Purchase tokens and product ids go into Google's web address, so only their own characters are let through.
const TOKEN_RE = /^[A-Za-z0-9._-]{1,400}$/;
const PRODUCT_RE = /^[a-z0-9_.]{1,100}$/;

type Kind = 'subscription' | 'lifetime';
type Ask = { kind: Kind; product: string | null; token: string };
/**
 * One token checked: google = false when Google could not be asked (network, keys, server trouble); owner = the
 * account the kept purchase is tied to (null = none yet, or not known).
 */
type Checked = { verdict: Verdict | null; google: boolean; owner?: string | null };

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
async function googleGet(sa: ServiceAccount, path: string): Promise<{ body: unknown; google: boolean }> {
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
    return { body: null, google: false };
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

  if (a.kind === 'subscription') {
    const g = await googleGet(sa, `purchases/subscriptionsv2/tokens/${tok}`);
    if (!g.google) return { verdict: null, google: false };
    if (g.body === null) return { verdict: null, google: true };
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
    if (!g.google) return { verdict: null, google: false };
    if (g.body === null) return { verdict: null, google: true };
    verdict = productVerdict(g.body);
    ackPath = `purchases/products/${encodeURIComponent(product)}/tokens/${tok}`;
  }

  if (verdict.state === 'unknown') return { verdict, google: true };
  let acknowledged = !verdict.needsAck;
  if (verdict.owned !== null && verdict.needsAck && ackPath) acknowledged = await googleAck(sa, ackPath);

  const { data: saved, error } = await admin.rpc('plus_purchase_save', {
    p_token: a.token,
    p_kind: a.kind,
    p_product: product,
    p_base_plan: basePlan,
    p_state: verdict.state,
    p_expires_at: expires,
    p_acknowledged: acknowledged,
    p_test: verdict.test,
    p_user: user,
    p_replaces: verdict.replaces && TOKEN_RE.test(verdict.replaces) ? verdict.replaces : null,
  });
  if (error) console.error('[plus-check] save failed', error.code ?? 'error');
  const owner = (saved as { user_id?: unknown } | null)?.user_id;
  return { verdict, google: true, owner: typeof owner === 'string' ? owner : null };
}

/** The verdict a kept, recently checked account row stands for (no Google call). */
function rowVerdict(r: AccountRow): Verdict | null {
  if (r.state !== 'active') return null;
  if (r.kind === 'lifetime') {
    return { owned: 'lifetime', known: true, until: null, state: 'active', needsAck: false, test: r.test, replaces: null };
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
};

function readAsks(raw: unknown): Ask[] {
  const rows = Array.isArray(raw) ? raw : [];
  const out: Ask[] = [];
  for (const row of rows) {
    if (out.length >= MAX_TOKENS) break;
    if (typeof row !== 'object' || row === null) continue;
    const r = row as Record<string, unknown>;
    if (r.kind !== 'subscription' && r.kind !== 'lifetime') continue;
    if (typeof r.token !== 'string' || !TOKEN_RE.test(r.token)) continue;
    const product = typeof r.product === 'string' && PRODUCT_RE.test(r.product) ? r.product : null;
    if (r.kind === 'lifetime' && !product) continue;
    if (out.some((o) => o.token === r.token)) continue;
    out.push({ kind: r.kind, product, token: r.token });
  }
  return out;
}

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
function sameSecret(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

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

async function handleNotice(sa: ServiceAccount | null, admin: Admin, a: Ask): Promise<void> {
  if (!sa) return;
  let ask = a;
  if (ask.kind === 'lifetime' && !ask.product) {
    const { data } = await admin.from('plus_purchases').select('product').eq('token_hash', await sha256Hex(ask.token)).maybeSingle();
    const kept = (data as { product?: unknown } | null)?.product;
    ask = { ...ask, product: typeof kept === 'string' && PRODUCT_RE.test(kept) ? kept : LIFETIME_PRODUCT };
  }
  const c = await checkOne(sa, admin, ask, null); // p_user null: the account stays whoever checked it first
  console.log('[plus-check] notice', ask.kind, c.google ? (c.verdict?.state ?? 'no purchase') : 'google not reached');
}

// ------------------------------------------------------------------ the door
Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return answer({ error: 'METHOD' }, 405);

  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const rtdn = new URL(req.url).searchParams.get('rtdn');

  // A real-time notice from Google Play (through Pub/Sub). Wrong or missing secret: as if this address did not exist.
  if (rtdn !== null) {
    const secret = Deno.env.get('RTDN_SECRET') ?? '';
    if (!secret || !sameSecret(rtdn, secret)) return new Response('not found', { status: 404, headers: CORS });
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return answer({ error: 'BAD_REQUEST' }, 400);
    }
    const ask = readNotice(body);
    if (ask === null) return answer({ error: 'BAD_REQUEST' }, 400);
    if (ask === 'none' || !url || !key) return answer({ ok: true });
    const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const work = handleNotice(readServiceAccount(), admin, ask).catch((e) =>
      console.error('[plus-check] notice failed', e instanceof Error ? e.name : 'error')
    );
    // Answer Pub/Sub at once; the check finishes in the background where the runtime allows it.
    const rt = (globalThis as { EdgeRuntime?: { waitUntil(p: Promise<unknown>): void } }).EdgeRuntime;
    if (rt?.waitUntil) rt.waitUntil(work);
    else await work;
    return answer({ ok: true });
  }

  // A phone asking.
  let asks: Ask[];
  try {
    const b = (await req.json()) as { tokens?: unknown };
    asks = readAsks(b?.tokens);
  } catch {
    return answer({ error: 'BAD_REQUEST' }, 400);
  }

  const sa = readServiceAccount();
  if (!sa || !url || !key) {
    console.log('[plus-check] not ready (no Play key or no server key)');
    return answer({ error: 'NOT_READY' });
  }
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const user = await signedInUser(admin, req);

  const verdicts: (Verdict | null)[] = [];
  let googleTrouble = false;
  for (const a of asks) {
    const c = await checkOne(sa, admin, a, user);
    if (!c.google || isUnclear(c.verdict)) googleTrouble = true;
    const whose = purchaseFor(c.owner ?? null, user);
    if (whose === 'unclear') googleTrouble = true;
    if (whose !== 'yours') console.log('[plus-check] a purchase tied to another account; it opens nothing here');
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
      if (asks.some((a) => a.token === r.token)) continue; // checked with Google just now
      if (!TOKEN_RE.test(r.token)) continue;
      const checked = Date.parse(r.last_checked);
      const ended = r.kind === 'subscription' && !(r.expires_at && Date.parse(r.expires_at) > Date.now());
      const stale = !Number.isFinite(checked) || Date.now() - checked > RECHECK_MS || ended;
      if (!stale) {
        verdicts.push(rowVerdict(r));
        continue;
      }
      const product = r.product && PRODUCT_RE.test(r.product) ? r.product : r.kind === 'lifetime' ? LIFETIME_PRODUCT : null;
      const c = await checkOne(sa, admin, { kind: r.kind, product, token: r.token }, user);
      if (!c.google || isUnclear(c.verdict)) {
        googleTrouble = true;
        verdicts.push(ended ? null : rowVerdict(r)); // Google away: a still-paid-up row keeps counting
      } else {
        verdicts.push(c.verdict);
      }
    }
  }

  const best = bestVerdict(verdicts);
  console.log('[plus-check] checked', asks.length, 'phone +', accountRows, 'account ->', best?.owned ?? 'none', googleTrouble ? '(google trouble)' : '');
  if (!best && googleTrouble) return answer({ error: 'UNCLEAR' }); // the phone keeps Google Play's own answer
  return answer({
    ok: true,
    owned: best?.owned ?? null,
    known: best?.known ?? false,
    until: best?.until ?? null,
    today: istDay(Date.now()),
  });
});
