/**
 * R-850 slice 1 (21 Dec 2026): what every sign-out on this browser clears, in one place (Sign out, a dead key, a
 * removed person, "Sign out everywhere", a lost shop key). Today: the help questions, their reply secrets and the
 * sender id (feedback.ts), so the next person on a shared desk computer sees none of them. A future per-person key
 * is added here.
 */
import { forgetHelpCopy } from './feedback';

export function cleanOnSignOut(): void {
  forgetHelpCopy();
}
