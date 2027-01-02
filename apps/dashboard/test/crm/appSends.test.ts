/** R-1392 (openspec not-twice-in-sight, D1): does the member's own app send the same message by itself? Each row of the table. */
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { appSends, autoToday, feeDays } from '../../src/crm/logic/appSends';
import { defaultReminderSettings, type ReminderSettings } from '../../src/crm/logic/autoReminders';
import { addDays } from '../../src/crm/logic/dates';
import { buildMemberView } from '../../src/crm/logic/membership';
import type { MessageKind } from '../../src/crm/logic/whatsapp';
import type { Member, MemberView, Membership, Payment } from '../../src/crm/types';

const TODAY = '2026-10-17';
// The clock stands on that day too, so nothing here depends on the day of the run.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T10:00:00+05:30`));
});
afterAll(() => {
  vi.useRealTimers();
});
const REACH = new Set(['m1']);
const rules = (over: Partial<ReminderSettings> = {}): ReminderSettings => ({
  ...defaultReminderSettings(),
  plan_ends_soon: { on: true, days: [3, 1] },
  plan_ends_today: { on: true, days: [] },
  plan_ended: { on: true, days: [7, 1] },
  birthday: { on: true, days: [] },
  ...over,
});
const off = { on: false, days: [] };
/** A running plan with `left` days to go. */
const running = (left: number, over: Partial<MemberView> = {}): MemberView =>
  ({
    member: { id: 'm1' },
    current: { endsOn: `2026-10-${17 + left}` },
    coversUntil: `2026-10-${17 + left}`,
    state: 'expiring',
    daysRemaining: left,
    renewsOn: null,
    bookedUntil: null,
    ...over,
  }) as unknown as MemberView;
/** A plan that ended `since` days ago. */
const ended = (since: number): MemberView => running(-since, { coversUntil: null, state: 'expired' });

describe('appSends', () => {
  it('a plan that ends: a reminder day is still to come, or the last day itself', () => {
    expect(appSends('ending', running(3), rules(), REACH, TODAY)).toBe(true);
    expect(appSends('ending', running(0), rules(), REACH, TODAY)).toBe(true);
    const soonOnly = rules({ plan_ends_today: off });
    expect(appSends('ending', running(1), soonOnly, REACH, TODAY)).toBe(true);
    expect(appSends('ending', running(0), soonOnly, REACH, TODAY)).toBe(false);
    expect(appSends('ending', running(3), rules({ plan_ends_today: off, plan_ends_soon: off }), REACH, TODAY)).toBe(false);
    // Only the last day is on.
    expect(appSends('ending', running(5), rules({ plan_ends_soon: off }), REACH, TODAY)).toBe(true);
  });

  it('a later plan is booked: the phone sends none', () => {
    expect(appSends('ending', running(3, { bookedUntil: '2026-11-30' }), rules(), REACH, TODAY)).toBe(false);
    expect(appSends('ending', running(3, { renewsOn: '2026-10-21' }), rules(), REACH, TODAY)).toBe(false);
    expect(appSends('ending', running(3, { coversUntil: '2026-11-20', daysRemaining: 34 }), rules(), REACH, TODAY)).toBe(false);
    expect(appSends('ending', running(3, { current: null }), rules(), REACH, TODAY)).toBe(false);
  });

  it('a plan that ended: a reminder day is today or still to come', () => {
    expect(appSends('ended', ended(1), rules(), REACH, TODAY)).toBe(true);
    expect(appSends('ended', ended(7), rules(), REACH, TODAY)).toBe(true);
    expect(appSends('ended', ended(8), rules(), REACH, TODAY)).toBe(false);
    expect(appSends('ended', ended(1), rules({ plan_ended: off }), REACH, TODAY)).toBe(false);
    expect(appSends('ended', running(3), rules(), REACH, TODAY)).toBe(false);
  });

  it('a birthday follows its own switch', () => {
    expect(appSends('birthday', running(10), rules(), REACH, TODAY)).toBe(true);
    expect(appSends('birthday', running(10), rules({ birthday: off }), REACH, TODAY)).toBe(false);
  });

  it('a fee: only on the day of its reminder, and never for a member whose app was not seen', () => {
    const fee = rules({ fee_due: { on: true, days: [0, 3] } });
    const said = (day: string | null, s = fee, reach = REACH) => appSends('fees', running(20), s, reach, TODAY, day);
    expect(said('2026-10-14')).toBe(true); // 3 days after the pay-by day
    expect(said(TODAY)).toBe(true);
    expect(said('2026-10-15')).toBe(false);
    expect(said('2026-10-18')).toBe(false); // a coming day is not promised
    expect(said(null)).toBe(false);
    expect(said(TODAY, rules({ fee_due: off }))).toBe(false);
    expect(said(TODAY, fee, new Set())).toBe(false);
  });

  it('every other message: never, because the panel cannot know it', () => {
    for (const kind of ['fees', 'away', 'welcome', 'anniversary'] as const) expect(appSends(kind, running(3), rules(), REACH, TODAY), kind).toBe(false);
  });

  it('not known, or the app does not reach this person: false', () => {
    expect(appSends('ending', running(3), null, REACH, TODAY)).toBe(false);
    expect(appSends('ending', running(3), undefined, REACH, TODAY)).toBe(false);
    expect(appSends('ending', running(3), rules(), null, TODAY)).toBe(false);
    expect(appSends('ending', running(3), rules(), new Set(['other']), TODAY)).toBe(false);
  });
});

// ---- F687: autoToday, against the phone's own code

interface Phone {
  AUTO_CASES: readonly string[];
  planGymReminders: (o: Record<string, unknown>) => { reminders: { day: string; kase: string }[] };
}
/** The phone's planner itself. "@/lib" of the app is known in vitest.config.ts; the type check of the panel does not read it. */
const PLANNER = resolve(__dirname, '../../../mobile/src/shop/autoReminders.ts');
const phone = (await import(/* @vite-ignore */ PLANNER)) as Phone;

/** The phone's case -> the message of the desk that says the same. */
const SAME: Record<string, MessageKind> = { birthday: 'birthday', plan_ends_today: 'ending', fee_due: 'fees', plan_ends_soon: 'ending', plan_ended: 'ended', anniversary: 'anniversary' };

interface Case {
  born?: string | null;
  joined?: string;
  endsOn?: string;
  dueOn?: string | null;
  booked?: boolean;
  settings?: ReminderSettings;
}
const START = '2027-01-02';
const plan = (o: Case): Membership => ({ id: 'p1', memberId: 'm1', planId: 'x', planName: 'Monthly', priceP: 100000, joiningFeeP: 0, startsOn: addDays(o.endsOn ?? START, -29), endsOn: o.endsOn ?? START, cancelled: false, dueOn: o.dueOn ?? null }) as unknown as Membership;
/** The plan, and the one after it when a later plan is booked. */
const plansOf = (o: Case): Membership[] => {
  const p = plan(o);
  return o.booked ? [p, { ...p, id: 'p2', startsOn: addDays(p.endsOn, 1), endsOn: addDays(p.endsOn, 30), dueOn: null } as Membership] : [p];
};
const member = (o: Case): Member => ({ id: 'm1', fullName: 'Asha Rao', phone: '+919000000001', dateOfBirth: o.born ?? null, joinedOn: o.joined ?? '2026-12-20', archived: false }) as unknown as Member;

/** What the phone shows on `day`, when it read the gym early that morning. */
function phoneOn(day: string, o: Case): MessageKind | null {
  const plans = plansOf(o);
  // As the server answers it (0023): the plan that runs today, the next one, and the last day of the newest plan that ended.
  const runs = plans.find((p) => p.startsOn <= day && day <= p.endsOn);
  const next = plans.find((p) => p.startsOn > day);
  const ended = plans.filter((p) => p.endsOn < day).pop();
  const due = feeDays(plans, [], day).get('m1') ?? null;
  const out = phone.planGymReminders({
    now: new Date(`${day}T08:00:00`),
    memberId: 'm1',
    gymName: 'Gym',
    settings: { ...(o.settings ?? defaultReminderSettings()), welcome: { on: false, days: [] } },
    membership: { ok: true, gymName: 'Gym', memberName: 'Asha', day, current: runs ? { startsOn: runs.startsOn, endsOn: runs.endsOn, ptSessions: null, ptUsed: 0 } : null, next: next ? { startsOn: next.startsOn, endsOn: next.endsOn } : null, lastEndedOn: ended?.endsOn ?? null, visitsThisMonth: 0 },
    dates: { birthday: o.born ? o.born.slice(5) : null, joinedOn: o.joined ?? '2026-12-20', lastVisitOn: null, ...(due ? { feeDueOn: due } : {}) },
    offer: null,
    sent: {},
  });
  const kase = out.reminders.find((r) => r.day === day)?.kase;
  return kase ? SAME[kase] : null;
}
function panelOn(day: string, o: Case): MessageKind | null {
  const plans = plansOf(o);
  return autoToday(buildMemberView(member(o), plans, [], [], day), o.settings ?? defaultReminderSettings(), feeDays(plans, [], day).get('m1'), day);
}
const on = (days: number[] = []) => ({ on: true, days });

describe('autoToday: the one reminder that the phone shows today', () => {
  const days = Array.from({ length: 60 }, (_, i) => addDays(START, i));
  const all: ReminderSettings = { ...defaultReminderSettings(), anniversary: on(), plan_ends_soon: on([7, 3, 1]), plan_ended: on([10, 7, 1]), fee_due: on([7, 3, 0, -3]) };
  const cases: Record<string, Case> = {
    'the switches of a new gym': { endsOn: '2027-01-20', dueOn: '2027-01-12', born: '1995-01-30' },
    'two on one day: birthday and fee, birthday and plan end': { endsOn: '2027-01-20', dueOn: '2027-01-20', born: '1995-01-20', settings: all },
    'two on one day: plan ends today and fee due': { endsOn: '2027-01-20', dueOn: '2027-01-20', settings: all },
    'two on one day: fee due and plan ends soon': { endsOn: '2027-01-20', dueOn: '2027-01-17', settings: all },
    'two on one day: plan ended and one year with the gym': { endsOn: '2027-01-20', joined: '2025-01-21', settings: all },
    'one year with the gym on a free day': { endsOn: '2027-01-20', joined: '2025-02-10', settings: all },
    'a later plan is booked': { endsOn: '2027-01-20', dueOn: '2027-01-12', booked: true, settings: all },
    'born on 29 February': { endsOn: '2027-03-20', born: '1996-02-29', settings: all },
    'the plan ended and the fee is old': { endsOn: '2026-12-20', dueOn: '2026-12-10', settings: { ...all, fee_due: on([30, 27, 7, 3]) } },
    'every switch off': { endsOn: '2027-01-20', dueOn: '2027-01-12', born: '1995-01-30', settings: Object.fromEntries(Object.keys(all).map((k) => [k, { on: false, days: [] }])) as unknown as ReminderSettings },
  };

  it.each(Object.entries(cases))('60 days, the same answer as the phone: %s', (name, o) => {
    const both = days.map((d) => [d, panelOn(d, o)]);
    expect(both).toEqual(days.map((d) => [d, phoneOn(d, o)]));
    if (name !== 'every switch off') expect(both.some(([, kind]) => kind !== null)).toBe(true);
  });

  it('the phone keeps the order that the panel uses', () => {
    expect(phone.AUTO_CASES.filter((c) => c in SAME)).toEqual(['birthday', 'plan_ends_today', 'fee_due', 'plan_ends_soon', 'plan_ended', 'anniversary']);
  });

  it('a pass member has no plan to renew', () => {
    const v = { ...buildMemberView(member({}), [plan({ endsOn: START })], [], [], START), state: 'pass' } as MemberView;
    expect(autoToday(v, all, null, START)).toBeNull();
  });
});

describe('feeDays: the pay-by day that the phone knows', () => {
  const p = (id: string, dueOn: string | null, over: Partial<Membership> = {}) => ({ ...plan({ endsOn: '2027-03-01' }), id, dueOn, ...over }) as unknown as Membership;
  const paid = (membershipId: string, amountP: number, voided = false) => ({ id: `r-${membershipId}-${amountP}`, membershipId, amountP, voided }) as unknown as Payment;

  it('the earliest day of a plan that is not paid in full', () => {
    expect(feeDays([p('a', '2027-01-20'), p('b', '2027-01-10'), p('c', null)], [], START).get('m1')).toBe('2027-01-10');
    expect(feeDays([p('a', '2027-01-20'), p('b', '2027-01-10')], [paid('b', 100000)], START).get('m1')).toBe('2027-01-20');
    expect(feeDays([p('b', '2027-01-10')], [paid('b', 99900)], START).get('m1')).toBe('2027-01-10');
    expect(feeDays([p('b', '2027-01-10')], [paid('b', 100000, true)], START).get('m1')).toBe('2027-01-10');
  });

  it('not a cancelled plan, and at most 30 days back', () => {
    expect(feeDays([p('a', '2027-01-10', { cancelled: true })], [], START).size).toBe(0);
    expect(feeDays([p('a', '2026-12-03')], [], START).get('m1')).toBe('2026-12-03');
    expect(feeDays([p('a', '2026-12-02')], [], START).size).toBe(0);
  });
});
