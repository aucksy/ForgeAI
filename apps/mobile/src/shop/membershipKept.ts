/**
 * "My membership"'s last answer, kept on the phone per member ({ memberId, answer, at }), so the card
 * still shows at the gym with no signal and the gym reminders (gymReminders.ts) can be set from it.
 * Leave the gym and Erase all data remove it. Moved out of MembershipCard.tsx (R-86) unchanged.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { GymJobStopped } from './gymJobStopped';
import { MEMBERSHIP_STORAGE_KEY, membershipFromRow, membershipToRow, type MembershipAnswer } from './membership';

let turn: Promise<unknown> = Promise.resolve();
/** The two writers below read the kept answer first: one after the other, so neither puts an older one back. */
function inTurn<T>(job: () => Promise<T>): Promise<T> {
  const mine = turn.then(job);
  turn = mine.catch(() => undefined); // the caller of `mine` says what went wrong
  return mine;
}

/** `planRoom` (R-1287): how high "Pause my plan" and "Renew my plan" stood in the card; 0 = nothing known. */
export async function readKeptMembership(memberId: string): Promise<{ answer: MembershipAnswer; at: number; planRoom: number } | null> {
  try {
    const raw = await AsyncStorage.getItem(MEMBERSHIP_STORAGE_KEY);
    const v: unknown = raw ? JSON.parse(raw) : null;
    if (!v || typeof v !== 'object') return null;
    const o = v as { memberId?: unknown; answer?: unknown; at?: unknown; planRoom?: unknown };
    if (o.memberId !== memberId || typeof o.at !== 'number') return null;
    const answer = membershipFromRow(o.answer);
    return answer ? { answer, at: o.at, planRoom: roomFrom(o.planRoom) } : null;
  } catch (e) {
    console.warn('[ForgeErr] membership: reading the kept answer', e);
    return null;
  }
}

/** A height that a card can have; anything else counts as unknown. PURE. */
export function roomFrom(v: unknown): number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 600 ? Math.round(v) : 0;
}

/**
 * R-1287: the plan's buttons stood this high, so the next visit keeps their place from its first picture and nothing in
 * the card or under it moves when the gym answers. It lives in the kept answer: it goes with it.
 */
export async function keepPlanRoom(memberId: string, height: number, stillMine?: () => Promise<void>): Promise<void> {
  try {
    await inTurn(async () => {
      const raw = await AsyncStorage.getItem(MEMBERSHIP_STORAGE_KEY);
      const v: unknown = raw ? JSON.parse(raw) : null;
      if (!v || typeof v !== 'object' || (v as { memberId?: unknown }).memberId !== memberId) return;
      const planRoom = roomFrom(height);
      if (roomFrom((v as { planRoom?: unknown }).planRoom) === planRoom) return;
      await stillMine?.();
      await AsyncStorage.setItem(MEMBERSHIP_STORAGE_KEY, JSON.stringify({ ...v, planRoom }));
    });
  } catch (e) {
    if (e instanceof GymJobStopped) return; // not a fault: another gym or account is there now
    console.warn('[ForgeErr] membership: keeping the place of the buttons', e);
  }
}

let knownNow: (() => void) | null = null;
/** R-1208: `f` runs when the gym knows this member for the first time (she verified, or the desk added her). One listener. */
export function onGymKnowsMember(f: () => void): void {
  knownNow = f;
}

/**
 * True when the answer kept before had her desk request waiting (1b, `deskAsk`) and the new one says she is a member:
 * the desk added her. PURE.
 */
export function deskAddedHer(before: MembershipAnswer | null | undefined, now: MembershipAnswer): boolean {
  return !!before && !before.ok && !!before.deskAsk && now.ok;
}

/**
 * Keep the newest answer. R-1099 F445 (design W6, critic A2): every reader saves through here (syncGymReminders,
 * PlanEndsCard, MembershipCard, shop/deskAskFront.ts), so whichever reads first after the desk added her shows the
 * Workout tab's "Your {gym} membership is verified." card. `quiet` (MembershipCard, read on the Gym tab itself, W9):
 * no card. `stillMine` (R-1132, gymJob.beginGymJob, taken before the gym was asked): when the phone, the account or
 * the gym changed since then, nothing more is kept, noted or shown.
 */
export async function keepMembership(memberId: string, answer: MembershipAnswer, opts?: { quiet?: boolean; stillMine?: () => Promise<void> }): Promise<void> {
  try {
    // Kept in the server's own shape, so the same reader checks it when it is read back. R-1014: every field
    // (waiting, declined, the desk), so the offline card says what the online one said.
    const raw = membershipToRow(answer);
    const kept = await inTurn(async () => {
      const was = await readKeptMembership(memberId);
      await opts?.stillMine?.();
      await AsyncStorage.setItem(MEMBERSHIP_STORAGE_KEY, JSON.stringify({ memberId, answer: raw, at: Date.now(), ...(was?.planRoom ? { planRoom: was.planRoom } : null) }));
      return was;
    });
    const before = opts?.quiet ? null : kept;
    // F56 MettleUp Plus (R-461): a plan or pass on the gym's list gives every feature free.
    const { noteMembership } = await import('@/plan/memberPlanStore');
    // The card's module brings most of the app with it: only when there is a card to show, and before the last look.
    const card = deskAddedHer(before?.answer, answer) ? await import('./verifiedNote') : null;
    await opts?.stillMine?.();
    noteMembership(memberId, answer);
    if (answer.ok && !kept?.answer.ok) knownNow?.();
    card?.showVerifiedNote(answer.gymName);
  } catch (e) {
    if (e instanceof GymJobStopped) return; // not a fault: the next look asks for the one that is there now
    console.warn('[ForgeErr] membership: keeping the answer', e);
  }
}
