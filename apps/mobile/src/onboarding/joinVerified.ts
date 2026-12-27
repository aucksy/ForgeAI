/**
 * R-1059 (decisions D1, D2, D6, D10, D22; review J2, J4, J7; build notes B3): a WhatsApp-verified number before every
 * gym join, on Android AND iPhone. The join screen's "Verify later" never joins: the held join is dropped and the gym is
 * remembered for the Gym tab door (builder G's pendingGym). The app's own first joins use the same Quiet screen; a
 * switch to another gym asks about open orders first and changes nothing until the proof arrives. PURE.
 */
import type { HeldJoin } from './joinQuiet';

export const JOIN_VERIFIED_WORDS = {
  /** R-1291 (fault 4): Welcome back: the way into the app with no join. */
  skipForNow: 'Skip for now',
  later: 'Verify later',
  /** The same link while her number is verified already (she needs no WhatsApp again). */
  joinLater: 'Join later',
  laterToast: (gym: string) => `Verify your number anytime on the Gym tab to join ${gym}.`,
  phoneError: 'Type your 10-digit mobile number, or tap “Verify later”.',
  /** Welcome-back mode (SPEC d2): the footer button and the note after "Verify later". */
  backButton: 'Verify with WhatsApp',
  backLaterToast: 'Your workouts are on this phone. Verify your number anytime on the Gym tab to reconnect to your gym.',
  /** iPhone number pad has no return key (I22): a "Done" bar above it closes the keyboard. */
  done: 'Done',
  /** Scenario E (D8, SPEC joinSwitch "Stay"): Back or "Verify later" on a switch keeps her at her old gym. */
  stayToast: (gym: string) => `You stay at ${gym.trim() || 'your gym'}. Nothing changes.`,
  /** J4: her old gym's open order could not be cancelled after the proof, so nothing switched. */
  switchOnHold: 'Your open order at your old gym is not cancelled yet, so you have not switched gyms. Try again.',
} as const;

/** The privacy line under the number box (D22, J7). Gym mode is J's; find mode is imported by builder G. */
export const VERIFY_LINES = {
  gym: (gym: string) => `We use your number only to find you on ${gym}'s member list.`,
  find: 'We use your number only to find you on your gym’s member list. If you join, your gym keeps it with your member record.',
} as const;

export interface LaterPlan {
  join: false;
  dropHeld: boolean;
  /** first/last (onboarding-signup-fixes D10): the name typed on the join screen; never a number. */
  pending: { code: string; gymName: string; first?: string; last?: string };
  toast: string;
}

/**
 * "Verify later" (or Back) on the join screen: never a join, never a number kept; the Gym tab door remembers the gym
 * and the typed name (D10: first/last as the join screen's boxes hold them, trimmed). PURE.
 */
export function laterPlan(i: { held: HeldJoin | null; code: string; gymName: string; first?: string; last?: string }): LaterPlan {
  const first = i.first?.trim();
  const last = i.last?.trim();
  return {
    join: false,
    dropHeld: i.held != null,
    pending: { code: i.code.trim().toUpperCase(), gymName: i.gymName, ...(first ? { first } : {}), ...(last ? { last } : {}) },
    toast: JOIN_VERIFIED_WORDS.laterToast(i.gymName),
  };
}

export type SwitchStep = 'askOrders' | 'verify' | 'join' | 'leaveOld';

/** A switch to another gym (scenario E): orders question first (J4), then the proof, then join, then leave. PURE. */
export function switchSteps(i: { openOrders: boolean }): SwitchStep[] {
  return i.openOrders ? ['askOrders', 'verify', 'join', 'leaveOld'] : ['verify', 'join', 'leaveOld'];
}

/**
 * InviteScreen: does the held join of THIS screen draw the verify screen (waiting, checking, not on the list)?
 * A switch from its form step on (D6). A join that already went through (the proof joined, then the gym list did not
 * confirm the number) also at the form step: "Change" / "Verify your number again" must open the verify form, never
 * "You're already in <gym>" (J8 app bug, R-950 Change promise). A fresh join not yet joined: the Quiet screen (D1). PURE.
 */
export function inviteProgress(i: { heldHere: boolean; step: string; switching: boolean; joined: boolean }): boolean {
  return i.heldHere && (i.step !== 'form' || i.switching || i.joined);
}

/**
 * InviteScreen closed (the iPhone's swipe) while "Your number is not on the list" stood there: she is in the gym, so the
 * card and the held join go, as with Back on Android; else the next join page of this gym opens on an old card. Never while
 * the join is still checked, and not when the app draws all its pages again (`redrawn`: the gym's colours, light or dark):
 * then the same page comes back with its card. PURE.
 */
export function listCardLeft(i: { joined: boolean; step: string; redrawn: boolean }): boolean {
  return i.joined && i.step === 'notOnList' && !i.redrawn;
}

/** The app's own join (InviteScreen): a first join is the Quiet screen (J2); a switch keeps its screen (D6). PURE. */
export function inviteJoinView(mode: 'fresh' | 'other'): { view: 'quiet' | 'switch'; host: 'app' } {
  return { view: mode === 'fresh' ? 'quiet' : 'switch', host: 'app' };
}
