// R-899 (No Gaps, Full lane; design note docs/designs/R-899.md section 6 "Server changes"): plus-check per store.
// PURE on purpose, like ./verdict.ts and ./apple.ts, so the member app's vitest lane tests it
// (apps/mobile/test/plan/r899-server.test.ts) and the Edge Function (./index.ts) uses the very same rules.
//
//  - Readiness is per store: a missing Google key never blocks Apple (Apple's check needs no key of ours; only the
//    App Store Server API re-check does, and that one is used only when its key exists).
//  - What a phone sends: Google Play rows exactly as before ({ kind, product, token }, token at most 400 characters)
//    and Apple rows ({ store: 'apple', jws }, Apple's signed transaction, a compact JWS of at most 16,000 characters).
//  - A kept row is re-checked with the store that sold it; rows saved before 0128 have no store and are Google's.

export type Store = 'play' | 'apple';
export type PlayAsk = { store: 'play'; kind: 'subscription' | 'lifetime'; product: string | null; token: string };
export type AppleAsk = { store: 'apple'; jws: string };
export type StoreAsk = PlayAsk | AppleAsk;

export const MAX_ASKS = 5;
export const APPLE_JWS_MAX = 16_000;
// Purchase tokens and product ids go into Google's web address, so only their own characters are let through.
export const PLAY_TOKEN_RE = /^[A-Za-z0-9._-]{1,400}$/;
export const PRODUCT_RE = /^[a-z0-9_.]{1,100}$/;
const JWS_RE = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

/** Can this store's purchases be checked now? googleKey = the Play service account is set; serverKey = the database. */
export function storeReady(store: Store, keys: { googleKey: boolean; serverKey: boolean }): boolean {
  if (!keys.serverKey) return false;
  return store === 'apple' ? true : keys.googleKey;
}

/** The phone's list -> the rows worth checking (at most 5; odd rows are left out, never thrown on). */
export function readStoreAsks(raw: unknown): StoreAsk[] {
  const rows = Array.isArray(raw) ? raw : [];
  const out: StoreAsk[] = [];
  for (const row of rows) {
    if (out.length >= MAX_ASKS) break;
    if (typeof row !== 'object' || row === null) continue;
    const r = row as Record<string, unknown>;
    if (r.store === 'apple') {
      if (typeof r.jws !== 'string' || r.jws.length > APPLE_JWS_MAX || !JWS_RE.test(r.jws)) continue;
      if (out.some((o) => o.store === 'apple' && o.jws === r.jws)) continue;
      out.push({ store: 'apple', jws: r.jws });
      continue;
    }
    if (r.store !== undefined && r.store !== 'play') continue;
    if (r.kind !== 'subscription' && r.kind !== 'lifetime') continue;
    if (typeof r.token !== 'string' || !PLAY_TOKEN_RE.test(r.token)) continue;
    const product = typeof r.product === 'string' && PRODUCT_RE.test(r.product) ? r.product : null;
    if (r.kind === 'lifetime' && !product) continue;
    if (out.some((o) => o.store === 'play' && o.token === r.token)) continue;
    out.push({ store: 'play', kind: r.kind, product, token: r.token });
  }
  return out;
}

/**
 * R-870: did the phone send a purchase that readStoreAsks left out (a token too long, an odd form, more than 5)? Then the
 * answer may never be "owns nothing". The same purchase sent twice is no trouble.
 */
export function unreadAsks(raw: unknown, asks: readonly StoreAsk[]): boolean {
  if (!Array.isArray(raw)) return false;
  const read = new Set(asks.map((a) => (a.store === 'apple' ? a.jws : a.token)));
  return raw.some((row) => {
    const r = (typeof row === 'object' && row !== null ? row : {}) as Record<string, unknown>;
    return !read.has(String(r.store === 'apple' ? r.jws : r.token));
  });
}

/** Which store re-checks a kept row: 'apple' only for a row saved as Apple's; every other row is Google's. */
export function recheckStore(row: { store?: unknown } | null | undefined): Store {
  return row?.store === 'apple' ? 'apple' : 'play';
}
