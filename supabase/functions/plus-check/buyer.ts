// R-870 (openspec/changes/plus-buying-safe, design D3): who paid. At a purchase the app gives the store a random code that
// stands for the MettleUp account (table plus_buyers, migration 0229), and the store sends it back in its answers.
// PURE on purpose, like ./verdict.ts: no imports, no Deno APIs (test: apps/mobile/test/plan/r870-buyer.test.ts).

const TAG_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const at = (x: unknown, key: string): unknown => (isObj(x) ? x[key] : undefined);

/** The code in small letters, or null for any other text (a code is a uuid; it never holds a name, number or mail). */
export function tagOf(x: unknown): string | null {
  if (typeof x !== 'string') return null;
  const t = x.toLowerCase();
  return TAG_RE.test(t) ? t : null;
}

/** `fresh`: the code of this purchase. `old`: the code of the plan before, for a plan started again in the Play Store app. */
export type BuyerTag = { fresh: string | null; old: string | null };

/**
 * The code in Google's answer about one purchase. Google takes `outOfAppPurchaseContext` away once the purchase is
 * acknowledged, so the server saves first and acknowledges after.
 */
export function buyerTag(kind: 'subscription' | 'lifetime', g: unknown): BuyerTag {
  if (kind === 'lifetime') return { fresh: tagOf(at(g, 'obfuscatedExternalAccountId')), old: null };
  return {
    fresh: tagOf(at(at(g, 'externalAccountIdentifiers'), 'obfuscatedExternalAccountId')),
    old: tagOf(at(at(at(g, 'outOfAppPurchaseContext'), 'expiredExternalAccountIdentifiers'), 'obfuscatedExternalAccountId')),
  };
}

/** The purchase token of the plan before, for a plan started again in the Play Store app; else null. */
export function oldPurchase(g: unknown): string | null {
  const t = at(at(g, 'outOfAppPurchaseContext'), 'expiredPurchaseToken');
  return typeof t === 'string' && t ? t : null;
}

/** The code in Apple's signed transaction. */
export function appleBuyerTag(tx: unknown): string | null {
  return tagOf(at(tx, 'appAccountToken'));
}

/**
 * When a person bought Apple's transaction (also a plan started again), or null when Apple renewed it by itself or does not say. The first
 * month says PURCHASE for good, also in a later notice, so 0229 compares this moment with what it already keeps.
 */
export function appleBoughtAt(tx: unknown): string | null {
  const t = at(tx, 'purchaseDate');
  if (at(tx, 'transactionReason') !== 'PURCHASE' || typeof t !== 'number' || !Number.isFinite(t) || Math.abs(t) > 8.64e15) return null;
  return new Date(t).toISOString();
}
