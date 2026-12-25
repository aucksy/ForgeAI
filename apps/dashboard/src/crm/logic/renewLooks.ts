/**
 * R-1264: how often Today's "Requests from the app" asks our server for renewals that were paid online. It asked every 2
 * minutes in every gym, also in one that takes no online payments. Now:
 *  - online payments on: at once, then every 5 minutes (an alert or the page coming back makes it look at once);
 *  - off, or not known yet: until ONE answer came, so a renewal that was paid earlier still shows; then never again.
 * Only while the page is in view (visiblePoll.ts). `load` says whether an answer came.
 */
import type { DeskPay } from '../pay/payApi';
import { startVisiblePoll, type PollHost } from './visiblePoll';

export const RENEW_PAYS_EVERY_MS = 5 * 60_000;

export function startRenewLooks(load: () => Promise<boolean>, payOn: boolean, host?: PollHost): () => void {
  let answered = false;
  return startVisiblePoll(
    async () => {
      if (answered && !payOn) return;
      answered = await load();
    },
    RENEW_PAYS_EVERY_MS,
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
