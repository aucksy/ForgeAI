/**
 * F147 Bring a friend (4 Nov 2026). A member shares an invite link from the MettleUp app; the friend's
 * form lands in Enquiries as an ordinary enquiry with a `referral` (supabase 0056 friend_invite_send).
 * When the owner makes that friend a member, the panel offers to add the free days the owner set in
 * Settings -> Member app to the member who brought them: ONE tap by the owner, never by itself.
 *
 * PURE (no screen code, no storage): reading the referral defensively, the Settings number, and what the
 * thank-you would do (which plan, the new last day), or why it cannot.
 */

import type { CrmSnapshot } from '../data/adapter';
import type { DateISO, Enquiry, EnquiryInvitedAgain, EnquiryReferral, Member, Membership } from '../types';
import { addDays } from './dates';
import { extensionLine, SERVER_REWARD, type ExtensionLine } from './membership';
import { isPtMembership } from './pt';

/** Most free days the owner can set for one friend. */
export const FRIEND_DAYS_MAX = 60;

const tidy = (name: string): string => name.replace(/\s+/g, ' ').trim();
const sameName = (a: string, b: string): boolean => tidy(a).toLowerCase() === tidy(b).toLowerCase();

/** R-1207 (D18): the last six letters and digits of the enquiry's id. A name can be the same or be corrected; the id cannot. */
export const friendMarkOf = (enquiryId: string): string => enquiryId.replace(/[^A-Za-z0-9]/g, '').slice(-6);

/** The note's reason on the plan: "+7 days (Reward - Bring a friend: Ravi Kumar #a1b2c3): 2026-11-30 -> 2026-12-07". PURE. */
export function friendRewardReason(friendName: string, enquiryId: string): string {
  return `Reward - Bring a friend: ${tidy(friendName)} #${friendMarkOf(enquiryId)}`;
}

/** R-1207: the enquiry's mark in a note's reason, or null (an old line has none). PURE. */
export function friendMarkIn(reason: string): string | null {
  return /^Reward - Bring a friend: .* #([A-Za-z0-9]{1,6})$/.exec(reason)?.[1] ?? null;
}

/** The friend's name in an old line, written before the marks; null for any other reason. */
function oldLineName(reason: string): string | null {
  return friendMarkIn(reason) === null ? (/^Reward - Bring a friend: (.*)$/.exec(reason)?.[1] ?? null) : null;
}

/** R-1207: the notes without the marks, for the places that show a plan's notes. The days and the name stay. PURE. */
export function withoutFriendMark(notes: string): string {
  return notes
    .split('\n')
    .map((line) => line.replace(/^(\+\d+ days \(Reward - Bring a friend: .*) #[A-Za-z0-9]{1,6}(\): )/, '$1$2'))
    .join('\n');
}

const TIMES = ['morning', 'afternoon', 'evening', 'any'] as const;

/** The enquiry's referral, or null for one the desk typed (or a damaged one). PURE. */
export function referralOf(e: Pick<Enquiry, 'referral'> | null | undefined): EnquiryReferral | null {
  const r = e?.referral as unknown;
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const x = r as Record<string, unknown>;
  const by = typeof x.by === 'string' ? x.by.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  if (!by) return null;
  const memberId = typeof x.memberId === 'string' && x.memberId.trim() ? x.memberId.trim() : null;
  const time = TIMES.find((t) => t === x.time) ?? null;
  const g = x.rewardGiven as Record<string, unknown> | null | undefined;
  const rewardGiven =
    g && typeof g === 'object' && typeof g.days === 'number' && typeof g.membershipId === 'string' && typeof g.on === 'string'
      ? { days: g.days, membershipId: g.membershipId, on: g.on as DateISO }
      : null;
  return { by, memberId, time, rewardGiven };
}

/**
 * R-539 (0085): the note on an open enquiry a member invited again, or null. PURE.
 * The words: "Invited again by Asha Rao, best time to train: Evening".
 */
export function invitedAgainOf(e: Pick<Enquiry, 'invitedAgain'> | null | undefined): EnquiryInvitedAgain | null {
  const r = e?.invitedAgain as unknown;
  if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
  const x = r as Record<string, unknown>;
  const by = typeof x.by === 'string' ? x.by.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  if (!by) return null;
  const time = TIMES.find((t) => t === x.time) ?? 'any';
  const at = typeof x.at === 'number' && Number.isFinite(x.at) ? x.at : 0;
  return { v: 1, by, time, at };
}

const TIME_WORDS: Record<EnquiryInvitedAgain['time'], string> = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening', any: 'Any time' };

/** The row's line, as an English key and its values (for t()). PURE. */
export function invitedAgainWords(x: EnquiryInvitedAgain): { key: string; vars: { by: string; time: string } } {
  return { key: 'Invited again by {by}, best time to train: {time}', vars: { by: x.by, time: TIME_WORDS[x.time] } };
}

/** The gym's free days per friend, 1..60, or null when it is off. PURE. */
export function friendRewardDays(gym: { friendRewardDays?: number | null } | null | undefined): number | null {
  const d = gym?.friendRewardDays;
  return typeof d === 'number' && Number.isInteger(d) && d >= 1 && d <= FRIEND_DAYS_MAX ? d : null;
}

export type DaysCheck = { ok: true; days: number | null } | { ok: false; message: string };

/** The Settings box: empty or 0 = off (null); else a whole number 1..60. PURE. */
export function checkFriendDays(text: string): DaysCheck {
  const s = text.trim();
  if (s === '') return { ok: true, days: null };
  if (!/^\d{1,3}$/.test(s) || Number(s) > FRIEND_DAYS_MAX) {
    return { ok: false, message: 'Type a whole number of days from 1 to 60, or leave it empty.' };
  }
  const n = Number(s);
  return { ok: true, days: n === 0 ? null : n };
}

/** What the owner's thank-you would do for one enquiry, or why it cannot (yet). */
export type FriendReward =
  /** Not a referral, not joined yet, or the gym gives no free days. Nothing to show. */
  | { kind: 'none' }
  | { kind: 'given'; by: string; days: number }
  /** The member who shared the link is not matched to the gym's list (or was removed from it). */
  | { kind: 'no_member'; by: string; days: number }
  /** They have no gym plan running today or later: nothing to add the days to. */
  | { kind: 'no_plan'; by: string; days: number; member: Member }
  | {
      kind: 'ready';
      by: string;
      days: number;
      member: Member;
      membership: Membership;
      newEnd: DateISO;
      reason: string;
      /** R-1207: days given by hand after the friend joined: the owner is asked whether they were the thank-you. */
      byHand: ByHand | null;
    };

/** R-1207: extra days given by hand. `at`: when (ms), or null when the plan does not say it. */
export interface ByHand {
  days: number;
  at: number | null;
  membershipId: string;
}

/**
 * The plan the days go on: the member's gym plan (not a PT pack, not cancelled) that ends last, and
 * only if it runs today or later. Same rule as the member page's "Freeze / extra days". PURE.
 */
export function rewardPlanFor(memberships: readonly Membership[], memberId: string, today: DateISO): Membership | null {
  const mine = memberships
    .filter((m) => m.memberId === memberId && !m.cancelled && !isPtMembership(m))
    .sort((a, b) => (a.endsOn < b.endsOn ? 1 : a.endsOn > b.endsOn ? -1 : 0));
  const last = mine[0];
  return last && last.endsOn >= today ? last : null;
}

type Friend = Pick<Enquiry, 'id' | 'name'>;
type FriendRow = Pick<Enquiry, 'id' | 'name' | 'status' | 'referral'>;

const extensionsOf = (m: Pick<Membership, 'notes'>): ExtensionLine[] =>
  (m.notes ?? '').split('\n').map(extensionLine).filter((x): x is ExtensionLine => x !== null);

/** True when the same member brought another friend with this name, who joined too. */
function hasNamesake(enquiries: readonly FriendRow[], memberId: string, e: Friend): boolean {
  return enquiries.some((x) => x.id !== e.id && x.status === 'joined' && referralOf(x)?.memberId === memberId && sameName(x.name, e.name));
}

/**
 * R-1207 (D18): this friend's thank-you on a plan of the member (a cancelled one too), or null. The mark of the enquiry
 * tells it. An old line without a mark counts only while no other joined friend of this member has the same name. PURE.
 */
export function rewardLineFor(
  memberships: readonly Membership[],
  enquiries: readonly FriendRow[],
  memberId: string,
  e: Friend,
): { membership: Membership; days: number } | null {
  const mark = friendMarkOf(e.id);
  const oldCounts = !hasNamesake(enquiries, memberId, e);
  for (const membership of memberships) {
    if (membership.memberId !== memberId) continue;
    for (const line of extensionsOf(membership)) {
      const old = oldLineName(line.reason);
      if (friendMarkIn(line.reason) === mark || (oldCounts && old !== null && sameName(old, e.name))) return { membership, days: line.days };
    }
  }
  return null;
}

/** True when a plan's notes already carry this friend's thank-you (a second tap after a lost save, or another desk). PURE. */
export function alreadyRewarded(memberships: readonly Membership[], enquiries: readonly FriendRow[], memberId: string, e: Friend): boolean {
  return rewardLineFor(memberships, enquiries, memberId, e) !== null;
}

const HOUR_MS = 3_600_000;
/** Never a thank-you: a freeze with no words of the owner, or a pause approved from the app. */
const PLAIN_FREEZE = /^Freeze( - (medical|travel))?$/;

/**
 * R-1207 (D18): extra days somebody gave this member by hand since [since] that can be the thank-you for this friend, or
 * null. One hour before counts too: the desk's clock may be slow (as handPauseFor, planRequests.ts). Only the last line
 * of a plan has a date (`extraDaysAt`); an earlier one comes back with `at: null`. PURE.
 */
export function daysByHand(
  memberships: readonly Membership[],
  enquiries: readonly FriendRow[],
  e: Friend,
  memberId: string,
  since: number,
): ByHand | null {
  const namesake = hasNamesake(enquiries, memberId, e);
  let best: { byHand: ByHand; given: number } | null = null;
  for (const m of memberships) {
    const given = m.extraDaysAt;
    if (m.memberId !== memberId || m.cancelled || isPtMembership(m) || typeof given !== 'number' || given < since - HOUR_MS) continue;
    // The server's own rewards leave `extraDaysAt` alone.
    const lines = extensionsOf(m).filter((l) => !SERVER_REWARD.test(l.reason));
    let hand = lines.filter((l) => {
      if (PLAIN_FREEZE.test(l.reason) || l.reason.includes('app #')) return false;
      if (!l.reason.startsWith('Reward - Bring a friend')) return true;
      // An old line of this name, and two friends have it: nobody can tell for which of the two it was.
      const old = oldLineName(l.reason);
      return namesake && old !== null && sameName(old, e.name);
    });
    // Days that already answered another friend are not offered again.
    const used = new Set<ExtensionLine>();
    for (const x of enquiries) {
      const answer = x.id === e.id ? null : referralOf(x)?.rewardGiven;
      if (!answer || answer.membershipId !== m.id || lines.some((l) => friendMarkIn(l.reason) === friendMarkOf(x.id))) continue;
      const free = (l: ExtensionLine) => l.days === answer.days && !used.has(l);
      const own = lines.find((l) => {
        const old = oldLineName(l.reason);
        return free(l) && old !== null && sameName(old, x.name);
      });
      const line = own ?? hand.filter(free).pop();
      if (line) used.add(line);
    }
    hand = hand.filter((l) => !used.has(l));
    const pick = hand[hand.length - 1];
    if (!pick) continue;
    const at = pick === lines[lines.length - 1] ? given : null;
    // One with a date first, then the newest.
    const better = !best || ((at !== null) === (best.byHand.at !== null) ? given > best.given : at !== null);
    if (better) best = { byHand: { days: pick.days, at, membershipId: m.id }, given };
  }
  return best ? best.byHand : null;
}

export function friendReward(
  e: Enquiry,
  snapshot: Pick<CrmSnapshot, 'gym' | 'members' | 'memberships' | 'enquiries'>,
  today: DateISO,
): FriendReward {
  const r = referralOf(e);
  if (!r || e.status !== 'joined') return { kind: 'none' };
  if (r.rewardGiven) return { kind: 'given', by: r.by, days: r.rewardGiven.days };
  const days = friendRewardDays(snapshot.gym);
  if (!days) return { kind: 'none' };
  const member = r.memberId ? snapshot.members.find((m) => m.id === r.memberId && !m.archived) : undefined;
  if (!member) return { kind: 'no_member', by: r.by, days };
  const membership = rewardPlanFor(snapshot.memberships, member.id, today);
  if (!membership) return { kind: 'no_plan', by: r.by, days, member };
  const enquiries = snapshot.enquiries ?? [];
  // From the later of the two days, so a friend who came back after years does not bring old days up.
  const since = Math.max(e.createdAt, snapshot.members.find((m) => m.id === e.memberId)?.createdAt ?? 0);
  return {
    kind: 'ready',
    by: r.by,
    days,
    member,
    membership,
    newEnd: addDays(membership.endsOn, days),
    reason: friendRewardReason(e.name, e.id),
    byHand: alreadyRewarded(snapshot.memberships, enquiries, member.id, e) ? null : daysByHand(snapshot.memberships, enquiries, e, member.id, since),
  };
}
