/**
 * R-775 (D-66, tracker T125): the online-payment receipt sweep, for the whole admin panel. It ran inside
 * the Today card (PaidOnline.tsx), so a payment made while the desk sat on Members or Payments got no
 * receipt until someone opened Today. The panel shell (CrmApp.tsx) now mounts this job once, next to
 * EntryMachineJob, on every page: every 5 minutes while the panel is in view (R-522: never with the tab
 * hidden; at once when it comes back), on the top bar's Refresh (R-561), and once just after a failed
 * save's claim ends ([sweepSoon], asked by the payment sheet). What it cannot make into a receipt goes
 * to the shared list (paidStuck.ts) that the Today card shows.
 */
import { useCallback, useEffect, useRef } from 'react';

import { useAuth } from '../auth/AuthProvider';
import { takerOf } from '../auth/permissions';
import { unpaidForMembership } from '../logic/membership';
import type { PlanRequestRow } from '../logic/planRequests';
import { startVisiblePoll } from '../logic/visiblePoll';
import { useCrm } from '../store';
import { usePanelRefresh } from '../ui/usePanelRefresh';
import { sweepPaid } from './PaidOnline';
import { setStuckPaid } from './paidStuck';
import { paidOnline } from './payApi';
import { useDeskPay } from './useDeskPay';

// R-522: was every 2 minutes, also with the tab hidden (720 calls a day per open panel).
const EVERY_MS = 5 * 60_000;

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
  const { snapshot, today, recordPayment } = useCrm();
  const session = useAuth().session;
  const { state, key } = useDeskPay();
  const on = state?.on === true && state.connectOn;
  const running = useRef(false);
  // G5 review: a sweep asked by the sheet while another runs is not dropped; it runs right after.
  const again = useRef(false);
  const latest = useRef({ snapshot, today, recordPayment, session, planRows });
  latest.current = { snapshot, today, recordPayment, session, planRows };

  const sweep = useCallback(async () => {
    if (!key || running.current) return;
    running.current = true;
    try {
      do {
        again.current = false;
        try {
          const { paid } = await paidOnline(key);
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
  }, [key]);

  useEffect(() => {
    if (!on || !key) return undefined;
    const stop = startVisiblePoll(sweep, EVERY_MS);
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
  }, [on, key, sweep]);
  // R-561: the top bar's Refresh looks for online payments again too.
  usePanelRefresh(sweep, on && Boolean(key));

  // Payments switched off or on, or another gym's key: the old list is not this desk's to show; the
  // next sweep fills it again.
  useEffect(() => {
    setStuckPaid([]);
  }, [on, key]);

  return null;
}
