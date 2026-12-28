/**
 * R-1287 (design 6.3): what stands in the place of "My membership" on the Gym tab, so "Check in" under it does not
 * move, and which parts of the card may act. PURE.
 */

/** The gym has not answered for so long: the kept plan says how old it is. */
export const AGE_LINE_MS = 4000;
/** The grey card that holds the place while nothing is kept. */
export const MEMBERSHIP_WAIT_HEIGHT = 176;

/** `kept` = the copy on the phone; `fresh` = the gym's own answer. */
export type MembershipKind = 'nothing' | 'kept' | 'fresh';

export interface PlaceIn {
  shown: MembershipKind;
  /** The read ended: with a card, with none, or it failed. */
  answered: boolean;
  /** The Gym part is on screen (gymSectionReady.tsx). */
  gateOpen: boolean;
  /** How long the gym has been asked without an answer. */
  sinceAskMs: number;
  /** The read failed because there is no internet. */
  offline: boolean;
  /** The kept copy is inside FRESH.gymFacts (lib/freshness). An older one never stands there without its age. */
  freshCopy: boolean;
  /** A kept copy was drawn before: the place of its line stays. */
  lineKept: boolean;
  /** The card keeps the place of the plan's buttons (PlanRoom): the words of the age stand in it, so no empty line is needed. */
  buttonsKept: boolean;
}

export function membershipPlace(i: PlaceIn): { card: 'grey' | 'real' | 'none'; ageLine: 'none' | 'empty' | 'words' | 'inButtons' } {
  if (i.shown === 'nothing') return { card: i.gateOpen && !i.answered ? 'grey' : 'none', ageLine: 'none' };
  if (i.shown === 'fresh') return { card: 'real', ageLine: i.lineKept && !i.buttonsKept ? 'empty' : 'none' };
  const words = i.offline || !i.freshCopy || i.sinceAskMs >= AGE_LINE_MS;
  if (i.buttonsKept) return { card: 'real', ageLine: words ? 'inButtons' : 'none' };
  return { card: 'real', ageLine: words ? 'words' : 'empty' };
}

/** The empty place of an age line, as high as its words: the one of an earlier day takes two lines on a phone. */
export function ageRoom(line: string): string {
  return line.length > 40 ? ' \n ' : ' ';
}

/**
 * Pause or renew, the report and the payment act at the gym: only on the gym's own answer, never on a kept copy.
 * F123: a pass member (FITPASS, cultpass...) has no plan to pause or renew.
 */
export function membershipPanels(i: { shown: MembershipKind; member: boolean; pass: boolean }): { plan: boolean; report: boolean; pay: boolean } {
  const act = i.shown === 'fresh' && i.member;
  return { plan: act && !i.pass, report: act, pay: act };
}
