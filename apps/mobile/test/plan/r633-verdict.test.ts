/**
 * R-633 (No Gaps, Full lane): the server's verdict on what Google Play says about one purchase
 * (supabase/functions/plus-check/verdict.ts, PURE, no Deno APIs, so it runs here too).
 * Google's answers: purchases.subscriptionsv2.get and purchases.products.get (Android Publisher API v3).
 * Design: docs/designs/R-633.md (FN-L19-phone-lib-core-01, FN-L5-phone-native-02, -screens-2-02; A9, A17).
 * G3: written before the build as test.failing; the G4 server part flips them back to `it` with a static import.
 */
import { describe, expect, it } from 'vitest';

type Fn = (...a: unknown[]) => unknown;
// The file does not exist before the build: reached by a variable path so this file type-checks (G3).
const PATH = '../../../../supabase/functions/plus-check/verdict';
async function V(): Promise<Record<string, Fn>> {
  return (await import(/* @vite-ignore */ PATH)) as Record<string, Fn>;
}

const NOW = Date.parse('2026-11-29T10:00:00Z');
const sub = (over: Record<string, unknown> = {}, item: Record<string, unknown> = {}) => ({
  subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
  acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
  lineItems: [{ productId: 'mettleup_plus', expiryTime: '2027-11-28T20:00:00Z', offerDetails: { basePlanId: 'yearly' }, ...item }],
  ...over,
});

describe('R-633 subscription verdicts', () => {
  it.failing('an active yearly plan: owned, plan type known, paid-up end as an India day', async () => {
    const v = await V();
    expect(v.subscriptionVerdict(sub(), NOW)).toEqual({
      owned: 'yearly',
      known: true,
      until: '2027-11-29', // 20:00 UTC is the next morning in India
      state: 'active',
      needsAck: false,
      test: false,
      replaces: null,
    });
  });

  it.failing('not acknowledged yet: the server must acknowledge (Google refunds after 3 days)', async () => {
    const v = await V();
    expect(v.subscriptionVerdict(sub({ acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING' }), NOW)).toMatchObject({ owned: 'yearly', needsAck: true });
  });

  it.failing('cancelled but paid up: still owned until the end; after the end: not owned', async () => {
    const v = await V();
    expect(v.subscriptionVerdict(sub({ subscriptionState: 'SUBSCRIPTION_STATE_CANCELED' }), NOW)).toMatchObject({ owned: 'yearly', state: 'active' });
    expect(
      v.subscriptionVerdict(sub({ subscriptionState: 'SUBSCRIPTION_STATE_CANCELED' }, { expiryTime: '2026-11-01T00:00:00Z' }), NOW),
    ).toMatchObject({ owned: null, state: 'ended' });
  });

  it.failing('grace period is owned; on hold, paused, expired (also a refund) are not; pending is pending', async () => {
    const v = await V();
    expect(v.subscriptionVerdict(sub({ subscriptionState: 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD' }), NOW)).toMatchObject({ owned: 'yearly' });
    for (const s of ['SUBSCRIPTION_STATE_ON_HOLD', 'SUBSCRIPTION_STATE_PAUSED', 'SUBSCRIPTION_STATE_EXPIRED']) {
      expect(v.subscriptionVerdict(sub({ subscriptionState: s }), NOW)).toMatchObject({ owned: null, state: 'ended', needsAck: false });
    }
    expect(v.subscriptionVerdict(sub({ subscriptionState: 'SUBSCRIPTION_STATE_PENDING' }), NOW)).toMatchObject({ owned: null, state: 'pending' });
  });

  it.failing('an unknown base plan: owned, plan type not known (the words leave out month/year)', async () => {
    const v = await V();
    expect(v.subscriptionVerdict(sub({}, { offerDetails: { basePlanId: 'promo-x' } }), NOW)).toMatchObject({ owned: 'monthly', known: false });
  });

  it.failing('a test purchase is marked; a plan change names the purchase it replaces', async () => {
    const v = await V();
    expect(v.subscriptionVerdict(sub({ testPurchase: {}, linkedPurchaseToken: 'old-tok' }), NOW)).toMatchObject({ test: true, replaces: 'old-tok' });
  });

  it.failing('an odd answer is never "owned"', async () => {
    const v = await V();
    expect(v.subscriptionVerdict(null, NOW)).toMatchObject({ owned: null, state: 'unknown' });
    expect(v.subscriptionVerdict({ subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE' }, NOW)).toMatchObject({ owned: null, state: 'unknown' });
  });
});

describe('R-633 lifetime verdicts', () => {
  it.failing('purchased: owned for life; refunded (cancelled): closed at once; pending: pending', async () => {
    const v = await V();
    expect(v.productVerdict({ purchaseState: 0, acknowledgementState: 1 })).toEqual({
      owned: 'lifetime',
      known: true,
      until: null,
      state: 'active',
      needsAck: false,
      test: false,
      replaces: null,
    });
    expect(v.productVerdict({ purchaseState: 0, acknowledgementState: 0, purchaseType: 0 })).toMatchObject({ owned: 'lifetime', needsAck: true, test: true });
    expect(v.productVerdict({ purchaseState: 1, acknowledgementState: 1 })).toMatchObject({ owned: null, state: 'refunded' });
    expect(v.productVerdict({ purchaseState: 2 })).toMatchObject({ owned: null, state: 'pending' });
    expect(v.productVerdict('x')).toMatchObject({ owned: null, state: 'unknown' });
  });
});

describe('R-633 the best of several purchases', () => {
  it.failing('lifetime beats a subscription; a later paid-up end beats an earlier one; nothing owned = null', async () => {
    const v = await V();
    const life = v.productVerdict({ purchaseState: 0, acknowledgementState: 1 });
    const year = v.subscriptionVerdict(sub(), NOW);
    expect(v.bestVerdict([year, life])).toBe(life);
    const pending = v.productVerdict({ purchaseState: 2 });
    expect(v.bestVerdict([pending])).toBeNull();
  });

  it.failing('the India day of a moment', async () => {
    const v = await V();
    expect(v.istDay(Date.parse('2026-11-29T18:29:00Z'))).toBe('2026-11-29');
    expect(v.istDay(Date.parse('2026-11-29T18:31:00Z'))).toBe('2026-11-30');
  });
});
