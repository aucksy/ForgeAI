/**
 * R-917: new member onboarding, "gym first" (owner-approved prototype, Sat 5 Dec 2026 ~18:15 IST).
 * A gym code waiting (QR, Play referrer, desk invite) opens the gym's join screen; the WhatsApp check comes after the
 * join and names the gym. Every entry point asks gymFirstStart, so no path shows phone sign-in first. PURE.
 */
import type { ClaimAnswer } from '@/shop/findGym';

export type GymFirstStart = 'join' | 'switch' | 'none' | 'main';

export interface GymFirstInput {
  /** A gym code waiting from a link, a QR or Play's install referrer. */
  codeWaiting: string | null;
  /** The person finished the welcome on this phone (or it was restored from a backup). */
  setUp: boolean;
  /** The gym this phone is linked to now, if any. */
  linkedGymCode: string | null;
}

const same = (a: string, b: string): boolean => a.trim().toUpperCase() === b.trim().toUpperCase();

/** Where a start goes. A different gym never moves the member by itself: it asks (F324). PURE. */
export function gymFirstStart(i: GymFirstInput): GymFirstStart {
  const code = i.codeWaiting?.trim() || null;
  if (!i.setUp) return code ? 'join' : 'main';
  if (!code) return 'none';
  if (!i.linkedGymCode) return 'join';
  return same(code, i.linkedGymCode) ? 'none' : 'switch';
}

export type VerifyOutcome = 'found' | 'notOnList' | 'checkMembership' | 'error';

/**
 * The answer of the "link my number" step (member_claim_phone), which has no plan rule: an active, ended or no plan
 * is found alike. No answer (offline, timeout) checks the membership, because the claim may have landed (G2 A1). PURE.
 */
export function verifyOutcome(a: ClaimAnswer | { ok: false; problem: 'OFFLINE' }): VerifyOutcome {
  if (a.ok) return 'found';
  if (a.problem === 'NOT_ON_ROSTER') return 'notOnList';
  if (a.problem === 'OFFLINE') return 'checkMembership';
  return 'error';
}

/**
 * Owner 18:50 addition 1: the gym WhatsApp check also signs the member in with that number (F237 account, backup).
 * Never for under-18s (nothing saved on the server), never over an account already signed in. A number that already
 * has an account asks first (R-680), so nothing merges silently. PURE.
 */
export function signInAfterVerify(s: { signedIn: boolean; under18: boolean }): boolean {
  return !s.signedIn && !s.under18;
}

/** The words, exactly as the approved prototype shows them. */
export const GYM_FIRST_WORDS = {
  finding: 'Finding your gym…',
  joinTitle: (gym: string) => `Join ${gym}`,
  codeLine: (code: string) => `Gym code ${code}`,
  nameLabel: 'Your name',
  featuresHeading: 'Optional features',
  joinButton: 'Join gym',
  notYourGym: 'Not your gym? Other ways to start',
  joiningAs: (name: string) => `Joining as ${name}`,
  change: 'Change',
  switchNote: (oldGym: string) => `You're in ${oldGym} now. Switching takes you out of ${oldGym} on this phone.`,
  switchTo: (gym: string) => `Switch to ${gym}`,
  stayAt: (gym: string) => `Stay at ${gym}`,

  verifyTitle: 'Verify your gym membership',
  verifyBody: (gym: string) => `Use the phone number you gave ${gym}. It takes one WhatsApp message.`,
  verifyOther: (gym: string) => `Try the other number ${gym} may have for you.`,
  numberLabel: 'Phone number',
  verifyButton: 'Verify with WhatsApp',
  verifyLater: 'Verify later',
  checking: 'Checking your number…',
  // R-917 words pass (6 Dec 2026): the gym is known here, so not Find my gym's "We look for your gym".
  verifyWaitingBody: 'After you send the WhatsApp message, come back here. We check your number as soon as the message arrives.',
  opening: (gym: string) => `Opening ${gym}…`,
  verifyError: 'We could not check your number. Please try again.',
  // Owner's yes, 19:10 IST ("ship exactly as drafted"; design note section 14, Gemini-checked 5 Dec).
  privacyLink: "This one message links you to your gym's member list, so your plan shows in the app.",
  privacySignIn: 'It also signs you in to your MettleUp account with this number, so your workouts are backed up and come back on a new phone.',
  // The approved prototype's join screen: the name is needed, and "Learn more" under the 18+ box.
  nameError: 'Type your name, so the desk knows who you are.',
  agreeMore: [
    'You see your membership details and messages from your gym in the app.',
    "Each day, the app sends your gym's leaderboard 2 numbers: how many workouts you did and how much weight you lifted.",
    'Other members see your name on the leaderboard only if you switch this on.',
  ],
  tryAgain: 'Try again',

  notOnListTitle: (gym: string) => `Not on ${gym}'s list yet`,
  notOnListBody: (gym: string, number: string) =>
    `${gym} does not have ${number} on its member list. It may have another number for you. Try that number, or ask the front desk to add this one.`,
  tryAnother: 'Try another number',
  continueApp: 'Continue to the app',
  stillIn: (gym: string) => `You are still in ${gym}. You can verify later on the Gym tab.`,

  skipTitle: 'Skip backup?',
  skipBody:
    'If you do not sign in, your workouts are saved only on this phone. If you lose or change your phone, they are gone.',
  skipSignIn: 'Sign in to back up',
  skipAnyway: 'Skip anyway',

  backupCardTitle: 'Back up your workouts',
  backupCardBody: 'Right now, your workouts are saved only on this phone. Sign in so they come back on a new phone.',
  backupCardButton: 'Back up now',
} as const;

// ------------------------------------------------------------------ "joined, verify next" kept on the phone

/** The gym just joined, waiting for the verify ("joined, verify next"). */
export interface JoinedGym {
  code: string;
  gymName: string;
  firstName: string;
}

/** A saved phase older than this is dropped (G2 C10: an old code never comes back). */
const KEEP_MS = 24 * 60 * 60 * 1000;

/** A saved phase, read back; null when none, too old or unreadable. PURE. */
export function parseJoined(raw: string | null, nowMs: number): JoinedGym | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<JoinedGym & { at: number }> | null;
    if (!o || typeof o.code !== 'string' || typeof o.gymName !== 'string' || typeof o.at !== 'number') return null;
    if (!(nowMs - o.at >= 0 && nowMs - o.at < KEEP_MS)) return null;
    return { code: o.code, gymName: o.gymName, firstName: typeof o.firstName === 'string' ? o.firstName : '' };
  } catch {
    // quiet: a damaged record is the same as none (the Gym tab's verify card stays)
    return null;
  }
}
