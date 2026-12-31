/**
 * closed-days-are-not-staying-away (R-1364, 27 Dec 2026): days when nobody at all came to the gym, 3 or more in a row,
 * do not count as staying away; and "Last visit" is red only when the label beside it is a warning too.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { answerAsk, membersInGroup } from '../../src/crm/assistant/answer';
import type { ToolInputs } from '../../src/crm/assistant/catalogue';
import type { CrmSnapshot } from '../../src/crm/data/adapter';
import { attendanceProfile, justQuiet, lastVisitIsLate, NO_QUIET_DAYS, patternSummary, quietDays, riskBandFor } from '../../src/crm/logic/attendance';
import { audienceMembers } from '../../src/crm/logic/audience';
import { addDays, diffDays } from '../../src/crm/logic/dates';
import { stoppedComingOn } from '../../src/crm/logic/ownerNumbers';
import type { Freeze, Member, Membership, Visit } from '../../src/crm/types';
import { answerData, fixtureGym } from './assistant/gym';
import { makeMember, makeMembership, makeVisit } from './fixtures';

/** A Monday. Sundays: -1, -8, -15, -22, ... */
const DAY0 = '2026-12-21';
const D = (n: number): string => addDays(DAY0, n);
const noon = (n: number): number => Date.parse(`${D(n)}T12:00:00+05:30`);
const weekday = (n: number): number => new Date(`${D(n)}T00:00:00Z`).getUTCDay();
const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

// Only the date is set, so timers and promises run as always (TF-097).
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: noon(0) });
});

const visit = (memberId: string, n: number, over: Partial<Visit> = {}): Visit => makeVisit({ memberId, visitedOn: D(n), checkedInAt: noon(n), ...over });
/** Somebody comes each day the gym is open: every day but Sunday, less `closed`. */
const register = (from: number, to: number, closed: number[] = []): Visit[] =>
  range(from, to)
    .filter((n) => weekday(n) !== 0 && !closed.includes(n))
    .map((n) => visit('filler', n));
const nth = (visits: Visit[], today = 0): number[] => [...quietDays(visits, D(today))].map((d) => diffDays(DAY0, d)).sort((a, b) => a - b);

/** Monday to Saturday of the week before. */
const CLOSED = range(-7, -2);

describe('the days when nobody came (design D1)', () => {
  it('DAY0 is a Monday', () => expect(weekday(0)).toBe(1));

  it('a usual week with a closed Sunday, and a closed Saturday and Sunday: none', () => {
    expect(nth(register(-100, 0))).toEqual([]);
    expect(nth(register(-100, 0, [-9]))).toEqual([]);
  });

  it('closed Monday to Saturday between two Sundays: 8 days, before and after the first check-in of the day', () => {
    const closed = range(-7, -2);
    expect(nth(register(-100, -1, closed))).toEqual(range(-8, -1));
    expect(nth(register(-100, 0, closed))).toEqual(range(-8, -1));
  });

  it('closed Saturday, Sunday, Monday: 3 days', () => {
    expect(nth(register(-100, 0, [-9, -7]))).toEqual([-9, -8, -7]);
  });

  it('closed for 5 weeks: every day of it, although fewer than half of the last 56 days have a visit', () => {
    expect(nth(register(-100, -1, range(-35, -1)))).toEqual(range(-36, -1));
    expect(nth(register(-100, 0, range(-35, -1)))).toEqual(range(-36, -1));
  });

  it('a register kept from Monday to Thursday, or on one day of four: none in the last months', () => {
    const week = range(-200, 0).filter((n) => weekday(n) >= 1 && weekday(n) <= 4);
    expect(nth(week.map((n) => visit('filler', n))).filter((n) => n > -150)).toEqual([]);
    expect(nth(range(-50, 0).map((i) => visit('filler', i * 4)))).toEqual([]);
  });

  it('a new gym with 4 visit days, and no register at all: none', () => {
    expect(nth([-9, -8, -7, -6].map((n) => visit('filler', n)))).toEqual([]);
    expect(nth([])).toEqual([]);
  });

  it('somebody came on day 3 of 7 closed days: the 4 days after it (also a check-in by location)', () => {
    const base = register(-100, 0, range(-13, -7));
    expect(nth([...base, visit('one', -11)])).toEqual([-10, -9, -8, -7]);
    expect(nth([...base, visit('one', -11, { source: 'app', how: 'near' })])).toEqual([-10, -9, -8, -7]);
  });

  it('members who trained at the other branch do not open this one', () => {
    const away = range(-7, -2).map((n) => visit('one', n, { atGymId: 'gym_2', atGymName: 'Vaishali' }));
    expect(nth([...register(-100, 0, range(-7, -2)), ...away])).toEqual(range(-8, -1));
  });

  it('the first two days of a closure do not count yet; the third evening is over, so on day 4 they do', () => {
    // Closed from Tuesday -6. Today is one of the closed days.
    const visits = register(-100, -7);
    expect(nth(visits, -5)).toEqual([]);
    expect(nth(visits, -4)).toEqual([]);
    expect(nth(visits, -3)).toEqual([-6, -5, -4]);
  });

  it('4 closed days a few weeks after a closure of 5 weeks: both count, the long one is no proof of a bad register', () => {
    expect(nth(register(-100, 0, [...range(-50, -16), ...range(-4, -2)]))).toEqual([...range(-50, -15), ...range(-4, -1)]);
  });

  it('the empty list names the closed days while they go on, and for a week after', () => {
    const visits = register(-100, 20, CLOSED);
    const seen = (day: number) => visits.filter((v) => v.visitedOn <= D(day));
    expect(justQuiet(seen(-4), D(-4))).toEqual({ from: D(-8), to: D(-5) });
    for (const day of [0, 3, 6]) expect(justQuiet(seen(day), D(day)), `day ${day}`).toEqual({ from: D(-8), to: D(-1) });
    expect(justQuiet(seen(7), D(7))).toBeNull();
    expect(justQuiet(register(-100, 0), D(0))).toBeNull();
    expect(justQuiet([], D(0))).toBeNull();
  });

  it('a visit dated later than today changes nothing', () => {
    expect(nth([...register(-100, 0, range(-7, -2)), visit('one', 5)])).toEqual(range(-8, -1));
  });
});

// ---------------------------------------------------------------- one member

const YEAR: Membership[] = [makeMembership({ id: 'ms', memberId: 'asha', startsOn: D(-300), endsOn: D(200) })];
const asha = (over: Partial<Member> = {}): Member => makeMember({ id: 'asha', fullName: 'Asha Verma', joinedOn: D(-300), ...over });
/** Every other open day up to `last`, for two months. */
const upTo = (last: number): Visit[] => range(last - 60, last).filter((n) => (last - n) % 2 === 0 && weekday(n) !== 0).map((n) => visit('asha', n));

/** The people on each list for one day, by each way there is: the lists and the menu, the messages, the assistant. */
function everywhere(member: Member, plans: Membership[], visits: Visit[], day: number): { lists: number; messages: number; assistant: number } {
  const seen = visits.filter((v) => v.visitedOn <= D(day));
  const snapshot: CrmSnapshot = { ...fixtureGym(), members: [member], memberships: plans, payments: [], visits: seen };
  const d = answerData({ snapshot, today: D(day), now: noon(day) });
  const away: ToolInputs['list_members'] = { group: 'away', days: 7 } as ToolInputs['list_members'];
  return {
    lists: stoppedComingOn([member], plans, visits, D(day)).length,
    messages: audienceMembers({ type: 'away' }, { views: d.views, members: [member], memberships: plans, visits: seen, today: D(day) }).length,
    assistant: (membersInGroup(away, d) ?? []).length,
  };
}

describe('a member and a closed gym (design D2)', () => {
  // She came on Saturday -9; the gym was closed until today.
  const visits = [...register(-100, 40, CLOSED), ...upTo(-9)];

  it('the gym opens again: on no list; without the rule she would be, 5 days later', () => {
    for (const day of [0, 5]) expect(everywhere(asha(), YEAR, visits, day), `day ${day}`).toEqual({ lists: 0, messages: 0, assistant: 0 });
    const mine = visits.filter((v) => v.memberId === 'asha');
    expect(attendanceProfile(asha(), YEAR, mine, D(0), quietDays(visits, D(0)))).toMatchObject({ daysSinceVisit: 9, awayDaysN: 1 });
    expect(riskBandFor(attendanceProfile(asha(), YEAR, mine, D(5), NO_QUIET_DAYS))).toBe('slipping');
  });

  it('she still does not come: listed after 7 days that count, everywhere on the same day', () => {
    expect(everywhere(asha(), YEAR, visits, 5)).toEqual({ lists: 0, messages: 0, assistant: 0 });
    expect(everywhere(asha(), YEAR, visits, 6)).toEqual({ lists: 1, messages: 1, assistant: 1 });
    expect(stoppedComingOn([asha()], YEAR, visits, D(6))[0].profile).toMatchObject({ daysSinceVisit: 15, awayDaysN: 7 });
  });

  it('a usual gym: 7 days after her last visit (she comes every other day)', () => {
    const open = [...register(-100, 40), ...upTo(-9)];
    expect(everywhere(asha(), YEAR, open, -3)).toEqual({ lists: 0, messages: 0, assistant: 0 });
    expect(everywhere(asha(), YEAR, open, -2)).toEqual({ lists: 1, messages: 1, assistant: 1 });
  });

  it('a freeze that ends inside the closure: counted from its end, without the closed days after it', () => {
    const freeze: Freeze = { at: noon(-12), from: D(-12), to: D(-5), app: false };
    const plans = [{ ...YEAR[0], freezes: [freeze] }];
    const mine = upTo(-13);
    const all = [...register(-100, 0, CLOSED), ...mine];
    expect(attendanceProfile(asha(), plans, mine, D(0), NO_QUIET_DAYS).awayDaysN).toBe(5);
    expect(attendanceProfile(asha(), plans, mine, D(0), quietDays(all, D(0))).awayDaysN).toBe(1);
  });

  it('a new member with one visit is not "New, few visits" because of the closed days', () => {
    const ravi = asha({ joinedOn: D(-12) });
    const plans = [makeMembership({ memberId: 'asha', startsOn: D(-12), endsOn: D(200) })];
    const mine = [visit('asha', -9)];
    const all = [...register(-100, 0, CLOSED), ...mine];
    expect(riskBandFor(attendanceProfile(ravi, plans, mine, D(0), NO_QUIET_DAYS))).toBe('settling_in');
    expect(riskBandFor(attendanceProfile(ravi, plans, mine, D(0), quietDays(all, D(0))))).toBe('ok');
  });

  it('after 2 closed weeks a regular member reads "Not back yet", not "Training"', () => {
    const all = [...register(-100, 0, range(-14, -2)), ...upTo(-16)];
    const p = attendanceProfile(asha(), YEAR, upTo(-16), D(0), quietDays(all, D(0)));
    expect(patternSummary(p, riskBandFor(p))).toEqual({ label: 'Not back yet', tone: 'muted' });
  });

  it('the assistant says that these days are not counted, and only then', () => {
    const head = (all: Visit[]) => {
      const snapshot: CrmSnapshot = { ...fixtureGym(), members: [asha()], memberships: YEAR, payments: [], visits: all.filter((v) => v.visitedOn <= D(0)) };
      return JSON.stringify(answerAsk('list_members', { group: 'away', days: 10 } as ToolInputs['list_members'], answerData({ snapshot, today: D(0), now: noon(0) })));
    };
    const note = 'Days when nobody came to the gym are not counted.';
    expect(head([...register(-100, 0, CLOSED), ...upTo(-30)])).toContain(note);
    expect(head([...register(-100, 0), ...upTo(-30)])).not.toContain(note);
  });
});

describe('"Last visit" says the same as the label (design D3)', () => {
  const late = (visits: Visit[], over: { member?: Partial<Member>; plans?: Membership[]; runs?: boolean } = {}) => {
    const p = attendanceProfile(asha(over.member), over.plans ?? YEAR, visits, D(0), NO_QUIET_DAYS);
    return { red: lastVisitIsLate(p, over.runs ?? true), label: patternSummary(p, riskBandFor(p)).label };
  };
  it('a weekly member after 15 days: "Training", not red; after 18 days both are a warning', () => {
    const weekly = (last: number) => range(0, 7).map((i) => visit('asha', last - 7 * i));
    expect(late(weekly(-15))).toEqual({ red: false, label: 'Training' });
    expect(late(weekly(-18))).toEqual({ red: true, label: 'Coming less' });
  });
  it('a member with no rhythm after 12 days: "Coming less" and red', () => {
    expect(late([visit('asha', -12), visit('asha', -40)])).toEqual({ red: true, label: 'Coming less' });
  });
  it('a new member who stopped: "New, few visits" and red from 14 days on', () => {
    const plans = [makeMembership({ memberId: 'asha', startsOn: D(-20), endsOn: D(200) })];
    expect(late([visit('asha', -16)], { member: { joinedOn: D(-20) }, plans })).toEqual({ red: true, label: 'New, few visits' });
    expect(late([visit('asha', -10)], { member: { joinedOn: D(-20) }, plans })).toEqual({ red: false, label: 'New, few visits' });
  });
  it('no plan runs: from 14 days on, as before; never came, or on a freeze: never red', () => {
    const over = [makeMembership({ memberId: 'asha', startsOn: D(-90), endsOn: D(-20) })];
    expect(late([visit('asha', -14)], { plans: over, runs: false }).red).toBe(true);
    expect(late([visit('asha', -13)], { plans: over, runs: false }).red).toBe(false);
    expect(late([]).red).toBe(false);
    const frozen = [{ ...YEAR[0], freezes: [{ at: noon(-20), from: D(-20), to: D(5), app: false }] }];
    expect(late([visit('asha', -21), visit('asha', -23)], { plans: frozen })).toEqual({ red: false, label: 'On a freeze' });
  });
});
