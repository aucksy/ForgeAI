/**
 * F79 (R-328): is online payment on for this gym, and which company is connected? Asked once a minute at
 * most (shared by every sheet on the page), and again at once after Settings -> Payments changes it.
 * A gym that is not online (browser only), the demo gym and an older server all read { on: false }.
 */

import { useCallback, useEffect, useState } from 'react';

import { useAuth, useRole } from '../auth/AuthProvider';
import { dropFeeAsk, feeAskStep, finishFeeAsk, noteFeeAsk, readFeeAsks, type FeeAskRecords } from '../logic/feeAsks';
import { isRealMoney } from '../logic/joinPay';
import { browserStore } from '../logic/sendQueue';
import { useShop } from '../shop/ShopProvider';
import { useCrm } from '../store';
import { PayRefused, deskPay, settleForDesk, settleShopOrder, type DeskPay, type PayProvider, type PayRequest } from './payApi';
import { addShopPaid, readShopPaid, shopPaidOf, type ShopPaid } from './shopPaid';

const FRESH_MS = 60_000;

let cached: { key: string; at: number; value: DeskPay } | null = null;
/** The reading that runs now, with the gym key it is for. */
let inFlight: { key: string; answer: Promise<DeskPay> } | null = null;
/** R-1381: the UPI ID that the server took from the owner's panel. A new one is told at once, not after the minute of FRESH_MS. */
let toldUpi: { key: string; upiId: string | null } | null = null;
/** The last try to tell one. No answer: the same one is tried again after FRESH_MS, not on each page. */
let triedUpi: { key: string; upiId: string | null; at: number } | null = null;
/** The gym key asked for last: after a change of branch, a late answer for the old one is not kept. */
let wantedKey: string | null = null;
const listeners = new Set<(key: string, v: DeskPay) => void>();

/** Forget the answer (after a connect or a disconnect) and tell every open screen. */
export function setDeskPay(key: string, value: DeskPay): void {
  cached = { key, at: Date.now(), value };
  for (const f of [...listeners]) f(key, value);
}

/** Read the state. One reading at a time for each gym; the answer for a gym that is no longer open is not kept. */
export async function load(key: string, gym: { upiId: string | null; name: string; owner: boolean }, force: boolean): Promise<DeskPay> {
  wantedKey = key;
  const justTried = triedUpi?.key === key && triedUpi.upiId === gym.upiId && Date.now() - triedUpi.at < FRESH_MS;
  const other = (x: { key: string; upiId: string | null } | null) => x?.key === key && x.upiId !== gym.upiId;
  const newUpi = gym.owner && !justTried && (other(toldUpi) || other(triedUpi));
  if (!force && !newUpi && cached && cached.key === key && Date.now() - cached.at < FRESH_MS) return cached.value;
  if (inFlight?.key === key && !newUpi) return inFlight.answer;
  if (gym.owner) triedUpi = { key, upiId: gym.upiId, at: Date.now() };
  const mine = { key, answer: deskPay(key, gym) };
  inFlight = mine;
  try {
    const value = await mine.answer;
    // Only an answer that says "on" means that the server has it. Two at once: the newest one is the one that counts.
    if (gym.owner && value.on && triedUpi?.key === key && triedUpi.upiId === gym.upiId) toldUpi = { key, upiId: gym.upiId };
    if (wantedKey === key) setDeskPay(key, value);
    return value;
  } finally {
    if (inFlight === mine) inFlight = null;
  }
}

/**
 * R-1199: did the server say whether online payments are on? False before the first answer, with no internet and after a
 * server error: then nobody knows if the member has an open request. PURE.
 */
export function payStateKnown(state: DeskPay | null): boolean {
  return state !== null && (state.on || (state.why !== 'OFFLINE' && state.why !== 'FAILED'));
}

let rereadAt = -Infinity;

/**
 * R-1199: a panel that was opened without internet does not know whether online payments are on, so its later try
 * (closeWaitingFeeAsks) could never start. While a note waits, this reads the state again: one reading at a time, never
 * more than one a minute, and none when no note waits, the state is known, or this device says it has no internet.
 */
export async function rereadDeskPay(key: string, gym: { gymId: string; upiId: string | null; name: string; owner: boolean }): Promise<void> {
  if (cached && cached.key === key && payStateKnown(cached.value)) return;
  if (inFlight?.key === key || Date.now() - rereadAt < FRESH_MS) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (readFeeAsks(browserStore(), gym.gymId).length === 0) return;
  rereadAt = Date.now();
  await load(key, { upiId: gym.upiId, name: gym.name, owner: gym.owner }, true);
}

/** The connection that makes payment links now: the first one switched on, in the screen's order. PURE. */
export function activeProvider(state: DeskPay | null): PayProvider | null {
  if (!state || !state.on || !state.connectOn) return null;
  return state.providers.find((p) => p.connection?.on) ?? null;
}

export function useDeskPay(force = false): { state: DeskPay | null; key: string | null; reload: () => void } {
  const { cloud } = useShop();
  const online = useAuth().session?.online === true;
  const { gym } = useCrm().snapshot;
  const key = online && cloud ? cloud.ownerKey : null;
  // Kept with its gym key: after a change of branch, the state of the old gym is never read as the new one's.
  const [held, setHeld] = useState<{ key: string | null; value: DeskPay } | null>(() => (key && cached && cached.key === key ? { key, value: cached.value } : null));
  const state = held && held.key === key ? held.value : null;
  const [tick, setTick] = useState(0);
  const upi = gym.upiId ?? null;
  const name = gym.name;
  // Review round 3 (R-550): only the owner's app hands the server the gym's UPI ID.
  const owner = useRole() === 'owner';

  useEffect(() => {
    if (!key) {
      setHeld({ key, value: { on: false, why: 'OFFLINE' } });
      return;
    }
    let live = true;
    const hear = (of: string, value: DeskPay) => {
      if (live && of === key) setHeld({ key, value });
    };
    listeners.add(hear);
    void load(key, { upiId: upi, name, owner }, force || tick > 0).then((v) => hear(key, v), (e) => console.warn('[pay] state not read', e));
    return () => {
      live = false;
      listeners.delete(hear);
    };
  }, [key, upi, name, owner, force, tick]);

  return { state, key, reload: () => setTick((n) => n + 1) };
}

/**
 * Review round 3 (R-550): call it just before the desk saves money taken another way (cash, or UPI to the gym's own
 * QR) for a due or a shop order. The server closes the open online payments for it, here and at the company. -> a REAL
 * payment made online a moment ago (the desk must not take the money again), else null. It never stops the desk: no
 * internet, an older server, a test payment or online payments not on all give null, and the desk saves as before.
 * R-1199: for a due that could not be closed now, this device remembers the plan and tries again (closeWaitingFeeAsks).
 * A gym whose online payments are known to be off has no request to close, so nothing is remembered.
 */
export async function beforeDeskMoney(
  desk: { key: string | null; gymId: string; state: DeskPay | null },
  kind: 'fee' | 'shop',
  ref: string | null | undefined,
  amounts?: { amountP: number; dueP: number },
): Promise<PayRequest | null> {
  const { key, gymId, state } = desk;
  if (!key || !ref) return null;
  if (state?.on !== true) {
    if (kind === 'fee' && !payStateKnown(state)) noteFeeAsk(browserStore(), gymId, ref, Date.now());
    return null;
  }
  try {
    const paid = await settleForDesk(key, kind, ref, amounts);
    if (kind === 'fee') dropFeeAsk(browserStore(), gymId, ref);
    return paid && isRealMoney(paid) ? paid : null;
  } catch (e) {
    console.warn('[pay] open online payments were not closed before a desk payment', e instanceof Error ? e.message : e);
    if (kind === 'fee') noteFeeAsk(browserStore(), gymId, ref, Date.now());
    return null;
  }
}

/** [beforeDeskMoney] for the gym on screen. */
export function useBeforeDeskMoney(): (
  kind: 'fee' | 'shop',
  ref: string | null | undefined,
  amounts?: { amountP: number; dueP: number },
) => Promise<PayRequest | null> {
  const { state, key } = useDeskPay();
  const { gymId } = useCrm().snapshot.gym;
  return useCallback(
    (kind: 'fee' | 'shop', ref: string | null | undefined, amounts?: { amountP: number; dueP: number }) =>
      beforeDeskMoney({ key, gymId, state }, kind, ref, amounts),
    [key, state, gymId],
  );
}

/**
 * R-1381: before the desk hands over or cancels a shop order: its open online payments are closed, and the online payments
 * that this desk did not know yet come back (`fresh`) and are kept for the Shop page. `failed`: online payments are on, but
 * the server gave no answer, so a link can still be open. It never throws.
 * "Did not know" = not known at the tap: the check of the whole panel can bring the same payment while the server answers.
 * Not known yet if online payments are on (the first read runs, or failed): the server is asked too. When that gives no
 * answer, the desk goes on: a gym that never had online payments is not stopped, and the next check closes the link.
 */
export async function closeShopLinks(desk: { key: string | null; state: DeskPay | null }, orderId: string): Promise<{ fresh: ShopPaid[]; failed: boolean }> {
  const { key, state } = desk;
  if (!key || (state?.on !== true && payStateKnown(state))) return { fresh: [], failed: false };
  const known = new Set(readShopPaid(key).map((x) => x.id));
  try {
    const r = await settleShopOrder(key, orderId);
    const now = shopPaidOf(orderId, r.paidOnline);
    const all = r.shopPaid ?? (now ? [now] : []);
    addShopPaid(key, all);
    return { fresh: all.filter((x) => !known.has(x.id)), failed: false };
  } catch (e) {
    console.warn('[pay] the open online payments of a shop order were not closed', e instanceof Error ? e.message : e);
    // Payments are off on the server, or this is a demo gym: there is no link to close.
    const off = e instanceof PayRefused && ['NOT_READY', 'DEMO', 'NO_MASTER_KEY'].includes(e.code);
    return { fresh: [], failed: !off && state?.on === true };
  }
}

/** [closeShopLinks] for the gym on screen. */
export function useCloseShopLinks(): (orderId: string) => Promise<{ fresh: ShopPaid[]; failed: boolean }> {
  const { state, key } = useDeskPay();
  return useCallback((orderId: string) => closeShopLinks({ key, state }, orderId), [key, state]);
}

/** R-1199: a new request was made for this plan: an old note must not close it. */
export function forgetFeeAsk(gymId: string, kind: 'fee' | 'shop', ref: string): void {
  if (kind === 'fee') dropFeeAsk(browserStore(), gymId, ref);
}

/**
 * R-1199: the desk cancelled a plan, so its request goes away too: noted first, then closed. It never throws. Nothing to do
 * when online payments are known to be off: the member has no request.
 */
export async function closeFeeAsk(desk: { key: string | null; gymId: string; state: DeskPay | null }, ref: string): Promise<void> {
  const { key, gymId, state } = desk;
  if (!key || (state?.on !== true && payStateKnown(state))) return;
  const store = browserStore();
  noteFeeAsk(store, gymId, ref, Date.now());
  const item = readFeeAsks(store, gymId).find((x) => x.ref === ref);
  try {
    await settleForDesk(key, 'fee', ref);
    if (item) finishFeeAsk(store, gymId, item, null);
  } catch (e) {
    console.warn('[pay] the request of a cancelled plan is not closed yet; trying again later', e instanceof Error ? e.message : e);
  }
}

/** [closeFeeAsk] for the gym on screen. Nobody waits for it. */
export function useCloseFeeAsk(): (ref: string) => void {
  const { state, key } = useDeskPay();
  const { gymId } = useCrm().snapshot.gym;
  return useCallback(
    (ref: string) => void closeFeeAsk({ key, gymId, state }, ref),
    [key, state, gymId],
  );
}

/** No internet, a sign-in that ended, or a server that cannot answer: the next plan would get the same. PURE. */
function stopsRound(e: unknown): boolean {
  const code = e instanceof PayRefused ? e.code : e instanceof Error ? e.message : '';
  return code === 'OFFLINE' || code === 'BAD_KEY' || code === 'HTTP_503';
}

/**
 * R-1199: try again to close each request that is ready (logic/feeAsks.ts), one after the other. A payment made online
 * that an answer names is left to the receipt job, which finds it by itself.
 * `shown`: the records on screen. They only say whether a note looks ready; when none does, nothing is asked. They can be
 * old (the saved copy, a computer that slept), so `fresh` then sends what waits here and reads the server's records, and
 * those decide. No answer: nothing is closed, and the next round tries again.
 */
export async function closeWaitingFeeAsks(key: string, shown: FeeAskRecords['snapshot'], fresh: () => Promise<FeeAskRecords>): Promise<void> {
  const store = browserStore();
  const { gymId } = shown.gym;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (readFeeAsks(store, gymId).every((item) => feeAskStep(item, shown, Date.now()).step === 'wait')) return;
  let records: FeeAskRecords;
  try {
    records = await fresh();
  } catch (e) {
    console.warn('[pay] the records could not be read, so no request is closed now; trying again later', e instanceof Error ? e.message : e);
    return;
  }
  if (records.snapshot.gym.gymId !== gymId) return;
  for (const item of readFeeAsks(store, gymId)) {
    const { step, agoS, leftP, waitsFrom } = feeAskStep(item, records.snapshot, Date.now(), records.waitingIds);
    if (step === 'wait') continue;
    if (step === 'close') {
      try {
        await settleForDesk(key, 'fee', item.ref, undefined, { agoS, leftP });
      } catch (e) {
        const never = e instanceof PayRefused && (e.code === 'NOT_READY' || e.code === 'DEMO');
        if (!never) {
          console.warn('[pay] a request that is paid at the desk is not closed yet; trying again later', e instanceof Error ? e.message : e);
          if (stopsRound(e)) return;
          continue;
        }
      }
    }
    finishFeeAsk(store, gymId, item, waitsFrom);
  }
}
