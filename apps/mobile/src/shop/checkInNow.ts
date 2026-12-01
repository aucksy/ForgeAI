/**
 * R-781 (owner, 1 Dec 2026: "keep it one QR"): the gym's join QR on the gate also checks in. A member already in that
 * gym who scans it sees CHECK_IN_NOW on the invite screen (InviteScreen.tsx). The tap opens the check-in screen with
 * go=1, and CheckInScreen.tsx checks in at once. The tap is the member's own choice, so a forwarded link never
 * counts a visit by itself. PURE.
 */

/** The invite screen's main button for a member already in that gym. */
export const CHECK_IN_NOW = 'Check in now';

/** Where "Check in now" goes: the gym's check-in screen, asked to check in at once. PURE. */
export function checkInNowPath(code: string): string {
  return `/c/${code}?go=1`;
}

/** Did the invite screen's "Check in now" open this check-in screen (go=1)? PURE. */
export function wantsCheckInNow(go: unknown): boolean {
  const v = Array.isArray(go) ? go[0] : go;
  return v === '1';
}
