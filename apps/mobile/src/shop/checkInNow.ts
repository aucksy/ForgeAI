/**
 * R-781 (owner, 1 Dec 2026: "keep it one QR"): the gym's join QR on the gate also checks in. A member already in that
 * gym who scans it sees CHECK_IN_NOW on the invite screen (InviteScreen.tsx). The tap arms a one-time ticket for that
 * gym (armCheckInNow) and opens the check-in screen with go=1. CheckInScreen.tsx checks in at once only when it can take
 * that ticket (takeCheckInNow). The tap is the member's own choice: a forwarded or typed link with go=1 has no ticket,
 * so it never counts a visit by itself (G5 review, 2 Dec 2026).
 */

/** The invite screen's main button for a member already in that gym. */
export const CHECK_IN_NOW = 'Check in now';

/** A ticket lives this long: the tap and the screen change take well under a second. */
export const CHECK_IN_NOW_TICKET_MS = 60_000;

/** Where "Check in now" goes: the gym's check-in screen, asked to check in at once. PURE. */
export function checkInNowPath(code: string): string {
  return `/c/${code}?go=1`;
}

/** Does the URL ask to check in at once (go=1)? PURE. Asking is not enough: the ticket must be there too. */
export function wantsCheckInNow(go: unknown): boolean {
  const v = Array.isArray(go) ? go[0] : go;
  return v === '1';
}

let ticket: { code: string; at: number } | null = null;

/** The member tapped "Check in now" for this gym: arm one ticket. */
export function armCheckInNow(code: string, now: number = Date.now()): void {
  ticket = { code, at: now };
}

/**
 * The check-in screen asks: may I check in at once? True only for go=1 AND a fresh ticket for this same gym. The ticket
 * is used up by the first ask, true or false, so it never counts twice.
 */
export function takeCheckInNow(code: string | null, go: unknown, now: number = Date.now()): boolean {
  const t = ticket;
  ticket = null;
  if (!wantsCheckInNow(go) || !t || !code) return false;
  return t.code === code && now - t.at >= 0 && now - t.at <= CHECK_IN_NOW_TICKET_MS;
}
