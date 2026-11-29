/**
 * F56 MettleUp Plus (R-461): buying through Google Play. TEST MODE until the owner says "payments live"
 * (MEMBER_PAYMENTS_LIVE, @forgeai/theme): until then no real purchase is ever started. A QA build uses a
 * stand-in store instead (the screen says no money is taken), so the cloud phone test can walk every step.
 *
 * Native: modules/forge-billing (Kotlin, Play Billing Library 8.0.0; Android only). On iPhone there is no
 * module yet (StoreKit, docs/ios/PARITY.yaml "member-plus-billing"): the store reads as "not available".
 * Products (Play Console): subscription `mettleup_plus` (base plans monthly, yearly) and one-time
 * `mettleup_plus_lifetime`.
 *
 * R-633 (No Gaps, Full lane; docs/designs/R-633.md): what this account owns is checked with OUR server too
 * (plusServer.ts -> Edge Function plus-check, which asks Google). The server's answer wins (it knows the plan,
 * the paid-up end and refunds); when it cannot answer, Google Play's own answer on the phone is kept (A4).
 * A purchase answer that is unclear (connection broke while paying) or "already owned" is checked again,
 * never shown as "failed, nothing charged" (FN-L5-phone-native-01). A waiting payment hides the Buy buttons (A10).
 */
import { MEMBER_PAYMENTS_LIVE, PLAY_PLUS_BASE_PLANS, PLAY_PLUS_LIFETIME, PLAY_PLUS_SUBSCRIPTION, PLUS_OPTIONS, planDay, type PlusOption } from '@forgeai/theme';

import { isQaPlanBuild, noteBought, noteServerDay, useMemberPlan } from './memberPlanStore';

/** 'owned' = this account already has Plus; 'checking' = the answer was not clear, the app is checking. */
export type BuyResult = 'bought' | 'owned' | 'checking' | 'cancelled' | 'pending' | 'failed' | 'unavailable' | 'notLive';

/** What the "already owned" check found: Plus, a payment still waiting, nothing, or no answer at all. */
export type OwnedCheck = 'owned' | 'pending' | 'none' | 'unknown';

interface NativeBilling {
  /** JSON {monthly?: "₹149.00", yearly?: ..., lifetime?: ...} or "" when Google Play is not reachable. */
  prices(sub: string, monthlyPlan: string, yearlyPlan: string, lifetime: string): Promise<string>;
  /** 'bought' | 'owned' | 'unclear' | 'cancelled' | 'pending' | 'failed' | 'unavailable'. */
  buy(option: string, sub: string, plan: string, lifetime: string): Promise<string>;
  /** R-633: JSON [{kind, product, token, state: "purchased" | "pending"}]; "" when Google Play could not be asked. */
  ownedTokens(sub: string, lifetime: string): Promise<string>;
  /** R-633: a late purchase answer (a slow payment approved later). */
  addListener?(event: 'onPurchase', cb: (e: { state?: string }) => void): { remove: () => void };
}

let mod: NativeBilling | null | undefined;
function N(): NativeBilling | null {
  if (mod !== undefined) return mod;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const core = require('expo-modules-core') as { requireOptionalNativeModule: (n: string) => unknown };
    mod = (core.requireOptionalNativeModule('ForgeBilling') as NativeBilling | null) ?? null;
  } catch {
    mod = null;
  }
  return mod;
}

/** Which store this build talks to. */
export function storeKind(): 'play' | 'standIn' | 'none' {
  if (MEMBER_PAYMENTS_LIVE && N()) return 'play';
  if (isQaPlanBuild()) return 'standIn';
  return 'none';
}

const isOption = (v: unknown): v is PlusOption => (PLUS_OPTIONS as readonly unknown[]).includes(v);

/** The phone's own "already owned" check never waits longer than this (A5); then the buttons show. */
export const OWNED_LIMIT_MS = 8_000;

// ------------------------------------------------------------------ pure answers (r633-billing.test.ts)

/**
 * The best of what an account owns: for life beats a subscription. Play does not say which base plan a
 * subscription is on, so the option this phone bought is kept (monthly when it never knew). PURE.
 */
export function bestOwned(list: readonly unknown[], had: PlusOption | null): PlusOption | null {
  if (list.includes('lifetime')) return 'lifetime';
  if (list.includes('subscription')) return had === 'monthly' || had === 'yearly' ? had : 'monthly';
  return null;
}

/**
 * A purchase answer from the native module, once the app has checked again (`ownsNow`: the check found Plus).
 * "owned" never trusts the option tapped (the plan owned may be another); "unclear" means money may have moved,
 * so it is never "failed": it is "bought" when the check found it, else "checking". PURE.
 */
export function buyOutcome(raw: string, ownsNow: boolean): BuyResult {
  if (raw === 'owned') return ownsNow ? 'owned' : 'checking';
  if (raw === 'unclear') return ownsNow ? 'bought' : 'checking';
  if (raw === 'bought' || raw === 'cancelled' || raw === 'pending' || raw === 'unavailable') return raw;
  return 'failed';
}

export interface PlayToken {
  kind: 'subscription' | 'lifetime';
  product: string;
  token: string;
  state: 'purchased' | 'pending';
}

export interface PlayOwned {
  tokens: PlayToken[];
  /** The kinds Google Play says are paid for now. */
  purchased: ('subscription' | 'lifetime')[];
  /** A payment is still waiting (slow UPI, cash at a shop). */
  pending: boolean;
}

/** Google Play's answer on the phone (ownedTokens). "" or anything unreadable is NO answer (null), never "owns nothing". PURE. */
export function playOwned(raw: string): PlayOwned | null {
  if (!raw) return null;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!Array.isArray(v)) return null;
  const tokens: PlayToken[] = [];
  for (const r of v as unknown[]) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    if (o.kind !== 'subscription' && o.kind !== 'lifetime') continue;
    if (typeof o.token !== 'string' || !o.token || o.token.length > 4096) continue;
    if (typeof o.product !== 'string' || !o.product || o.product.length > 200) continue;
    if (o.state !== 'purchased' && o.state !== 'pending') continue;
    tokens.push({ kind: o.kind, product: o.product, token: o.token, state: o.state });
  }
  const purchased = [...new Set(tokens.filter((t) => t.state === 'purchased').map((t) => t.kind))];
  return { tokens, purchased, pending: tokens.some((t) => t.state === 'pending') };
}

export interface ServerOwned {
  option: PlusOption;
  known: boolean;
  until: string | null;
  today: string | null;
}

/**
 * plus-check's answer: the plan owned (with whether its type is known and its paid-up end), 'none' for "owns
 * nothing", or null when the server gave no usable answer (NOT_READY, UNCLEAR, an error, an odd plan). PURE.
 */
export function serverOwned(a: unknown): ServerOwned | 'none' | null {
  if (!a || typeof a !== 'object') return null;
  const o = a as Record<string, unknown>;
  if (o.ok !== true) return null;
  if (o.owned === null || o.owned === undefined) return 'none';
  if (!isOption(o.owned)) return null;
  return { option: o.owned, known: o.known === true, until: planDay(o.until), today: planDay(o.today) };
}

/** The server's India day in its answer (also when it owns nothing), or null. PURE. */
export function serverDayOf(a: unknown): string | null {
  return a && typeof a === 'object' && (a as { ok?: unknown }).ok === true ? planDay((a as { today?: unknown }).today) : null;
}

/**
 * A2: a kept "bought" record the server checked for one account counts only while that account is signed in.
 * A record from Google Play on this phone (`by` null) belongs to this phone's Google account. PURE.
 */
export function boughtBelongsTo(b: { by: string | null }, userId: string | null): boolean {
  return b.by == null || b.by === userId;
}

/** A promise that gives `fallback` when it has not answered in `ms` (A5: no check ever hangs the page). */
export function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const t = setTimeout(() => resolve(fallback), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      () => {
        clearTimeout(t);
        resolve(fallback);
      },
    );
  });
}

// ------------------------------------------------------------------ talking to Google Play and our server

/** Google Play's own price words per option ({} when not known: the screen shows ours). */
export async function playPrices(): Promise<Partial<Record<PlusOption, string>>> {
  const n = storeKind() === 'play' ? N() : null;
  if (!n) return {};
  try {
    const raw = await n.prices(PLAY_PLUS_SUBSCRIPTION, PLAY_PLUS_BASE_PLANS.monthly, PLAY_PLUS_BASE_PLANS.yearly, PLAY_PLUS_LIFETIME);
    const v: unknown = raw ? JSON.parse(raw) : {};
    const out: Partial<Record<PlusOption, string>> = {};
    if (v && typeof v === 'object') {
      for (const [k, p] of Object.entries(v as Record<string, unknown>)) if (isOption(k) && typeof p === 'string' && p) out[k] = p.slice(0, 20);
    }
    return out;
  } catch (e) {
    console.warn('[plan] Google Play prices not read', e);
    return {};
  }
}

async function readPlay(n: NativeBilling | null): Promise<PlayOwned | null> {
  if (!n) return null;
  try {
    const raw = await withTimeout(n.ownedTokens(PLAY_PLUS_SUBSCRIPTION, PLAY_PLUS_LIFETIME), OWNED_LIMIT_MS, '');
    const p = playOwned(raw);
    if (!p) console.warn('[plan] Google Play purchases not read (no answer in time, or not reachable)');
    return p;
  } catch (e) {
    console.warn('[plan] Google Play purchases not read', e);
    return null;
  }
}

/**
 * G5 review: every purchase moves this on. A check that started before a purchase read Google Play before it, so
 * it keeps nothing and answers "unknown" (it never clears the Plus just paid for); a fresh check follows.
 */
let purchaseGen = 0;

async function runCheck(): Promise<OwnedCheck> {
  const gen = purchaseGen;
  const kind = storeKind();
  if (kind === 'standIn') return useMemberPlan.getState().bought ? 'owned' : 'none';
  if (!MEMBER_PAYMENTS_LIVE) return 'unknown';
  // iPhone (no module yet) still asks the server: a purchase on the account counts on any phone (A13).
  const play = await readPlay(kind === 'play' ? N() : null);

  let server: ServerOwned | 'none' | null = null;
  let userId: string | null | undefined;
  try {
    const s = await import('./plusServer');
    userId = await s.currentUserId();
    if (gen !== purchaseGen) return 'unknown';
    // A2: a record checked for another account (or for an account now signed out) no longer counts.
    const had = useMemberPlan.getState().bought;
    if (had && userId !== undefined && !boughtBelongsTo(had, userId)) {
      console.log('[plan] the kept Plus record belongs to another sign-in; checking again');
      noteBought(null);
    }
    const tokens = (play?.tokens ?? []).map(({ kind: k, product, token }) => ({ kind: k, product, token }));
    if (tokens.length > 0 || userId) {
      const a = await s.askPlusCheck(tokens);
      noteServerDay(serverDayOf(a));
      server = serverOwned(a);
      // G5 review: a sign-out or another sign-in while the server answered: this answer is not for them.
      const after = await s.currentUserId();
      if (after !== undefined && userId !== undefined && after !== userId) {
        console.log('[plan] the sign-in changed during the Plus check; its answer is dropped');
        return 'unknown';
      }
    }
  } catch (e) {
    console.warn('[plan] the Plus server check failed', e);
  }
  if (gen !== purchaseGen) return 'unknown';

  if (server && server !== 'none') {
    noteBought(server.option, { known: server.known, until: server.until, by: userId ?? null });
    return 'owned';
  }
  if (server === 'none') {
    noteBought(null);
    return play?.pending ? 'pending' : 'none';
  }
  // The server gave no answer: Google Play's own answer on the phone counts (A4).
  if (play) {
    const had = useMemberPlan.getState().bought;
    const best = bestOwned(play.purchased, had?.option ?? null);
    if (best) {
      noteBought(best, { known: best === 'lifetime' || (had?.option === best && had.known), until: null, by: null });
      return 'owned';
    }
    // Nothing on this Google account, but a record the server checked for THIS account (bought on another phone,
    // A13) is kept until its own bound runs out: a server that is away never locks a paying member.
    if (had && had.by != null && had.by === userId) return 'owned';
    noteBought(null);
    return play.pending ? 'pending' : 'none';
  }
  return 'unknown'; // nobody answered: keep what we knew (bounded by its paid-up end or check day)
}

let inFlight: Promise<OwnedCheck> | null = null;
/**
 * What this account owns now, asked once at a time. Keeps the answer. Never throws.
 * `fresh`: a check already running started too early (before a purchase or a late Google Play answer): wait for it,
 * then ask again.
 */
export function checkOwned(fresh = false): Promise<OwnedCheck> {
  if (inFlight && fresh) return inFlight.then(() => checkOwned());
  if (!inFlight) {
    inFlight = runCheck()
      .catch((e: unknown) => {
        console.warn('[plan] the Plus check failed', e);
        return 'unknown' as const;
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

/** Ask Google Play (and our server) what this account owns and keep it. True when anyone answered. */
export async function refreshOwned(): Promise<boolean> {
  return (await checkOwned()) !== 'unknown';
}

/** R-633: a late purchase answer from Google Play (planSync.ts listens). Returns the way to stop listening. */
export function onLatePurchase(cb: (state: string) => void): (() => void) | null {
  const n = storeKind() === 'play' ? N() : null;
  if (!n?.addListener) return null;
  try {
    const sub = n.addListener('onPurchase', (e) => cb(typeof e?.state === 'string' ? e.state : 'other'));
    return () => sub.remove();
  } catch (e) {
    console.warn('[plan] late purchase answers not followed', e);
    return null;
  }
}

/**
 * Buy one option. The stand-in store (QA builds) asks first, then keeps it, with no money. Never throws.
 * `askStandIn` shows the test-build question and answers it (the screen's own pop-up).
 */
export async function buy(option: PlusOption, askStandIn: () => Promise<boolean>): Promise<BuyResult> {
  const kind = storeKind();
  if (kind === 'standIn') {
    if (!(await askStandIn())) return 'cancelled';
    noteBought(option);
    return 'bought';
  }
  if (kind === 'none') return MEMBER_PAYMENTS_LIVE ? 'unavailable' : 'notLive';
  const n = N();
  if (!n) return 'unavailable';
  let r: string;
  try {
    const plan = option === 'lifetime' ? '' : PLAY_PLUS_BASE_PLANS[option];
    r = await n.buy(option, PLAY_PLUS_SUBSCRIPTION, plan, PLAY_PLUS_LIFETIME);
  } catch (e) {
    // The call itself broke: money may have moved, so check again like an unclear answer.
    console.warn('[plan] Google Play purchase did not answer', e);
    r = 'unclear';
  }
  if (r === 'bought' || r === 'owned' || r === 'unclear' || r === 'pending') purchaseGen += 1;
  if (r === 'bought') {
    noteBought(option, { known: true });
    void checkOwned(true); // the server learns the purchase and ties it to the account
    return 'bought';
  }
  if (r === 'owned' || r === 'unclear') {
    const c = await checkOwned(true);
    return buyOutcome(r, c === 'owned');
  }
  if (r === 'pending') void checkOwned(true);
  return buyOutcome(r, false);
}

/** "I already paid": ask Google Play (and our server) again. The stand-in store has nothing to find. */
export async function restore(): Promise<'found' | 'none' | 'unavailable'> {
  if (storeKind() !== 'play') return 'none';
  const c = await checkOwned(true);
  if (c === 'unknown') return 'unavailable';
  return c === 'owned' ? 'found' : 'none';
}
