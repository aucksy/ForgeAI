/**
 * F56 MettleUp Plus (R-461): buying through Google Play. TEST MODE until the owner says "payments live"
 * (MEMBER_PAYMENTS_LIVE, @forgeai/theme): until then no real purchase is ever started. A QA build uses a
 * stand-in store instead (the screen says no money is taken), so the cloud phone test can walk every step.
 *
 * Native: modules/forge-billing (Kotlin, Play Billing Library 8.0.0, Android; R-899: Swift, StoreKit 2, iPhone),
 * the SAME native module name 'ForgeBilling' and the SAME function names on both phones.
 * R-899: on iPhone the store is Apple ('apple'), only while IPHONE_PAYMENTS_LIVE (or the simulator test build) is
 * on (planOnThisPhone); MEMBER_PAYMENTS_LIVE is never read there. No price of our own is ever shown on iPhone
 * (shownPrices): no Apple price = no buy button.
 * Products (Play Console): subscription `mettleup_plus` (base plans monthly, yearly) and one-time
 * `mettleup_plus_lifetime`.
 *
 * R-633 (No Gaps, Full lane; docs/designs/R-633.md): what this account owns is checked with OUR server too
 * (plusServer.ts -> Edge Function plus-check, which asks Google). The server's answer wins (it knows the plan,
 * the paid-up end and refunds); when it cannot answer, Google Play's own answer on the phone is kept (A4).
 * A purchase answer that is unclear (connection broke while paying) or "already owned" is checked again,
 * never shown as "failed, nothing charged" (FN-L5-phone-native-01). A waiting payment hides the Buy buttons (A10).
 */
import {
  APPLE_PLUS_PRODUCTS,
  MEMBER_PAYMENTS_LIVE,
  MEMBER_PLAN_GATE_ON,
  PLAY_PLUS_BASE_PLANS,
  PLAY_PLUS_LIFETIME,
  PLAY_PLUS_SUBSCRIPTION,
  PLUS_OPTIONS,
  PLUS_PRICES,
  planDay,
  planOnThisPhone,
  type PlusOption,
} from '@forgeai/theme';

import { onIphone } from '@/lib/onIphone';

import { iphonePaymentsLiveHere } from './memberPlan';
import { isQaPlanBuild, noteBought, noteServerDay, useMemberPlan } from './memberPlanStore';

/** 'owned' = this account already has Plus; 'checking' = the answer was not clear, the app is checking. */
export type BuyResult = 'bought' | 'owned' | 'checking' | 'cancelled' | 'pending' | 'failed' | 'unavailable' | 'notLive';

/** What the "already owned" check found: Plus, a payment still waiting, nothing, or no answer at all. */
export type OwnedCheck = 'owned' | 'pending' | 'none' | 'unknown';

/**
 * The native module. R-899 iPhone (StoreKit 2) takes the same calls with Apple's product ids:
 *  - prices('', mettleup_plus_monthly, mettleup_plus_yearly, mettleup_plus_lifetime) -> the same JSON (Apple's
 *    displayPrice per option), "" when the App Store is not reachable;
 *  - buy(option, '', <the option's product id, '' for lifetime>, mettleup_plus_lifetime) -> the same answers;
 *    'pending' = Ask to Buy (a parent must approve);
 *  - ownedTokens('', mettleup_plus_lifetime) -> JSON [{kind, product, token}] where token = the verified signed
 *    transaction (JWS, several thousand characters); only transactions StoreKit marks verified;
 *  - onPurchase from Transaction.updates; finish(token) once the server or the phone recorded it;
 *    restore() = AppStore.sync().
 */
interface NativeBilling {
  /** JSON {monthly?: "₹149.00", yearly?: ..., lifetime?: ...} or "" when Google Play is not reachable. */
  prices(sub: string, monthlyPlan: string, yearlyPlan: string, lifetime: string): Promise<string>;
  /** 'bought' | 'owned' | 'unclear' | 'cancelled' | 'pending' | 'failed' | 'unavailable'. */
  buy(option: string, sub: string, plan: string, lifetime: string): Promise<string>;
  /** R-633: JSON [{kind, product, token, state: "purchased" | "pending"}]; "" when Google Play could not be asked. */
  ownedTokens(sub: string, lifetime: string): Promise<string>;
  /** R-633: a late purchase answer (a slow payment approved later). */
  addListener?(event: 'onPurchase', cb: (e: { state?: string }) => void): { remove: () => void };
  /** R-899 (iPhone): mark a transaction done once it is recorded, so StoreKit does not replay it at every launch. */
  finish?(transactionId: string): Promise<unknown>;
  /** R-899 (iPhone): "Restore purchases" asks Apple again (AppStore.sync). */
  restore?(): Promise<unknown>;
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

/**
 * R-899: may this phone sell Plus now (the one family check)? Android: MEMBER_PAYMENTS_LIVE, as before. iPhone:
 * only the iPhone switch (planOnThisPhone's split; Apple prices are waited for on the page).
 */
export function buyingLiveHere(): boolean {
  if (!onIphone()) return MEMBER_PAYMENTS_LIVE;
  return planOnThisPhone('ios', MEMBER_PLAN_GATE_ON, MEMBER_PAYMENTS_LIVE, iphonePaymentsLiveHere(), true).split;
}

/** Which store this build talks to. R-899: 'apple' on iPhone; never 'play' there. */
export function storeKind(): 'play' | 'apple' | 'standIn' | 'none' {
  if (onIphone()) {
    if (buyingLiveHere() && N()) return 'apple';
  } else if (MEMBER_PAYMENTS_LIVE && N()) return 'play';
  if (isQaPlanBuild()) return 'standIn';
  return 'none';
}

const isStore = (k: string): k is 'play' | 'apple' => k === 'play' || k === 'apple';

/**
 * R-899: the price words the buy buttons show, or null = no buttons. Google Play: its own price per option, else
 * our approved one (as before). Apple: only when Apple gave all three (never a made-up price next to a real one,
 * never our own number). PURE.
 */
export function shownPrices(
  store: 'apple' | 'play',
  storePrices: Partial<Record<PlusOption, string>>,
): Record<PlusOption, string> | null {
  if (store === 'apple') {
    if (!PLUS_OPTIONS.every((o) => typeof storePrices[o] === 'string' && storePrices[o])) return null;
    return { monthly: storePrices.monthly as string, yearly: storePrices.yearly as string, lifetime: storePrices.lifetime as string };
  }
  const own = (o: PlusOption): string => `₹${PLUS_PRICES[o].toLocaleString('en-IN')}`;
  return {
    monthly: storePrices.monthly || own('monthly'),
    yearly: storePrices.yearly || own('yearly'),
    lifetime: storePrices.lifetime || own('lifetime'),
  };
}

/** R-899: the Apple product id for one option ('' = lifetime goes in the last argument, as on Android). */
function appleProduct(option: PlusOption): string {
  return option === 'lifetime' ? '' : APPLE_PLUS_PRODUCTS[option];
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
  /** R-899 (iPhone only): StoreKit's transaction number, used to finish it. Never sent to the server. */
  transactionId?: string;
}

export interface PlayOwned {
  tokens: PlayToken[];
  /** The kinds Google Play says are paid for now. */
  purchased: ('subscription' | 'lifetime')[];
  /** A payment is still waiting (slow UPI, cash at a shop). */
  pending: boolean;
}

/** R-899: Apple's signed transaction (JWS) is several thousand characters; the server takes up to 16,000. */
export const APPLE_TOKEN_MAX = 16_000;

/**
 * Google Play's answer on the phone (ownedTokens). "" or anything unreadable is NO answer (null), never "owns nothing".
 * R-899 `store` 'apple': the same rows from StoreKit (verified transactions only, so no state = purchased; a JWS up
 * to APPLE_TOKEN_MAX characters). PURE.
 */
export function playOwned(raw: string, store: 'play' | 'apple' = 'play'): PlayOwned | null {
  const apple = store === 'apple';
  const max = apple ? APPLE_TOKEN_MAX : 4096;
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
    if (typeof o.token !== 'string' || !o.token || o.token.length > max) continue;
    if (typeof o.product !== 'string' || !o.product || o.product.length > 200) continue;
    const state = apple && o.state === undefined ? 'purchased' : o.state;
    if (state !== 'purchased' && state !== 'pending') continue;
    // R-899 G5: keep Apple's transaction number (digits only) so finish() can name the transaction.
    const tid = apple && typeof o.transactionId === 'string' && /^\d{1,20}$/.test(o.transactionId) ? o.transactionId : null;
    tokens.push({ kind: o.kind, product: o.product, token: o.token, state, ...(tid ? { transactionId: tid } : {}) });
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

/**
 * R-1132 (F462): a record the server confirmed for an account stays when the sign-in could not be told (`userId`
 * undefined): the store or the server finding nothing then says nothing about that account. A record of this phone's
 * own store (`by` null) and a phone that is really signed out (`userId` null) are not kept by this. PURE.
 */
export function keepsUnknown(had: { by: string | null } | null, userId: string | null | undefined): boolean {
  return had != null && had.by != null && userId === undefined;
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

/**
 * The store's own price words per option ({} when not known: Google Play's screen then shows ours; R-899 Apple's
 * screen shows no button, see shownPrices).
 */
export async function playPrices(): Promise<Partial<Record<PlusOption, string>>> {
  const kind = storeKind();
  const n = isStore(kind) ? N() : null;
  if (!n) return {};
  try {
    const raw =
      kind === 'apple'
        ? await n.prices('', APPLE_PLUS_PRODUCTS.monthly, APPLE_PLUS_PRODUCTS.yearly, APPLE_PLUS_PRODUCTS.lifetime)
        : await n.prices(PLAY_PLUS_SUBSCRIPTION, PLAY_PLUS_BASE_PLANS.monthly, PLAY_PLUS_BASE_PLANS.yearly, PLAY_PLUS_LIFETIME);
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

async function readPlay(n: NativeBilling | null, store: 'play' | 'apple' = 'play'): Promise<PlayOwned | null> {
  if (!n) return null;
  try {
    const ask = store === 'apple' ? n.ownedTokens('', APPLE_PLUS_PRODUCTS.lifetime) : n.ownedTokens(PLAY_PLUS_SUBSCRIPTION, PLAY_PLUS_LIFETIME);
    const raw = await withTimeout(ask, OWNED_LIMIT_MS, '');
    const p = playOwned(raw, store);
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

/** R-899: the best plan in StoreKit's verified transactions, read from Apple's product ids (null = none). PURE. */
export function appleOwned(tokens: readonly PlayToken[]): PlusOption | null {
  const bought = tokens.filter((t) => t.state === 'purchased').map((t) => t.product);
  if (bought.includes(APPLE_PLUS_PRODUCTS.lifetime)) return 'lifetime';
  if (bought.includes(APPLE_PLUS_PRODUCTS.yearly)) return 'yearly';
  if (bought.includes(APPLE_PLUS_PRODUCTS.monthly)) return 'monthly';
  return null;
}

/** R-899: finish each recorded Apple transaction (never throws, never waits). */
function finishApple(tokens: readonly PlayToken[]): void {
  const n = N();
  if (!n?.finish) return;
  for (const t of tokens) {
    if (t.state !== 'purchased' || !t.transactionId) continue;
    void n.finish(t.transactionId).catch((e: unknown) => console.warn('[plan] an Apple transaction was not finished', e));
  }
}

async function runCheck(): Promise<OwnedCheck> {
  const gen = purchaseGen;
  const kind = storeKind();
  if (kind === 'standIn') return useMemberPlan.getState().bought ? 'owned' : 'none';
  // R-899: iPhone reads only its own switch (planOnThisPhone), Android only MEMBER_PAYMENTS_LIVE.
  if (!buyingLiveHere()) return 'unknown';
  // A phone with no store module still asks the server: a purchase on the account counts on any phone (A13).
  const store: 'play' | 'apple' = kind === 'apple' ? 'apple' : 'play';
  const play = await readPlay(isStore(kind) ? N() : null, store);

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
    const tokens = (play?.tokens ?? []).map(({ kind: k, product, token }) => (store === 'apple' ? { store: 'apple' as const, kind: k, product, token } : { kind: k, product, token }));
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

  // R-899 (iPhone): once the server answered, or the phone keeps StoreKit's own answer below, each transaction is
  // finished, so StoreKit does not replay it at every launch.
  if (store === 'apple' && play && (server !== null || play.purchased.length > 0)) finishApple(play.tokens);

  if (server && server !== 'none') {
    noteBought(server.option, { known: server.known, until: server.until, by: userId ?? null, ...(store === 'apple' ? { store: 'apple' as const } : {}) });
    return 'owned';
  }
  if (server === 'none') {
    // R-1132 (F462): "owns nothing" was asked without knowing whose account it is.
    if (keepsUnknown(useMemberPlan.getState().bought, userId)) return 'unknown';
    noteBought(null);
    return play?.pending ? 'pending' : 'none';
  }
  // The server gave no answer: Google Play's own answer on the phone counts (A4).
  if (play) {
    const had = useMemberPlan.getState().bought;
    // R-899: Apple names the product, so the plan (month, year) is known from it, never guessed.
    const appleOption = store === 'apple' ? appleOwned(play.tokens) : null;
    if (appleOption) {
      noteBought(appleOption, { known: true, until: null, by: null });
      return 'owned';
    }
    const best = bestOwned(play.purchased, had?.option ?? null);
    if (best) {
      noteBought(best, { known: best === 'lifetime' || (had?.option === best && had.known), until: null, by: null });
      return 'owned';
    }
    // Nothing on this Google account, but a record the server checked for THIS account (bought on another phone,
    // A13) is kept until its own bound runs out: a server that is away never locks a paying member.
    if (had && had.by != null && had.by === userId) return 'owned';
    // R-1132 (F462): the same when the sign-in could not be told (it expired and the phone is offline).
    if (keepsUnknown(had, userId)) return 'unknown';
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
  // R-899: Apple's late answers too (Transaction.updates: Ask to Buy approved, a renewal, a refund).
  const n = isStore(storeKind()) ? N() : null;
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
  if (kind === 'none') return buyingLiveHere() ? 'unavailable' : 'notLive';
  const n = N();
  if (!n) return 'unavailable';
  let r: string;
  try {
    if (kind === 'apple') {
      r = await n.buy(option, '', appleProduct(option), APPLE_PLUS_PRODUCTS.lifetime);
    } else {
      const plan = option === 'lifetime' ? '' : PLAY_PLUS_BASE_PLANS[option];
      r = await n.buy(option, PLAY_PLUS_SUBSCRIPTION, plan, PLAY_PLUS_LIFETIME);
    }
  } catch (e) {
    // The call itself broke: money may have moved, so check again like an unclear answer.
    console.warn('[plan] store purchase did not answer', e);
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

/**
 * "I already paid" (Android) / "Restore purchases" (iPhone, R-899): ask the store (and our server) again. On iPhone
 * Apple is asked first (AppStore.sync; it may ask for the Apple ID password). The stand-in store has nothing to find.
 */
export async function restore(): Promise<'found' | 'none' | 'unavailable'> {
  const kind = storeKind();
  if (!isStore(kind)) return 'none';
  if (kind === 'apple') {
    try {
      await N()?.restore?.();
    } catch (e) {
      console.warn('[plan] Apple restore did not answer; checking what the phone has', e);
    }
  }
  const c = await checkOwned(true);
  if (c === 'unknown') return 'unavailable';
  return c === 'owned' ? 'found' : 'none';
}
