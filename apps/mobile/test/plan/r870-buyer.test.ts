/**
 * R-870 (openspec/changes/plus-buying-safe, design D3): the buyer code that a purchase carries, read from Google's and
 * Apple's own answers. "fresh" = the code of this purchase; "old" = the code of the plan before, when a plan was started
 * again in the Play Store app.
 */
import { describe, expect, it } from 'vitest';

import { appleBuyerTag, buyerTag, oldPurchase } from '../../../../supabase/functions/plus-check/buyer';

const A = '3f0c1b52-8a4e-4a53-9d1f-2b7c6a5e4d10';
const B = '9b1d7e64-0c2f-4f8a-8e3b-5a6d7c8b9e01';

describe('R-870: the buyer code', () => {
  it('a subscription bought in the app carries its own code', () => {
    const g = { subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE', externalAccountIdentifiers: { obfuscatedExternalAccountId: A } };
    expect(buyerTag('subscription', g)).toEqual({ fresh: A, old: null });
    expect(oldPurchase(g)).toBeNull();
  });

  it('a plan started again in the Play Store carries the code and the token of the plan before', () => {
    const g = {
      outOfAppPurchaseContext: { expiredExternalAccountIdentifiers: { obfuscatedExternalAccountId: B }, expiredPurchaseToken: 'old.token' },
    };
    expect(buyerTag('subscription', g)).toEqual({ fresh: null, old: B });
    expect(oldPurchase(g)).toBe('old.token');
  });

  it('the plan for life has its code at the top', () => {
    expect(buyerTag('lifetime', { purchaseState: 0, obfuscatedExternalAccountId: A })).toEqual({ fresh: A, old: null });
    // a subscription answer never gives a code from that place
    expect(buyerTag('subscription', { obfuscatedExternalAccountId: A })).toEqual({ fresh: null, old: null });
  });

  it('Apple writes the code in capital letters; it is the same code', () => {
    expect(appleBuyerTag({ appAccountToken: A.toUpperCase() })).toBe(A);
    expect(appleBuyerTag({})).toBeNull();
  });

  it('NEGATIVE: a text that is no code counts as no code', () => {
    for (const bad of ['', 'somebody@example.com', `${A} `, A.slice(1), 7, null, { a: 1 }]) {
      expect(buyerTag('subscription', { externalAccountIdentifiers: { obfuscatedExternalAccountId: bad } }).fresh).toBeNull();
      expect(buyerTag('lifetime', { obfuscatedExternalAccountId: bad }).fresh).toBeNull();
      expect(appleBuyerTag({ appAccountToken: bad })).toBeNull();
    }
    for (const g of [null, undefined, 'x', [], { externalAccountIdentifiers: null, outOfAppPurchaseContext: 'x' }]) {
      expect(buyerTag('subscription', g)).toEqual({ fresh: null, old: null });
      expect(oldPurchase(g)).toBeNull();
    }
  });
});
