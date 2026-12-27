/**
 * R-775 (D-66, tracker T125): the online-payment receipt sweep, for the whole admin panel. It ran inside
 * the Today card (PaidOnline.tsx), so a payment made while the desk sat on Members or Payments got no
 * receipt until someone opened Today. The panel shell (CrmApp.tsx) now mounts this job once, next to
 * EntryMachineJob, on every page: every 5 minutes while the panel is in view (R-522: never with the tab
 * hidden; at once when it comes back; R-1264: a gym that never had a payment company is asked one time only), on the top bar's Refresh (R-561), and once just after a failed
 * save's claim ends ([sweepSoon], asked by the payment sheet). What it cannot make into a receipt goes
 * to the shared list (paidStuck.ts) that the Today card shows.
 */
import { useCallback, useEffect, useRef } from 'react';

import { useAuth, useRole } from '../auth/AuthProvider';
import { takerOf } from '../auth/permissions';
import { unpaidForMembership } from '../logic/membership';
import type { PlanRequestRow } from '../logic/planRequests';
import { hasPayCompany, startRenewLooks } from '../logic/renewLooks';
import { startVisiblePoll } from '../logic/visiblePoll';
import { useCrm } from '../store';
import { usePanelRefresh } from '../ui/usePanelRefresh';
import { sweepPaid } from './PaidOnline';
import { setStuckPaid } from './paidStuck';
import { paidOnline } from './payApi';
import { useShop } from '../shop/ShopProvider';
import { addShopPaid, askedOrders } from './shopPaid';
import { closeWaitingFeeAsks, payStateKnown, rereadDeskPay, useDeskPay } from './useDeskPay';

/** R-1199: how often a request that must still be closed is tried again (no call when the list has nothing ready). */
const CLOSE_EVERY_MS = 60_000;

/** How long one desk holds a payment while it makes the receipt (the server's CLAIM_MS, deploy/panel/pay.js). */
export const CLAIM_MS = 5 * 60_000;

let sweepFn: (() => void) | null = null;
let soonTimer: ReturnType<typeof setTimeout> | null = null;
let soonAt = 0;

/** The mounted job's sweep; the returned function removes it (only if it is still the one registered). */
export function registerPaidSweep(fn: () => void): () => void {
  sweepFn = fn;
  return () => {
    if (sweepFn === fn) sweepFn = null;
  };
}

/**
 * One more sweep in [ms] (a failed save's claim must end first). Several asks make one sweep, at the
 * earliest asked time. Nothing runs when no job is mounted then (the panel was closed or signed out).
 */
export function sweepSoon(ms: number): void {
  const at = Date.now() + Math.max(0, ms);
  if (soonTimer && soonAt <= at) return;
  if (soonTimer) clearTimeout(soonTimer);
  soonAt = at;
  soonTimer = setTimeout(() => {
    soonTimer = null;
    soonAt = 0;
    sweepFn?.();
  }, at - Date.now());
}

/** `planRows` (R-1182): the requests Needs you read, for a renewal that a sale by hand closed (null: not read yet, so the next sweep). */
export function PaidOnlineJob({ planRows }: { planRows: readonly PlanRequestRow[] | null }): null {
  const { snapshot, today, recordPayment, freshRecords } = useCrm();
  const session = useAuth().session;
  const owner = useRole() === 'owner';
  const { state, key } = useDeskPay();
  const { orders } = useShop();
  const on = state?.on === true && state.connectOn;
  const hasCompany = hasPayCompany(state);
  const running = useRef(false);
  // G5 review: a sweep asked by the sheet while another runs is not dropped; it runs right after.
  const again = useRef(false);
  const latest = useRef({ snapshot, today, recordPayment, session, planRows, owner, freshRecords, orders });
  latest.current = { snapshot, today, recordPayment, session, planRows, owner, freshRecords, orders };

  /** True when the server gave its list (an answer came), also when a receipt could not be made then. */
  const sweep = useCallback(async (): Promise<boolean> => {
    if (!key || running.current) return false;
    running.current = true;
    let answered = false;
    try {
      do {
        again.current = false;
        try {
          const { paid, shopPaid } = await paidOnline(key, askedOrders(latest.current.orders));
          answered = true;
          addShopPaid(key, shopPaid ?? []); // R-1381: the Shop page says "Paid online"
          const { snapshot: snap, today: day, recordPayment: save, session: who, planRows: rows } = latest.current;
          const approved = (rows ?? []).filter((x) => x.kind === 'renew' && x.status === 'approved').map((x) => ({ id: x.id, membershipId: x.membershipId }));
          const unpaid = (id: string) => {
            const m = snap.memberships.find((x) => x.id === id);
            return m ? unpaidForMembership(m, snap.payments) : 0;
          };
          setStuckPaid(await sweepPaid(key, paid, { snap, unpaid, day, taker: takerOf(who), save, approved }));
        } catch (e) {
          console.warn('[pay] paid-online check failed; trying again later', e instanceof Error ? e.message : e);
        }
      } while (again.current);
    } finally {
      running.current = false;
    }
    return answered;
  }, [key]);

  useEffect(() => {
    if (!on || !key) return undefined;
    const stop = startRenewLooks(sweep, hasCompany);
    // R-522: never with the tab hidden; the poll sweeps at once when the tab is back in view.
    const off = registerPaidSweep(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (running.current) again.current = true;
      else void sweep();
    });
    return () => {
      stop();
      off();
    };
  }, [on, key, sweep, hasCompany]);
  // R-561: the top bar's Refresh looks for online payments again too.
  usePanelRefresh(async () => {
    await sweep();
  }, on && Boolean(key));

  // R-1199: cash taken without internet, or a plan cancelled without an answer: its request in the member's app goes away
  // as soon as this panel has internet. A gym with only a UPI ID makes requests too, so this asks for `on`, not `connectOn`.
  // The records on screen can be old (the saved copy, a computer that slept), so it reads them again before it closes.
  const payOn = state?.on === true;
  useEffect(() => {
    if (!payOn || !key) return undefined;
    return startVisiblePoll(() => closeWaitingFeeAsks(key, latest.current.snapshot, latest.current.freshRecords), CLOSE_EVERY_MS);
  }, [payOn, key]);

  // R-1199: a panel opened without internet does not know the payment state, so the round above cannot start. While a
  // request waits to be closed, ask again: as soon as the browser is online, and every minute (rereadDeskPay's limits).
  const unknown = Boolean(key) && !payStateKnown(state);
  useEffect(() => {
    if (!unknown || !key) return undefined;
    const read = () => {
      const { snapshot: snap, owner: isOwner } = latest.current;
      return rereadDeskPay(key, { gymId: snap.gym.gymId, upiId: snap.gym.upiId ?? null, name: snap.gym.name, owner: isOwner });
    };
    const online = () => {
      // R-522: a hidden tab asks nothing; the round below asks at once when the tab is back in view.
      if (!document.hidden) void read();
    };
    const stop = startVisiblePoll(read, CLOSE_EVERY_MS);
    window.addEventListener('online', online);
    return () => {
      stop();
      window.removeEventListener('online', online);
    };
  }, [unknown, key]);

  // Payments switched off or on, or another gym's key: the old list is not this desk's to show; the
  // next sweep fills it again.
  useEffect(() => {
    setStuckPaid([]);
  }, [on, key]);

  return null;
}
