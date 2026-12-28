/**
 * R-658 (F292, owner 29 Nov 2026): the WhatsApp number check, after the person comes back from WhatsApp.
 * Before, the screen kept saying "Send the message in WhatsApp" with a big "Open WhatsApp" button until the
 * server had the message, which reads as "it did not work" and invites a second send.
 *
 * Now (the same rule as the admin panel's waitPhase, apps/dashboard/src/crm/auth/WhatsAppVerify.tsx, R-448):
 *  - 'send': before the person leaves for WhatsApp (or WhatsApp did not open): the send look, as before;
 *  - 'checking': back in the app, for CHECK_MS: a spinner and "Verifying your number…", no big button;
 *  - 'slow': back CHECK_MS ago and still no message: "We have not got your message yet" and "Open WhatsApp again".
 * A problem from the server always shows the send look with its line (wrong number, code ended, ...).
 * R-1081 F422 (design D4): 'opening': the app opened WhatsApp (by itself, or from "Open WhatsApp") and has not left
 * yet: a spinner and "Opening WhatsApp…" for up to OPENING_MS, so the send look never flashes before WhatsApp
 * covers the app. Still in front after that: 'send' (WhatsApp did not open).
 * R-1403: 'down': the server says that no message can reach MettleUp: WhatsApp does not open by itself, and the page says
 * so. Before every other phase, except 'offline': the page was 'down' and the server gave no answer (no internet).
 * Leaving = the background, or 'inactive' (review B2: iPhone's "Open in WhatsApp?" prompt keeps the app inactive).
 * Every phone screen that runs the check draws it through WaCheckWaiting.tsx. Design: docs/designs/R-658.md.
 */
import type { WaDown } from '@/shop/findGym';

export const CHECK_MS = 20_000;
/** R-1081 (D4): how long "Opening WhatsApp…" waits for WhatsApp to cover the app. */
export const OPENING_MS = 4000;

export type WaCheckPhase = 'opening' | 'send' | 'checking' | 'slow' | 'down' | 'offline';

/**
 * Where the waiting screen is. `backAt` = when the person came back (null = never left). `openedAt` = when the app
 * last opened WhatsApp (null = it did not). `away` = the app has left and is not back yet (WhatsApp, or iPhone's open
 * prompt in front): the opening look stays while away, however long. `down` = what the server last said about WhatsApp,
 * `noAnswer` = its newest answer did not come (R-1403). PURE.
 */
export function waCheckPhase(backAt: number | null, now: number, problem: boolean, openedAt: number | null = null, away = false, down: WaDown | null = null, noAnswer = false): WaCheckPhase {
  if (down === 'number') return noAnswer ? 'offline' : 'down';
  if (problem) return 'send';
  if (backAt === null) {
    if (openedAt != null && (away || now - openedAt < OPENING_MS)) return 'opening';
    return 'send';
  }
  return now - backAt < CHECK_MS ? 'checking' : 'slow';
}

/** "123 456": the code as one person reads it to another. PURE. */
export function codeInTwo(code: string): string {
  return /^\d{6}$/.test(code) ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
}

export type Away = { away: boolean; backAt: number | null };

/** The next leave / come-back state after an app state change. Returns `s` itself when nothing changes. PURE. */
export function awayAfter(s: Away, appState: string, now: number): Away {
  if (appState === 'background' || appState === 'inactive') return s.away ? s : { away: true, backAt: s.backAt };
  if (appState === 'active' && s.away) return { away: false, backAt: now };
  return s;
}

export const NOT_AWAY: Away = { away: false, backAt: null };

/** The words for the two new phases (member-words, R-658). The send look keeps each screen's own words. */
export const WA_CHECK_WORDS = {
  checkingTitle: 'Verifying your number…',
  checkingBody: 'This takes a few seconds.',
  slowTitle: 'We have not got your message yet',
  slowBody: 'In WhatsApp, make sure the message to MettleUp was sent. If it was not, tap “Open WhatsApp again” and tap Send.',
  openAgain: 'Open WhatsApp again',
  /** Phase 3: a small line with a spinner, so nobody thinks the app gave up (feel review, G5). */
  stillChecking: 'Still waiting for your WhatsApp message…',
  /** R-1081 F422 (D4): the moment the app opens WhatsApp. */
  opening: 'Opening WhatsApp…',
  /** Phase 3 when the last check got no answer at all (no internet): never "check that it was sent". */
  offlineBody: 'The app cannot connect right now. Check your internet. We will keep trying.',
  /** F590 (R-1138): the message came from another number. `shown` = the typed number, "98765 00171". */
  otherTitle: 'Your message came from another number',
  /** She went to WhatsApp again after that title, and the right message is still not here. True also when she sent nothing. */
  otherStill: 'There is still no message from your number',
  otherTyped: (shown: string | null) =>
    shown ? `The number in the app is ${shown}. Send the message from the WhatsApp with this number.` : 'Send the message from the WhatsApp with the number that you typed.',
  /** Where the number finds her gym (the join, "Find my gym", "Verify your gym membership"). */
  otherGym: 'Does your gym have your other number? Tap “Use another number” and type it.',
  /** Where the number opens her account (the welcome sign-in, the backup in Settings). */
  otherAccount: 'Is your MettleUp account on your other number? Tap “Use another number” and type it.',
  otherCopy: 'If the wrong WhatsApp opens, hold the message below to copy it. Then send it to MettleUp from your other WhatsApp.',
  copyTo: 'Send to',
  copyMessage: 'Message',
  useAnother: 'Use another number',
  /** R-1403: no message can reach MettleUp. The desk lines show only where she joins a gym and the desk can type the code. */
  downTitle: 'WhatsApp is not working right now',
  downDesk: 'Show this code to the front desk. They verify your number, and you go on here.',
  downNotHere: 'Not at the gym? Tap “Verify later” and start training.',
  downClosed: 'Please try again later. You can tap “Verify later” and start training now.',
  /** The same on a page that has no "Verify later". */
  downNoLater: 'Please try again later.',
  tryWhatsApp: 'Try WhatsApp',
  /** R-1403: messages do not come: one line more under the code. */
  silentDesk: 'No answer from WhatsApp? Show this code to the front desk.',
} as const;
