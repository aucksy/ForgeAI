// R-633 (No Gaps, Full lane): the server's verdict on what Google Play says about ONE purchase.
// PURE on purpose: no imports, no Deno APIs, no clock of its own, so the member app's vitest lane tests it
// (apps/mobile/test/plan/r633-verdict.test.ts) and the Edge Function (./index.ts) uses the very same rules.
//
// Google's answers (Android Publisher API v3):
//   purchases.subscriptionsv2.get -> SubscriptionPurchaseV2 (subscriptionState, acknowledgementState, lineItems[],
//                                    testPurchase, linkedPurchaseToken)
//   purchases.products.get        -> ProductPurchase (purchaseState 0 bought / 1 cancelled (refund) / 2 pending,
//                                    acknowledgementState 0 not yet / 1 done, purchaseType 0 = licence tester)
// Design: docs/designs/R-633.md (A9 refunds close at once, A17 a plan change names the purchase it replaces).

export type PlusOption = 'monthly' | 'yearly' | 'lifetime';
export type VerdictState = 'active' | 'pending' | 'ended' | 'refunded' | 'unknown';

export type Verdict = {
  /** What this purchase opens right now; null = nothing. */
  owned: PlusOption | null;
  /** The plan type is one we know (a promo base plan is owned as 'monthly' with known = false). */
  known: boolean;
  /** Paid-up end as an India day (YYYY-MM-DD); null for lifetime or when Google gave none. */
  until: string | null;
  state: VerdictState;
  /** Google still waits for our acknowledgement (it refunds after 3 days without one). */
  needsAck: boolean;
  /** A licence tester's purchase: gives Plus, never counted as money. */
  test: boolean;
  /** The older purchase token this one replaces (a plan change). */
  replaces: string | null;
  /** R-870: which store sold it (index.ts sets it), so the app names the right store when an account is deleted. */
  store?: 'google' | 'apple';
};

const IST_MS = 330 * 60 * 1000; // India is UTC+5:30 all year (no summer time)

/** The Play Console products of MettleUp Plus (packages/theme memberPlan.ts names the same ones). */
export const PLUS_SUBSCRIPTION = 'mettleup_plus';
export const PLUS_LIFETIME = 'mettleup_plus_lifetime';

/** G5 review: only MettleUp Plus's own products open Plus; any other product the app ever sells never does. */
export function isPlusProduct(kind: 'subscription' | 'lifetime', product: string | null): boolean {
  return kind === 'lifetime' ? product === PLUS_LIFETIME : product === PLUS_SUBSCRIPTION;
}

/**
 * G5 review: whose purchase this is. `owner` = the account the server tied it to (the first account that checked
 * it), `caller` = the account asking (null = a phone with no sign-in).
 *  - 'yours': nobody yet, or the caller.
 *  - 'notYours': another account's purchase: it opens nothing for the caller (one purchase, one account).
 *  - 'unclear': an account's purchase asked about with no sign-in: answered as "could not ask", so the phone keeps
 *    Google Play's own answer (as a phone with no account always does) and the server grants nothing.
 */
export function purchaseFor(owner: string | null, caller: string | null): 'yours' | 'notYours' | 'unclear' {
  if (!owner || owner === caller) return 'yours';
  return caller ? 'notYours' : 'unclear';
}

/** G5 review: Google's answer could not be read (a state we do not know): "could not ask", never "owns nothing". */
export function isUnclear(v: Verdict | null): boolean {
  return v !== null && v.state === 'unknown';
}

/** The India (Asia/Kolkata) day of a moment, as YYYY-MM-DD. */
export function istDay(ms: number): string {
  return new Date(ms + IST_MS).toISOString().slice(0, 10);
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

function unknownVerdict(test = false, replaces: string | null = null): Verdict {
  return { owned: null, known: false, until: null, state: 'unknown', needsAck: false, test, replaces };
}

type Line = { productId: string | null; expiryMs: number; basePlan: string | null };

/** The subscription's line items that carry a readable end; the latest end first. */
function lines(g: Record<string, unknown>): Line[] {
  const items = Array.isArray(g.lineItems) ? g.lineItems : [];
  const out: Line[] = [];
  for (const it of items) {
    if (!isObj(it)) continue;
    const expiryMs = typeof it.expiryTime === 'string' ? Date.parse(it.expiryTime) : NaN;
    if (!Number.isFinite(expiryMs)) continue;
    const offer = isObj(it.offerDetails) ? it.offerDetails : {};
    out.push({
      productId: typeof it.productId === 'string' ? it.productId : null,
      expiryMs,
      basePlan: typeof offer.basePlanId === 'string' ? offer.basePlanId : null,
    });
  }
  return out.sort((a, b) => b.expiryMs - a.expiryMs);
}

/** The subscription's paid-up end as an ISO moment (for the server record), or null. */
export function subscriptionExpiry(g: unknown): string | null {
  if (!isObj(g)) return null;
  const l = lines(g)[0];
  return l ? new Date(l.expiryMs).toISOString() : null;
}

/** The subscription's product id and base plan as Google names them (for the record and the acknowledge call). */
export function subscriptionPlan(g: unknown): { productId: string | null; basePlan: string | null } {
  if (!isObj(g)) return { productId: null, basePlan: null };
  const l = lines(g)[0];
  if (l) return { productId: l.productId, basePlan: l.basePlan };
  // R-870: a plan whose first payment still waits has no end yet; its product is named all the same.
  const item = (Array.isArray(g.lineItems) ? g.lineItems : []).find((x) => isObj(x) && typeof x.productId === 'string') as Record<string, unknown> | undefined;
  const offer = isObj(item?.offerDetails) ? item.offerDetails : {};
  return { productId: (item?.productId as string | undefined) ?? null, basePlan: typeof offer.basePlanId === 'string' ? offer.basePlanId : null };
}

/** Google's subscriptionsv2 answer -> the verdict, judged at `nowMs` (the server's clock). */
export function subscriptionVerdict(g: unknown, nowMs: number): Verdict {
  if (!isObj(g)) return unknownVerdict();
  const test = isObj(g.testPurchase);
  const replaces = typeof g.linkedPurchaseToken === 'string' && g.linkedPurchaseToken ? g.linkedPurchaseToken : null;
  const state = typeof g.subscriptionState === 'string' ? g.subscriptionState : '';
  const line = lines(g)[0];
  const until = line ? istDay(line.expiryMs) : null;
  const closed = (s: VerdictState): Verdict => ({ owned: null, known: false, until, state: s, needsAck: false, test, replaces });

  switch (state) {
    case 'SUBSCRIPTION_STATE_PENDING':
      return closed('pending');
    case 'SUBSCRIPTION_STATE_ON_HOLD':
    case 'SUBSCRIPTION_STATE_PAUSED':
    case 'SUBSCRIPTION_STATE_EXPIRED': // also where a refund with revoke lands
    case 'SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED':
      return closed('ended');
    case 'SUBSCRIPTION_STATE_ACTIVE':
    case 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD':
    case 'SUBSCRIPTION_STATE_CANCELED':
      break;
    default:
      return unknownVerdict(test, replaces);
  }
  // Owned only with a readable paid-up end: an answer without one is odd, never "owned".
  if (!line) return unknownVerdict(test, replaces);
  // Cancelled: still paid up until the end of the period, then closed.
  if (state === 'SUBSCRIPTION_STATE_CANCELED' && !(line.expiryMs > nowMs)) return closed('ended');
  const known = line.basePlan === 'monthly' || line.basePlan === 'yearly';
  return {
    owned: known ? (line.basePlan as 'monthly' | 'yearly') : 'monthly',
    known,
    until,
    state: 'active',
    needsAck: g.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_PENDING',
    test,
    replaces,
  };
}

/** Google's products.get answer (the one-time lifetime purchase) -> the verdict. */
export function productVerdict(g: unknown): Verdict {
  if (!isObj(g)) return unknownVerdict();
  const test = g.purchaseType === 0;
  const base = { known: false, until: null, needsAck: false, test, replaces: null };
  switch (g.purchaseState) {
    case 0:
      return { owned: 'lifetime', known: true, until: null, state: 'active', needsAck: g.acknowledgementState === 0, test, replaces: null };
    case 1: // cancelled = refunded or revoked: closed at once, also for lifetime (A9)
      return { ...base, owned: null, state: 'refunded' };
    case 2:
      return { ...base, owned: null, state: 'pending' };
    default:
      return unknownVerdict(test);
  }
}

/** The best owned verdict of several: lifetime beats a subscription, a later paid-up end beats an earlier one. */
export function bestVerdict(vs: readonly (Verdict | null | undefined)[]): Verdict | null {
  let best: Verdict | null = null;
  const rank = (v: Verdict) => (v.owned === 'lifetime' ? 2 : 1);
  for (const v of vs) {
    if (!v || v.owned === null) continue;
    if (!best) {
      best = v;
      continue;
    }
    if (rank(v) !== rank(best)) {
      if (rank(v) > rank(best)) best = v;
      continue;
    }
    if ((v.until ?? '') > (best.until ?? '')) best = v;
  }
  return best;
}

/**
 * R-870 (openspec/changes/plus-buying-safe, design D4): what the phone is told.
 *  - `trouble`: a store or our database gave no clear answer. With nothing owned that is "unclear", never "owns nothing".
 *  - `others`: a purchase that opens Plus is tied to another account (the first 8 letters of its token_hash), else null.
 *  - `tag`: the asking account's own code; the phone gives it to the store at a purchase (./buyer.ts).
 * The answer never holds an account id, a name, a number, a mail or a purchase token; `help` is for the MettleUp team.
 */
export function plusAnswer(o: {
  verdicts: readonly (Verdict | null | undefined)[];
  trouble: boolean;
  others: string | null;
  /** A payment of this account still waits (on any phone). */
  waiting?: boolean;
  tag: string | null;
  today: string;
}): Record<string, unknown> {
  const best = bestVerdict(o.verdicts);
  if (!best && o.trouble) return { error: 'UNCLEAR' }; // the phone keeps its store's own answer
  return {
    ok: true,
    owned: best?.owned ?? null,
    known: best?.known ?? false,
    until: best?.until ?? null,
    today: o.today,
    ...(o.tag ? { tag: o.tag } : {}),
    ...(best?.store ? { store: best.store } : {}),
    // Another purchase was not read or not kept: the phone does not confirm its new purchases yet.
    ...(o.trouble ? { trouble: true } : {}),
    ...(!best && !o.others && o.waiting ? { waiting: true } : {}),
    ...(!best && o.others ? { other: true, ...(o.tag ? { help: `${o.tag.slice(0, 8)}-${o.others}` } : {}) } : {}),
  };
}
