/** F147 Bring a friend: the referral on an enquiry, the Settings number and the owner's thank-you. */
import { describe, expect, it } from 'vitest';

import {
  alreadyRewarded,
  invitedAgainOf,
  invitedAgainWords,
  checkFriendDays,
  daysByHand,
  friendMarkIn,
  friendReward,
  friendRewardDays,
  friendRewardReason,
  referralOf,
  rewardLineFor,
  rewardPlanFor,
  withoutFriendMark,
} from '../../src/crm/logic/referrals';
import { extensionLine } from '../../src/crm/logic/membership';
import type { Enquiry, Member, Membership } from '../../src/crm/types';

const TODAY = '2026-11-04';

const member = (id: string): Member => ({ id, gymId: 'g', fullName: 'Asha Rao', phone: '+919876505601', archived: false }) as Member;
const plan = (id: string, memberId: string, endsOn: string, over: Partial<Membership> = {}): Membership =>
  ({ id, gymId: 'g', memberId, planId: 'p', planName: 'Monthly', startsOn: '2026-10-01', endsOn, cancelled: false, notes: null, ...over }) as Membership;
const enquiry = (over: Partial<Enquiry> = {}): Enquiry =>
  ({
    id: 'friend-1',
    gymId: 'g',
    name: 'Ravi Kumar',
    phone: '+919876505611',
    interest: 'Best time to train: Evening',
    followUpOn: TODAY,
    status: 'joined',
    memberId: 'm-ravi',
    source: 'friend',
    referral: { by: 'Asha Rao', memberId: 'm-asha', time: 'evening' },
    createdAt: 1,
    updatedAt: 2,
    ...over,
  }) as Enquiry;

describe('the referral on an enquiry', () => {
  it('reads what the gym server wrote, tidied', () => {
    expect(referralOf(enquiry())).toEqual({ by: 'Asha Rao', memberId: 'm-asha', time: 'evening', rewardGiven: null });
    expect(referralOf(enquiry({ referral: { by: '  Bina   S ', memberId: null } as never }))).toEqual({ by: 'Bina S', memberId: null, time: null, rewardGiven: null });
  });
  it('a desk-typed enquiry, or a damaged one, has none', () => {
    expect(referralOf(enquiry({ referral: undefined }))).toBeNull();
    expect(referralOf(enquiry({ referral: { by: ' ', memberId: 'x' } as never }))).toBeNull();
    expect(referralOf(enquiry({ referral: 'Asha' as never }))).toBeNull();
    expect(referralOf(null)).toBeNull();
  });
});

describe('the Settings number', () => {
  it('empty or 0 is off; 1 to 60 whole days; anything else names the rule', () => {
    expect(checkFriendDays('')).toEqual({ ok: true, days: null });
    expect(checkFriendDays(' 0 ')).toEqual({ ok: true, days: null });
    expect(checkFriendDays('7')).toEqual({ ok: true, days: 7 });
    expect(checkFriendDays('60')).toEqual({ ok: true, days: 60 });
    for (const bad of ['61', '2.5', '-3', 'seven']) {
      expect(checkFriendDays(bad)).toEqual({ ok: false, message: 'Type a whole number of days from 1 to 60, or leave it empty.' });
    }
    expect(friendRewardDays({ friendRewardDays: 7 })).toBe(7);
    expect(friendRewardDays({ friendRewardDays: 0 })).toBeNull();
    expect(friendRewardDays({ friendRewardDays: 90 })).toBeNull();
    expect(friendRewardDays({})).toBeNull();
  });
});

describe('the owner’s thank-you', () => {
  const snap = (days: number | null, memberships: Membership[], members = [member('m-asha')]) => ({
    gym: { gymId: 'g', name: 'Iron Temple', joinCode: 'X', phone: null, address: null, gstin: null, createdAt: 0, friendRewardDays: days },
    members,
    memberships,
    enquiries: [] as Enquiry[],
  });

  it('ready: the gym plan that ends last moves on by the days, with a note the member page reads', () => {
    const r = friendReward(enquiry(), snap(7, [plan('a', 'm-asha', '2026-11-30'), plan('pt', 'm-asha', '2027-01-01', { ptSessions: 10 } as never)]), TODAY);
    expect(r.kind).toBe('ready');
    if (r.kind !== 'ready') return;
    expect(r.membership.id).toBe('a');
    expect(r.newEnd).toBe('2026-12-07');
    expect(r.days).toBe(7);
    expect(r.reason).toBe('Reward - Bring a friend: Ravi Kumar #riend1');
    expect(r.byHand).toBeNull();
    // The note extendMembership writes is read back as an ordinary "extra days" line.
    expect(extensionLine(`+7 days (${r.reason}): 2026-11-30 -> 2026-12-07`)).toEqual({ days: 7, reason: r.reason, from: '2026-11-30', to: '2026-12-07' });
  });

  it('nothing to show: not joined yet, no referral, or the gym gives no free days', () => {
    expect(friendReward(enquiry({ status: 'open' }), snap(7, [plan('a', 'm-asha', '2026-11-30')]), TODAY).kind).toBe('none');
    expect(friendReward(enquiry({ referral: null }), snap(7, [plan('a', 'm-asha', '2026-11-30')]), TODAY).kind).toBe('none');
    expect(friendReward(enquiry(), snap(null, [plan('a', 'm-asha', '2026-11-30')]), TODAY).kind).toBe('none');
  });

  it('given once: says so, and never offers again', () => {
    const e = enquiry({ referral: { by: 'Asha Rao', memberId: 'm-asha', rewardGiven: { days: 7, membershipId: 'a', on: TODAY } } });
    expect(friendReward(e, snap(10, [plan('a', 'm-asha', '2026-12-07')]), TODAY)).toEqual({ kind: 'given', by: 'Asha Rao', days: 7 });
  });

  it('cannot: the member is not on the list (or archived), or has no plan running', () => {
    expect(friendReward(enquiry({ referral: { by: 'Bina', memberId: null } }), snap(7, []), TODAY).kind).toBe('no_member');
    expect(friendReward(enquiry(), snap(7, [], [{ ...member('m-asha'), archived: true }]), TODAY).kind).toBe('no_member');
    expect(friendReward(enquiry(), snap(7, [plan('a', 'm-asha', '2026-11-03')]), TODAY).kind).toBe('no_plan');
    expect(friendReward(enquiry(), snap(7, [plan('a', 'm-asha', '2026-12-30', { cancelled: true })]), TODAY).kind).toBe('no_plan');
  });

  it('the plan rule: a later plan wins; one ending today still counts', () => {
    const list = [plan('old', 'm-asha', '2026-11-04'), plan('next', 'm-asha', '2026-12-04'), plan('x', 'other', '2027-01-01')];
    expect(rewardPlanFor(list, 'm-asha', TODAY)?.id).toBe('next');
    expect(rewardPlanFor([plan('old', 'm-asha', '2026-11-04')], 'm-asha', TODAY)?.id).toBe('old');
  });

  it('a second tap after a lost save finds the note already on the plan', () => {
    const e = enquiry();
    const line = `+7 days (${friendRewardReason('Ravi  Kumar', e.id)}): 2026-11-30 -> 2026-12-07`;
    expect(alreadyRewarded([plan('a', 'm-asha', '2026-12-07', { notes: `Paid cash\n${line}` })], [e], 'm-asha', e)).toBe(true);
    // The line of before R-1207, without a mark.
    const old = '+7 days (Reward - Bring a friend: Ravi Kumar): 2026-11-30 -> 2026-12-07';
    expect(alreadyRewarded([plan('a', 'm-asha', '2026-12-07', { notes: old })], [e], 'm-asha', e)).toBe(true);
    expect(alreadyRewarded([plan('a', 'm-asha', '2026-12-07', { notes: old })], [e], 'm-asha', { ...e, name: 'Ravi K' })).toBe(false);
  });
});

describe('R-1207 (D18): free days given by hand', () => {
  const JOINED = Date.parse('2026-11-04T12:00:00+05:30');
  const HOUR = 3_600_000;
  const RAVI = 'friend-0123456789abcdef0123456789a1b2c3';
  const SITA = 'friend-0123456789abcdef0123456789d4e5f6';
  const ravi = (over: Partial<Enquiry> = {}) => enquiry({ id: RAVI, createdAt: JOINED, ...over });
  const sita = (over: Partial<Enquiry> = {}) => enquiry({ id: SITA, name: 'Sita Rao', memberId: 'm-sita', createdAt: JOINED, ...over });
  const line = (days: number, reason: string) => `+${days} days (${reason}): 2026-11-30 -> 2026-12-07`;
  /** A plan whose last extra days were given two hours after the friend joined. */
  const given = (reasons: (readonly [number, string])[], over: Partial<Membership> = {}) =>
    plan('a', 'm-asha', '2026-12-07', { extraDaysAt: JOINED + 2 * HOUR, notes: ['Paid cash', ...reasons.map(([d, r]) => line(d, r))].join('\n'), ...over });
  const answered = (days: number) => ({ by: 'Asha Rao', memberId: 'm-asha', rewardGiven: { days, membershipId: 'a', on: TODAY } });
  const ask = (plans: Membership[], enquiries: Enquiry[] = [ravi()], e: Enquiry = enquiries[0]!) => daysByHand(plans, enquiries, e, 'm-asha', JOINED);

  it('the mark is the end of the enquiry id, and is read back', () => {
    expect(friendRewardReason('Ravi  Kumar', RAVI)).toBe('Reward - Bring a friend: Ravi Kumar #a1b2c3');
    expect(friendMarkIn('Reward - Bring a friend: Ravi Kumar #a1b2c3')).toBe('a1b2c3');
    expect(friendMarkIn('Reward - Bring a friend: Ravi Kumar')).toBeNull();
    expect(friendMarkIn('Freeze - asked in the app (app #1a2b3c4d)')).toBeNull();
  });

  it('given already: the mark counts, not the name; an old line counts with one friend of this name, not with two', () => {
    const marked = [given([[7, friendRewardReason('Ravi Kumar', RAVI)]])];
    const twin = sita({ name: 'ravi  kumar' });
    expect(alreadyRewarded(marked, [ravi()], 'm-asha', ravi({ name: 'Ravi Kumaar' }))).toBe(true);
    expect(alreadyRewarded(marked, [ravi(), twin], 'm-asha', twin)).toBe(false);
    expect(rewardLineFor(marked, [ravi()], 'm-asha', ravi())).toMatchObject({ days: 7, membership: { id: 'a' } });
    // A cancelled plan counts too.
    expect(alreadyRewarded([{ ...marked[0]!, cancelled: true }], [ravi()], 'm-asha', ravi())).toBe(true);
    const old = [given([[7, 'Reward - Bring a friend: Ravi Kumar']])];
    expect(alreadyRewarded(old, [ravi()], 'm-asha', ravi())).toBe(true);
    expect(alreadyRewarded(old, [ravi(), sita()], 'm-asha', ravi())).toBe(true);
    expect(alreadyRewarded(old, [ravi(), twin], 'm-asha', ravi())).toBe(false);
    // The other friend of this name has not joined, or somebody else brought them.
    expect(alreadyRewarded(old, [ravi(), { ...twin, status: 'open' }], 'm-asha', ravi())).toBe(true);
    expect(alreadyRewarded(old, [ravi(), { ...twin, referral: { by: 'Bina', memberId: 'm-bina' } }], 'm-asha', ravi())).toBe(true);
  });

  it.each(['Gift - extra days', 'Freeze - brought Ravi', 'for bringing Ravi', 'extra days'])('asks about "%s", with its date', (reason) => {
    expect(ask([given([[3, reason]])])).toEqual({ days: 3, at: JOINED + 2 * HOUR, membershipId: 'a' });
  });

  it.each([
    'Freeze',
    'Freeze - medical',
    'Freeze - travel',
    'Freeze - asked in the app (app #1a2b3c4d)',
    'Reward - Workout offer Nov',
    'Reward - Gym challenge',
    'Reward - Bring a friend: Sita Rao #d4e5f6',
  ])('does not ask about "%s"', (reason) => {
    expect(ask([given([[3, reason]])])).toBeNull();
  });

  it('one hour before the friend joined still counts (a slow clock); earlier does not', () => {
    const gift = (minutes: number) => [given([[3, 'Gift - extra days']], { extraDaysAt: JOINED - minutes * 60_000 })];
    expect(ask(gift(59))?.days).toBe(3);
    expect(ask(gift(61))).toBeNull();
  });

  it('does not ask for a cancelled plan, a PT pack, another member, or days with no day known', () => {
    expect(ask([given([[3, 'Gift - extra days']], { cancelled: true })])).toBeNull();
    expect(ask([given([[3, 'Gift - extra days']], { ptSessions: 10 } as never)])).toBeNull();
    expect(ask([given([[3, 'Gift - extra days']], { memberId: 'm-bina' })])).toBeNull();
    expect(ask([given([[3, 'Gift - extra days']], { extraDaysAt: null })])).toBeNull();
    expect(ask([given([])])).toBeNull();
  });

  it('two friends: "No" for the first leaves the question for the second, without a date', () => {
    const plans = [given([[5, 'Gift - extra days'], [7, friendRewardReason('Ravi Kumar', RAVI)]])];
    expect(ask(plans, [sita(), ravi({ referral: answered(7) })])).toEqual({ days: 5, at: null, membershipId: 'a' });
  });

  it('two friends: "Yes" for the first uses the days up; a second gift is still asked about', () => {
    const list = [sita(), ravi({ referral: answered(5) })];
    expect(ask([given([[5, 'Gift - extra days']])], list)).toBeNull();
    expect(ask([given([[5, 'Gift - extra days'], [5, 'for bringing Sita']])], list)).toEqual({ days: 5, at: null, membershipId: 'a' });
  });

  it('an old line that answered another friend does not use up a gift of the same days', () => {
    const plans = [given([[7, 'Reward - Bring a friend: Ravi Kumar'], [7, 'Gift - extra days']])];
    expect(ask(plans, [sita(), ravi({ referral: answered(7) })])).toEqual({ days: 7, at: JOINED + 2 * HOUR, membershipId: 'a' });
  });

  it('a freeze after the gift: the gift, without a date', () => {
    expect(ask([given([[3, 'Gift - extra days'], [10, 'Freeze - medical']])])).toEqual({ days: 3, at: null, membershipId: 'a' });
  });

  it('an old line of this name, and two friends have it: the question', () => {
    const twin = sita({ name: 'Ravi Kumar' });
    expect(ask([given([[7, 'Reward - Bring a friend: Ravi Kumar']])], [ravi(), twin])?.days).toBe(7);
    expect(ask([given([[7, 'Reward - Bring a friend: Ravi Kumar']])], [ravi({ referral: answered(7) }), twin], twin)).toBeNull();
  });

  it('two plans: the newest days win, and days with a date win over days without', () => {
    const early = given([[3, 'Gift - extra days']], { id: 'early', extraDaysAt: JOINED + HOUR });
    const late = given([[4, 'Gift - extra days']], { id: 'late', extraDaysAt: JOINED + 3 * HOUR });
    const noDate = given([[5, 'Gift - extra days'], [9, 'Freeze']], { id: 'nodate', extraDaysAt: JOINED + 4 * HOUR });
    expect(ask([early, late])?.membershipId).toBe('late');
    expect(ask([late, early])?.membershipId).toBe('late');
    expect(ask([noDate, early])?.membershipId).toBe('early');
    expect(ask([early, noDate])?.membershipId).toBe('early');
  });

  it('counts from the later day: the enquiry, or the friend’s member record', () => {
    const plans = [given([[3, 'Gift - extra days']])];
    const reward = (enquiryAt: number, memberAt: number) => {
      const e = ravi({ createdAt: enquiryAt });
      const gym = { gymId: 'g', name: 'Iron Temple', joinCode: 'X', phone: null, address: null, gstin: null, createdAt: 0, friendRewardDays: 7 };
      const r = friendReward(e, { gym, members: [member('m-asha'), { ...member('m-ravi'), createdAt: memberAt }], memberships: plans, enquiries: [e] }, TODAY);
      return r.kind === 'ready' ? r.byHand : r.kind;
    };
    expect(reward(1, JOINED)).toEqual({ days: 3, at: JOINED + 2 * HOUR, membershipId: 'a' });
    expect(reward(1, JOINED + 5 * HOUR)).toBeNull();
    expect(reward(JOINED + 5 * HOUR, 1)).toBeNull();
  });

  it('the notes people see lose this mark and nothing else', () => {
    const notes = ['call Ravi #2', line(7, 'Reward - Bring a friend: Ravi Kumar #a1b2c3'), line(5, 'Freeze - asked in the app (app #1a2b3c4d)')];
    expect(withoutFriendMark(notes.join('\n'))).toBe([notes[0], line(7, 'Reward - Bring a friend: Ravi Kumar'), notes[2]].join('\n'));
    expect(withoutFriendMark('')).toBe('');
  });
});

describe('R-539: a member invited someone already in Enquiries (0085)', () => {
  it('reads the note defensively', () => {
    expect(invitedAgainOf({ invitedAgain: { v: 1, by: '  Asha   Rao ', time: 'evening', at: 5 } })).toEqual({ v: 1, by: 'Asha Rao', time: 'evening', at: 5 });
    expect(invitedAgainOf({ invitedAgain: { v: 1, by: 'Asha', time: 'night', at: 'x' } as never })).toEqual({ v: 1, by: 'Asha', time: 'any', at: 0 });
    for (const bad of [undefined, null, {}, { invitedAgain: null }, { invitedAgain: [] }, { invitedAgain: { by: ' ' } }, { invitedAgain: 'Asha' }]) {
      expect(invitedAgainOf(bad as never)).toBeNull();
    }
  });
  it('says who and when, in plain words', () => {
    const w = invitedAgainWords({ v: 1, by: 'Asha Rao', time: 'evening', at: 1 });
    expect(w.key.replace('{by}', w.vars.by).replace('{time}', w.vars.time)).toBe('Invited again by Asha Rao, best time to train: Evening');
    expect(invitedAgainWords({ v: 1, by: 'Asha', time: 'any', at: 1 }).vars.time).toBe('Any time');
  });
});
