/**
 * R-658 (F292, owner 29 Nov 2026): the WhatsApp number check, after the person comes back from WhatsApp.
 * Before, the screen kept saying "Send the message in WhatsApp" with a big "Open WhatsApp" button until the
 * server had the message, which reads as "it did not work" and invites a second send.
 *
 * Now (the same rule as the admin panel's waitPhase, apps/dashboard/src/crm/auth/WhatsAppVerify.tsx, R-448):
 *  - 'send': before the person leaves for WhatsApp (or WhatsApp did not open): the send look, as before;
 *  - 'checking': back in the app, for CHECK_MS: a spinner and "Checking your number…", no big button;
 *  - 'slow': back CHECK_MS ago and still no message: "We have not got your message yet" and "Open WhatsApp again".
 * A problem from the server always shows the send look with its line (wrong number, code ended, ...).
 * Only going to the background counts as leaving (the notification shade is 'inactive', not leaving).
 * Every phone screen that runs the check draws it through WaCheckWaiting.tsx. Design: docs/designs/R-658.md.
 */
export const CHECK_MS = 20_000;

export type WaCheckPhase = 'send' | 'checking' | 'slow';

/** Where the waiting screen is. `backAt` = when the person came back (null = never left). PURE. */
export function waCheckPhase(backAt: number | null, now: number, problem: boolean): WaCheckPhase {
  if (problem || backAt === null) return 'send';
  return now - backAt < CHECK_MS ? 'checking' : 'slow';
}

export type Away = { away: boolean; backAt: number | null };

/** The next leave / come-back state after an app state change. Returns `s` itself when nothing changes. PURE. */
export function awayAfter(s: Away, appState: string, now: number): Away {
  if (appState === 'background') return s.away ? s : { away: true, backAt: s.backAt };
  if (appState === 'active' && s.away) return { away: false, backAt: now };
  return s;
}

export const NOT_AWAY: Away = { away: false, backAt: null };

/** The words for the two new phases (member-words, R-658). The send look keeps each screen's own words. */
export const WA_CHECK_WORDS = {
  checkingTitle: 'Checking your number…',
  checkingBody: 'This takes a few seconds.',
  slowTitle: 'We have not got your message yet',
  slowBody: 'In WhatsApp, check that the message to MettleUp was sent. If it was not, tap “Open WhatsApp again” and tap Send.',
  openAgain: 'Open WhatsApp again',
  /** Phase 3: a small line with a spinner, so nobody thinks the app gave up (feel review, G5). */
  stillChecking: 'Still checking for your message…',
  /** Phase 3 when the last check got no answer at all (no internet): never "check that it was sent". */
  offlineBody: 'The app cannot connect right now. Check your internet. We will keep trying.',
} as const;
