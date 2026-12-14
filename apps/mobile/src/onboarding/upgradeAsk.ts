/**
 * R-1058 S2 (D28, 15 Dec 2026): a member who used the app with no account sees the sign-in screen ONCE after the
 * update, with "Not now" (the app opens as before; the backup card keeps reminding). Never on a new install (that is
 * the first screen itself), never for an under-18 profile, and never while the R-1054 restore screen shows or is
 * still checking (R-1054 owner MUST 1: one ask only). Same on both phones. PURE.
 */
import type { RestoreGateState } from './restoreGate';

/** Meta key: the upgrade ask was answered ("Not now" or a sign-in). */
export const UPGRADE_SEEN_KEY = 'upgrade_signin_seen';

export interface UpgradeFacts {
  /** The welcome is finished on this phone (an existing member, not a new install). */
  onboarded: boolean;
  /** An account was stored on this phone before (the R-1054 restore screen's case). */
  storedAccount: boolean;
  signedIn: boolean;
  under18: boolean;
  canSignIn: boolean;
  /** UPGRADE_SEEN_KEY is set. */
  seen: boolean;
  /** The R-1054 restore gate's view. */
  restoreView: RestoreGateState;
}

export function upgradeAsk(f: UpgradeFacts): boolean {
  if (f.restoreView !== 'open') return false;
  if (!f.onboarded || !f.canSignIn || f.seen) return false;
  if (f.signedIn || f.storedAccount || f.under18) return false;
  return true;
}
