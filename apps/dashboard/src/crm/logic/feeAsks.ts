/**
 * R-1199: a "please pay" request in the member's app that must still be closed. The desk took the money (or cancelled the
 * plan) while the server gave no answer, so the request could stay for up to 30 days and the member could pay twice.
 * This device remembers the plan here and the panel tries again (pay/useDeskPay.ts closeWaitingFeeAsks). PURE: the store
 * is handed in, as in sendQueue.ts. When the browser cannot keep the list, it stays in memory while the panel is open.
 */
import type { CrmSnapshot } from '../data/adapter';
import type { Paise } from './money';
import type { KeyValueStore } from './sendQueue';
import { unpaidForMembership } from './membership';

/**
 * `ref`: the plan (membership id). `at`: when the desk first pressed Save or Cancel for it (epoch ms). `last`: when it did
 * so again, if it did: a try that began before that press must not forget the note.
 */
export interface FeeAsk {
  ref: string;
  at: number;
  last?: number;
}

/** The records a note is checked against. `waitingIds`: what this device made and has not sent yet (data/cloud.ts). */
export interface FeeAskRecords {
  snapshot: Pick<CrmSnapshot, 'memberships' | 'payments'> & { gym: Pick<CrmSnapshot['gym'], 'gymId'> };
  waitingIds: ReadonlySet<string>;
}

/** At most this many plans for each gym: the newest. */
export const FEE_ASKS_MAX = 500;
/** A request lives 30 days at most, so an older note has nothing to close. */
export const FEE_ASK_KEEP_MS = 30 * 86_400_000;

const storeKey = (gymId: string) => `forgeai.feeAsks.${gymId}`;

/** The lists that the browser refused to keep, by gym. */
const inMemory = new Map<string, FeeAsk[]>();

/** The plans of this gym whose request must still be closed. */
export function readFeeAsks(store: KeyValueStore | null, gymId: string): FeeAsk[] {
  const kept = inMemory.get(gymId);
  if (kept) return [...kept];
  if (!store) return [];
  try {
    const v: unknown = JSON.parse(store.getItem(storeKey(gymId)) ?? '[]');
    if (!Array.isArray(v)) return [];
    return v
      .filter((x): x is FeeAsk => Boolean(x) && typeof x.ref === 'string' && x.ref !== '' && Number.isFinite(x.at))
      .map((x) => ({ ref: x.ref, at: x.at, ...(Number.isFinite(x.last) ? { last: x.last } : {}) }));
  } catch (e) {
    console.warn('[fee asks] the list of requests to close is unreadable', e);
    return [];
  }
}

function write(store: KeyValueStore | null, gymId: string, list: FeeAsk[]): void {
  const newest = [...list].sort((a, b) => b.at - a.at).slice(0, FEE_ASKS_MAX);
  try {
    if (!store) throw new Error('no browser store');
    if (newest.length > 0) store.setItem(storeKey(gymId), JSON.stringify(newest));
    else store.removeItem(storeKey(gymId));
    inMemory.delete(gymId);
  } catch (e) {
    console.warn('[fee asks] kept in memory only', e);
    inMemory.set(gymId, newest);
  }
}

/**
 * Remember to close the request of this plan. A second note for the same plan keeps the first time: a second press on
 * Save gives back the first receipt, which is older than that press. A note older than 30 days is replaced, and so is one
 * from later than now (the clock of this device was ahead): no payment could ever be newer than it.
 */
export function noteFeeAsk(store: KeyValueStore | null, gymId: string, ref: string, now: number): void {
  const list = readFeeAsks(store, gymId);
  const had = list.find((x) => x.ref === ref);
  const keep = had !== undefined && had.at <= now && now - had.at <= FEE_ASK_KEEP_MS;
  write(store, gymId, [...list.filter((x) => x.ref !== ref), keep ? { ref, at: had.at, last: now } : { ref, at: now }]);
}

/** The request of this plan is closed, or a new one was made: nothing to remember. */
export function dropFeeAsk(store: KeyValueStore | null, gymId: string, ref: string): void {
  const list = readFeeAsks(store, gymId);
  if (!list.some((x) => x.ref === ref)) return;
  write(store, gymId, list.filter((x) => x.ref !== ref));
}

/**
 * A try for `item` is done. The note stays when the desk noted the plan again meanwhile. `from`: another payment for the
 * plan still waits on this device, so the note waits for that one (its time); null: nothing is left to do.
 */
export function finishFeeAsk(store: KeyValueStore | null, gymId: string, item: FeeAsk, from: number | null): void {
  const list = readFeeAsks(store, gymId);
  const now = list.find((x) => x.ref === item.ref);
  if (!now || now.at !== item.at || now.last !== item.last) return;
  const others = list.filter((x) => x.ref !== item.ref);
  write(store, gymId, from === null ? others : [...others, { ...now, at: from }]);
}

/**
 * What to do with a note now.
 *  - 'close': the plan is cancelled, is not in the records, or has a payment saved since the note. `agoS`: how long ago
 *    that was in whole seconds (1 or more), so the server leaves a newer request alone. `leftP`: what is unpaid on the
 *    plan now, so the server also closes a newer request for more than that.
 *  - 'drop': older than 30 days.
 *  - 'wait': the payment was not saved (yet), so the request must stay.
 * A payment in `waitingIds` is not saved: the server can still refuse it. `waitsFrom`: the time of the oldest such payment
 * since the note, or null.
 */
export function feeAskStep(
  item: FeeAsk,
  snapshot: Pick<CrmSnapshot, 'memberships' | 'payments'>,
  now: number,
  waitingIds: ReadonlySet<string> = new Set(),
): { step: 'close' | 'drop' | 'wait'; agoS: number; leftP: Paise; waitsFrom: number | null } {
  const plan = snapshot.memberships.find((m) => m.id === item.ref);
  const gone = !plan || plan.cancelled;
  const since = snapshot.payments.filter((p) => !p.voided && p.membershipId === item.ref && p.createdAt >= item.at);
  const saved = since.filter((p) => !waitingIds.has(p.id)).map((p) => p.createdAt);
  const waits = since.filter((p) => waitingIds.has(p.id)).map((p) => p.createdAt);
  const from = saved.length > 0 ? Math.max(...saved) : item.at;
  const agoS = Math.max(1, Math.ceil((now - from) / 1000));
  // unpaidForMembership does not look at `cancelled`: nothing is left to pay on a cancelled plan.
  const leftP = gone ? 0 : unpaidForMembership(plan, snapshot.payments.filter((p) => !waitingIds.has(p.id)));
  // 'close' first: an old note never loses a payment.
  const step = gone || saved.length > 0 ? 'close' : now - item.at > FEE_ASK_KEEP_MS ? 'drop' : 'wait';
  return { step, agoS, leftP, waitsFrom: !gone && waits.length > 0 ? Math.min(...waits) : null };
}
