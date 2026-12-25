/**
 * R-1264: how often an open panel asks our server for online payments: renewals and joins on Today (PlanRequestsCard,
 * JoinedOnlineCard) and payments that need a receipt (paidOnlineJob). It asked in every gym, also in one that takes none. Now:
 *  - `goOn`: at once, then again and again (an alert or the page coming back makes it look at once);
 *  - not: until ONE answer came, so a payment that was made earlier still shows; then never again.
 * Only while the page is in view (visiblePoll.ts). `load` says whether an answer came.
 */
import type { DeskPay } from '../pay/payApi';
import { payStateKnown } from '../pay/useDeskPay';
import { startVisiblePoll, type PollHost } from './visiblePoll';

export const RENEW_PAYS_EVERY_MS = 5 * 60_000;

export function startRenewLooks(load: () => Promise<boolean>, goOn: boolean, everyMs = RENEW_PAYS_EVERY_MS, host?: PollHost): () => void {
  let answered = false;
  return startVisiblePoll(
    async () => {
      if (answered && !goOn) return;
      answered = await load();
    },
    everyMs,
    host,
  );
}

/**
 * Can a member of this gym start a renewal payment now? The same rule as our server's (deploy/panel/renewPay.js renewOffer):
 * JOIN_PAY is live (`joinPay`), the owner's switch "Take payments in the member app" is on, and there is a payment company or
 * a UPI ID. `state.on` alone says only that our server has the payment part: it is true for every gym. PURE.
 */
export function takesRenewPays(state: DeskPay | null, joinPay: boolean, upiId: string | null | undefined): boolean {
  if (!state?.on || !joinPay || !state.switches?.ready || !state.switches.app) return false;
  return Boolean(upiId) || (state.connectOn && state.providers.some((p) => p.connection?.on === true));
}

/** Ask for renewal payments again and again? Also while nobody knows the gym's payment state (no answer, a server error). PURE. */
export function asksRenewsAgain(state: DeskPay | null, joinPay: boolean, upiId: string | null | undefined): boolean {
  return joinPay && ((state !== null && !payStateKnown(state)) || takesRenewPays(state, joinPay, upiId));
}

/** Has this gym a payment company, or had it one? A payment can still come after a disconnect, so not `connection.on`. PURE. */
export function hasPayCompany(state: DeskPay | null): boolean {
  return state?.on === true && state.connectOn && state.providers.some((p) => p.connection !== null);
}
