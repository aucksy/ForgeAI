// R-1201 (openspec desk-lists-and-amounts, part B): "who has not come for a while" and the days of a freeze. Day 0 is the
// day the freeze is given. The numbered examples are the table in design.md. Made-up people only.
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { atRiskList, attendanceProfile, awayFacts, NO_QUIET_DAYS, patternSummary, riskBandFor, visitDays } from '../../src/crm/logic/attendance';
import { audienceMembers } from '../../src/crm/logic/audience';
import { addDays } from '../../src/crm/logic/dates';
import { buildMemberView, freezesOf } from '../../src/crm/logic/membership';
import { stoppedComingOn } from '../../src/crm/logic/ownerNumbers';
import type { Freeze, Member, Membership, Visit } from '../../src/crm/types';
import { makeMember, makeMembership, makeVisit } from './fixtures';

// The code under test reads the clock in places. Only the date is set, so timers and promises run as always (TF-097).
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-24T12:00:00+05:30') });
});

const DAY0 = '2026-12-01';
const D = (n: number): string => addDays(DAY0, n);
const noon = (n: number): number => Date.parse(`${D(n)}T12:00:00+05:30`);

/**
 * Every other day up to `last`, for two months: 7 days away puts this member on the list. With days missed among their last 8
 * visits (examples 2, 4 and "critic: 7 days") they came less than 3 times a week, so it is 10 days (F658, `usualGap`).
 */
const upTo = (last: number): number[] => Array.from({ length: 31 }, (_, i) => last - 60 + 2 * i);
const byHand = (given: number, days: number): Freeze => ({ at: noon(given), from: D(given), to: D(given + days), app: false });
const fromApp = (given: number, from: number, to: number): Freeze => ({ at: noon(given), from: D(from), to: D(to), app: true });
const plan = (from: number, to: number, freezes: Freeze[] = [], over: Partial<Membership> = {}): Membership =>
  makeMembership({ memberId: 'asha', startsOn: D(from), endsOn: D(to), ...(freezes.length > 0 ? { freezes } : {}), ...over });

interface Case {
  joined?: number;
  visits: number[];
  plans: Membership[];
}

/** Somebody else checks in each day: the register is in use. */
const REGISTER: Visit[] = Array.from({ length: 160 }, (_, i) => makeVisit({ memberId: 'filler', visitedOn: D(i - 80), checkedInAt: noon(i - 80) }));
const asha = (c: Case): Member => makeMember({ id: 'asha', fullName: 'Asha Verma', joinedOn: D(c.joined ?? -300) });
const visitsOf = (c: Case): Visit[] => c.visits.map((n) => makeVisit({ memberId: 'asha', visitedOn: D(n), checkedInAt: noon(n) }));
const rowOn = (c: Case, day: number) => stoppedComingOn([asha(c)], c.plans, [...REGISTER, ...visitsOf(c)], D(day))[0];
const profileOn = (c: Case, day: number) => attendanceProfile(asha(c), c.plans, visitsOf(c).filter((v) => v.visitedOn <= D(day)), D(day), NO_QUIET_DAYS);
const labelOn = (c: Case, day: number): string => {
  const p = profileOn(c, day);
  return patternSummary(p, riskBandFor(p)).label;
};

/** Read on EACH day: when she comes on the list and when she leaves it, "on 25". */
function listed(c: Case, to = 70): string[] {
  const out: string[] = [];
  let on = false;
  for (let day = 0; day <= to; day += 1) {
    const now = rowOn(c, day) !== undefined;
    if (now !== on) out.push(`${now ? 'on' : 'off'} ${day}`);
    on = now;
  }
  return out;
}

const LONG = (freezes: Freeze[] = []) => [plan(-300, 400, freezes)];
const MON_THU = Array.from({ length: 9 }, (_, k) => [-1 - 7 * k, -5 - 7 * k]).flat();
const TO_11 = [...upTo(-1), 1, 3, 5, 7, 9, 11];

describe('the examples of the plan, read on each day', () => {
  const rows: { name: string; visits: number[]; freezes: Freeze[]; on: string[]; without?: string[] }[] = [
    { name: '1. ill, 15 days', visits: upTo(-1), freezes: [byHand(0, 15)], on: ['on 22'], without: ['on 6'] },
    { name: '2. ill for 8 days, comes in on day -1', visits: [...upTo(-9), -1], freezes: [byHand(0, 15)], on: ['on 25'], without: ['on 9'] },
    { name: '3. a Monday and Thursday member, 7 days', visits: MON_THU, freezes: [byHand(0, 7)], on: ['on 17'], without: ['on 9'] },
    { name: '4. comes in once while ill', visits: [...upTo(-1), 5], freezes: [byHand(0, 15)], on: ['on 25'], without: ['on 15'] },
    { name: '5. really back on days 18, 19, 20', visits: [...upTo(-1), 18, 19, 20], freezes: [byHand(0, 30)], on: ['on 27'], without: ['on 6', 'off 18', 'on 27'] },
    { name: '6. days owed back, never comes again (accepted)', visits: [...upTo(-19), 0], freezes: [byHand(0, 15)], on: ['on 22'], without: ['on 7'] },
    { name: '7. days owed back, trains again', visits: [...upTo(-19), 0, 1, 2, 3], freezes: [byHand(0, 15)], on: ['on 10'], without: ['on 10'] },
    { name: '8. back since -4, days on 0, then stops (accepted)', visits: [...upTo(-20), -4, -3, -2, -1, 0], freezes: [byHand(0, 15)], on: ['on 22'], without: ['on 7'] },
    { name: '9. a pause from the app, 12 to 21', visits: TO_11, freezes: [fromApp(0, 12, 21)], on: ['on 28'], without: ['on 18'] },
    { name: '10. the same, back on 15 and 16', visits: [...TO_11, 15, 16], freezes: [fromApp(0, 12, 21)], on: ['on 23'], without: ['on 23'] },
    { name: '15. travel, told before (accepted)', visits: [...upTo(-1), 1, 2], freezes: [byHand(0, 15)], on: ['on 22'], without: ['on 9'] },
    { name: '16. 30 more days on day 3', visits: upTo(-1), freezes: [byHand(0, 15), byHand(3, 30)], on: ['on 52'], without: ['on 6'] },
    { name: 'critic: 7 days, visits on 3 and 7', visits: [...upTo(-1), 3, 7], freezes: [byHand(0, 7)], on: ['on 17'] },
    { name: 'critic: two freezes that touch', visits: upTo(-1), freezes: [byHand(0, 7), byHand(7, 7)], on: ['on 21'] },
    { name: 'critic: a pause from 12, stops after day 1', visits: [...upTo(-1), 1], freezes: [fromApp(0, 12, 21)], on: ['on 8', 'off 12', 'on 28'] },
  ];
  for (const r of rows) {
    it(r.name, () => {
      expect(listed({ visits: r.visits, plans: LONG(r.freezes) })).toEqual(r.on);
      if (r.without) expect(listed({ visits: r.visits, plans: LONG() }), 'without a freeze').toEqual(r.without);
    });
  }

  it('11. ill in the first month: not "Not settled in" for the ill days', () => {
    expect(listed({ joined: -10, visits: [-9, -7, 15], plans: [plan(-10, 400, [byHand(0, 14)])] }, 20)).toEqual([]);
  });

  it('12. never came: listed 6 days after the freeze, by then past the first month', () => {
    const c = { joined: -10, visits: [], plans: [plan(-10, 400, [byHand(0, 15)])] };
    expect(listed(c)).toEqual(['on 21']);
    expect(rowOn(c, 21)?.band).toBe('gone_quiet');
  });

  it('13. a first plan that starts on day 10: the same day with and without a freeze', () => {
    expect(listed({ joined: 0, visits: [], plans: [plan(10, 400)] })).toEqual(['on 16']);
    expect(listed({ joined: 0, visits: [], plans: [plan(10, 400, [byHand(0, 7)])] })).toEqual(['on 16']);
  });

  it('14. a new plan after a gap: counted from its first day; the freeze of the old plan changes nothing', () => {
    expect(listed({ visits: upTo(-48), plans: [plan(-300, -12, [byHand(-46, 30)]), plan(0, 400)] })).toEqual(['on 7']);
  });

  it('critic: the plan ended on -5, 15 days on day 0, then renewed', () => {
    expect(listed({ visits: upTo(-1), plans: [plan(-300, 10, [byHand(0, 15)]), plan(11, 400)] }), 'on 11, no gap').toEqual(['on 22']);
    expect(listed({ visits: upTo(-1), plans: [plan(-300, 10, [byHand(0, 15)]), plan(14, 400)] }), 'on 14, after a gap').toEqual(['on 21']);
  });

  it('critic: joined on day 0, 7 days on day 0, never came: "Not settled in" on day 13', () => {
    const c = { joined: 0, visits: [], plans: [plan(0, 400, [byHand(0, 7)])] };
    expect(listed(c)).toEqual(['on 13']);
    expect(rowOn(c, 13)?.band).toBe('settling_in');
  });
});

describe('a freeze is not staying away', () => {
  const ill: Case = { visits: upTo(-1), plans: LONG([byHand(0, 15)]) };

  it('the reported case, on each day to 11 days after it: not in the list and not in the group "Stopped coming"', () => {
    for (let day = 0; day <= 26; day += 1) {
      const member = asha(ill);
      const visits = visitsOf(ill);
      const view = buildMemberView(member, ill.plans, [], visits, D(day));
      const group = audienceMembers({ type: 'away' }, { views: [view], members: [member], memberships: ill.plans, visits: [...REGISTER, ...visits].filter((v) => v.visitedOn <= D(day)), today: D(day) });
      expect(group.length, `day ${day}`).toBe(day >= 22 ? 1 : 0);
      expect(atRiskList([member], ill.plans, [...REGISTER, ...visits].filter((v) => v.visitedOn <= D(day)), D(day)).length, `day ${day}`).toBe(day >= 22 ? 1 : 0);
    }
  });

  it('listed after the freeze: the true days since the last visit are named', () => {
    expect(rowOn(ill, 22)?.profile).toMatchObject({ daysSinceVisit: 23, awayDaysN: 7 });
  });

  it('the label on the page: on a freeze, not back yet, then the band; with a visit today "Training"', () => {
    expect([1, 15].map((d) => labelOn(ill, d))).toEqual(['On a freeze', 'On a freeze']);
    expect([16, 21].map((d) => labelOn(ill, d))).toEqual(['Not back yet', 'Not back yet']);
    expect(labelOn(ill, 22)).toBe('Coming less');
    expect(labelOn(ill, 0), 'came yesterday').toBe('Training');
    const once: Case = { visits: [...upTo(-1), 5], plans: LONG([byHand(0, 15)]) };
    expect([5, 6, 7].map((d) => labelOn(once, d))).toEqual(['Training', 'Training', 'On a freeze']);
  });

  it('still works: a member with no freeze has the same numbers as before', () => {
    const p = profileOn({ visits: upTo(-1), plans: LONG() }, 5);
    expect(p).toMatchObject({ daysSinceVisit: 6, awayDaysN: 6, onFreeze: false, freezeDaysInWindowN: 0 });
  });

  it('a past day does not know a freeze that was given later', () => {
    const c: Case = { visits: upTo(-15), plans: LONG([byHand(0, 15)]) };
    expect(rowOn(c, -5)).toBeDefined();
    expect(rowOn(c, 0)).toBeUndefined();
  });

  it('no plan runs today: on no list, and the freeze ends with the plan', () => {
    const plans = [plan(-300, 4, [byHand(0, 15)])];
    expect(rowOn({ visits: upTo(-1), plans }, 10)).toBeUndefined();
    expect(awayFacts({ joinedOn: D(-300) }, plans, visitDays(visitsOf({ visits: upTo(-1), plans })), D(10), NO_QUIET_DAYS)).toMatchObject({ awayDaysN: 6, onFreeze: false });
  });

  it('a cancelled plan, and a training pack beside a gym plan: their days do not count; a pack alone does', () => {
    const pack = plan(-300, 400, [byHand(0, 15)], { ptSessions: 12 });
    expect(listed({ visits: upTo(-1), plans: [plan(-300, 400), pack] })).toEqual(['on 6']);
    expect(listed({ visits: upTo(-1), plans: [plan(-300, 400), plan(-300, 400, [byHand(0, 15)], { cancelled: true })] })).toEqual(['on 6']);
    expect(listed({ visits: upTo(-1), plans: [pack] })).toEqual(['on 22']);
  });
});

describe('a freeze from before the list of freezes (extraDaysAt only)', () => {
  const FREEZE = '+15 days (Freeze - medical): 2027-01-01 -> 2027-01-16';
  const old = (notes: string, over: Partial<Membership> = {}) => plan(-300, 400, [], { extraDaysAt: noon(0), extraDays: 15, notes, ...over });
  const days = (m: Membership) => listed({ visits: upTo(-1), plans: [m] });

  it('begins on the day it was given; a reward line of the server after it changes nothing', () => {
    expect(freezesOf(old(FREEZE))).toEqual([byHand(0, 15)]);
    expect(days(old(FREEZE))).toEqual(['on 22']);
    expect(days(old(`${FREEZE}\n+3 days (Reward - Workout offer): 2027-01-16 -> 2027-01-19`))).toEqual(['on 22']);
    expect(days(old(`${FREEZE}\n+7 days (Reward - Gym challenge): 2027-01-16 -> 2027-01-23`))).toEqual(['on 22']);
    expect(freezesOf(old('+15 days (was ill): 2027-01-01 -> 2027-01-16')), 'free words').toHaveLength(1);
  });

  it('a gift, a reward, no line, or no stamp: no freeze', () => {
    expect(days(old('+15 days (Gift - extra days): 2027-01-01 -> 2027-01-16'))).toEqual(['on 6']);
    expect(freezesOf(old('+15 days (Reward - Bring a friend: Kabir Shah): 2027-01-01 -> 2027-01-16'))).toEqual([]);
    expect(freezesOf(old('Sold at the desk'))).toEqual([]);
    expect(freezesOf(old(FREEZE, { extraDaysAt: null }))).toEqual([]);
  });

  it('an old tab gives days after the list exists: read too; a stamp that is in the list already is not read twice', () => {
    expect(freezesOf(old(FREEZE, { freezes: [byHand(-40, 7)] }))).toEqual([byHand(-40, 7), byHand(0, 15)]);
    expect(freezesOf(old(FREEZE, { freezes: [byHand(0, 15)] }))).toEqual([byHand(0, 15)]);
  });
});
