/**
 * R-1059 review fix (15 Dec 2026, money): a gym SWITCH never cancels her open orders at the old gym before a join that
 * can still fail. Before this fix, the held switch cancelled the old gym's orders after her WhatsApp proof and only
 * then tried the join; an empty name, a withdrawn code or a new gym that did not answer left her orders cancelled
 * while she stayed at the old gym.
 *
 * Order now: (1) the name is there, (2) the new gym answers and its code is still in use, (3) only then the old gym's
 * open orders are cancelled, (4) the join, which lets the old gym go (gymActions.joinFromInvite).
 *
 * Why not "join first, cancel after": the join hands the phone to the NEW gym and lets the old one go at once (the old
 * member key is dropped by joinFromInvite). The cancel needs the old key and may fail (no signal, the desk made the
 * order ready); the leave rule (UAT U-G1) is that a cancel that fails never leaves. Joining first would break that
 * rule and could leave an order open at a gym she can no longer see. So the checks that can fail run first instead.
 * What is left is a server error in the very join after the gym just answered: rare, and she had agreed to the cancel.
 *
 * PURE apart from the calls handed in, so the order is tested without the app (test/onboarding/r1059SwitchOrders).
 */
import { cleanMemberName, joinErrorText, switchReachWords, type GymError, type GymPreview } from '@/shop/gym';

/** The words when a switch has no name: the same words the normal join shows (gymActions.joinGym). */
export function switchNameWords(rawName: string): string | null {
  return cleanMemberName(rawName) ? null : joinErrorText({ kind: 'EMPTY' });
}

export type PreviewAnswer = { ok: true; data: GymPreview | null } | { ok: false; error: GymError };

export interface SwitchJoinSteps {
  name: string;
  fromGym: string;
  toGym: string;
  /** Ask the new gym (gymApi.apiPreview with its code). */
  preview: () => Promise<PreviewAnswer>;
  /** Cancel the old gym's open orders (leaveFlow.settleSwitchOrders). False = not cancelled; nothing else happens. */
  settle: () => Promise<boolean>;
  /** The join that lets the old gym go (gymActions.joinFromInvite). Null = joined; else its words. */
  join: () => Promise<string | null>;
}

export type SwitchJoinResult = { kind: 'joined' } | { kind: 'words'; words: string } | { kind: 'on-hold' };

/** The switch's join after the proof: every check that can fail BEFORE any order is cancelled. */
export async function switchJoin(s: SwitchJoinSteps): Promise<SwitchJoinResult> {
  const noName = switchNameWords(s.name);
  if (noName) return { kind: 'words', words: noName };
  const reach = switchReachWords(await s.preview(), s.fromGym, s.toGym);
  if (reach) return { kind: 'words', words: reach };
  if (!(await s.settle())) return { kind: 'on-hold' };
  const words = await s.join();
  return words ? { kind: 'words', words } : { kind: 'joined' };
}
