/**
 * join-one-journey F477 (design-answers.md D2): where the page of a gym's link (shop/InviteScreen) goes when it opens for
 * a member who is in that gym already. A join that waited for the desk must never end on "You're already in {gym}": the
 * page asks the gym once and lands her on the Workout tab, on the Gym tab with her waiting card, or on a fresh join.
 * No internet or no answer in time changes nothing: the page stays as it was, and nothing that is saved goes.
 * No imports of the phone, so every rule is tested as it is (test/shop/inviteLanding.test.ts).
 */
import type { InviteStanding } from './gym';
import type { DeskRead } from './membership';

/** The page waits this long for the gym's answer; a late "she is in" still lands through shop/deskAskFront. */
export const OPEN_READ_MS = 5000;

/** What the page does after the read. 'stay' = the page as it is. */
export type InviteEnd = 'verified' | 'gymTab' | 'joinAgain' | 'stay';

export interface InviteAsksIn {
  standing: InviteStanding;
  /** A join on this page shows its own cards (joinVerified.inviteProgress). */
  progress: boolean;
  /** The phone keeps a join of this gym that went through and never ended (gymFirstApi.readSavedHeld). */
  savedJoined: boolean;
  /** The kept membership answer says that her request waits at the desk. */
  deskAsk: boolean;
  /** This gym's "Your {gym} membership is verified." card was asked for in this run (verifiedNote.verifiedShown). */
  shown: boolean;
}

/** Does something wait, so that the page asks before it draws "You're already in"? PURE. */
export function inviteAsks(i: InviteAsksIn): boolean {
  return i.standing === 'same' && !i.progress && !i.shown && (i.savedJoined || i.deskAsk);
}

/** Each answer of the gym has one end. PURE. */
export function inviteLanding(read: DeskRead): InviteEnd {
  if (read === 'in') return 'verified';
  if (read === 'waiting') return 'gymTab';
  if (read === 'gone') return 'joinAgain';
  return 'stay';
}

export interface OpenInviteDeps {
  /** What the phone keeps about her join. */
  saved: () => Promise<{ savedJoined: boolean; deskAsk: boolean }>;
  shown: () => boolean;
  read: () => Promise<DeskRead>;
  /** The page's spinner: on while something waits and the gym is asked. */
  waiting: (on: boolean) => void;
  limitMs: number;
}

/** The answer, or 'noAnswer' after `ms`. */
async function inTime(read: Promise<DeskRead>, ms: number): Promise<DeskRead> {
  let t: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      read,
      new Promise<DeskRead>((done) => {
        t = setTimeout(() => done('noAnswer'), ms);
      }),
    ]);
  } finally {
    if (t) clearTimeout(t);
  }
}

/**
 * One opening of the page: the end it has. With a request that waits: the spinner and one read. With none: the page
 * shows at once and one read runs behind it, where only "the gym removed this join" changes the page; none at the gate
 * (`checkIn`), where she needs "Check in now". Never throws.
 */
export async function openInvite(i: { standing: InviteStanding; progress: boolean; checkIn: boolean }, d: OpenInviteDeps): Promise<InviteEnd> {
  if (i.standing !== 'same' || i.progress) return 'stay';
  let asks = false;
  try {
    asks = inviteAsks({ standing: i.standing, progress: i.progress, ...(await d.saved()), shown: d.shown() });
  } catch (e) {
    console.warn('[ForgeErr] invite page: what the phone keeps about the join could not be read', e);
  }
  if (!asks && i.checkIn) return 'stay';
  if (asks) d.waiting(true);
  try {
    if (!asks) return inviteLanding(await d.read()) === 'joinAgain' ? 'joinAgain' : 'stay';
    const end = inviteLanding(await inTime(d.read(), d.limitMs));
    // The read at the app's front was faster: its card is up, and the page leaves by that (verifiedMeanwhile).
    if (end === 'verified' && d.shown()) return 'stay';
    return end === 'gymTab' && i.checkIn ? 'stay' : end;
  } catch (e) {
    console.warn('[ForgeErr] invite page: the gym could not be asked', e);
    return 'stay';
  } finally {
    if (asks) d.waiting(false);
  }
}

const sameGym = (a: string | null, b: string | null): boolean => !!a?.trim() && a.trim().toLowerCase() === b?.trim().toLowerCase();

/**
 * Another reader (shop/deskAskFront, the proof of Find my gym) found the add while the page says "You're already in":
 * this gym's verified card appeared after the page opened. A card that was open before moves nothing (she scanned the
 * QR again to check in). PURE.
 */
export function verifiedMeanwhile(i: { before: string | null; now: string | null; gym: string | null; standing: InviteStanding | null; progress: boolean }): boolean {
  return i.standing === 'same' && !i.progress && sameGym(i.now, i.gym) && !sameGym(i.before, i.gym);
}
