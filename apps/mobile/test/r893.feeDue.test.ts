/**
 * R-893 (owner, 4 Dec 2026, Q2 option b): the member's phone reminds them of the day a gym fee is due, never the
 * amount, at 9:30 am: 3 days before, on the day, 3 and 7 days after (the owner can change the days). Android only
 * today (gymReminders.ts); iPhone follows docs/ios/PARITY.yaml reminders-and-gym-notices.
 * G3 tests first: it.fails until the build.
 */
import { describe, expect, it } from 'vitest';

import { AUTO_CASES, fallbackAnswer, planGymReminders, type PlanInput } from '../src/shop/autoReminders';

const base = (dates: Record<string, unknown>): PlanInput => ({
  now: new Date(2026, 11, 4, 8, 0),
  memberId: 'm1',
  gymName: 'Crispy Curves',
  settings: fallbackAnswer().settings,
  membership: null,
  dates: { birthday: null, joinedOn: null, lastVisitOn: null, ...dates } as PlanInput['dates'],
  offer: null,
  sent: {},
});

describe('R-893 fee_due phone reminder', () => {
  it.fails('a kind right after "plan ends today"', () => {
    expect(AUTO_CASES.indexOf('fee_due' as never)).toBe(AUTO_CASES.indexOf('plan_ends_today') + 1);
  });
  it.fails('-3, 0, +3, +7 days at 9:30, the day only, never money', () => {
    const out = planGymReminders(base({ feeDueOn: '2026-12-11' })).reminders.filter((r) => (r.kase as string) === 'fee_due');
    expect(out.map((r) => r.day)).toEqual(['2026-12-08', '2026-12-11', '2026-12-14', '2026-12-18']);
    expect(out[0]!.title).toBe('Crispy Curves');
    expect(out[0]!.body).toBe('Your gym fee is due on Fri, 11 Dec. Please pay at the front desk. If you have already paid, thank you.');
    expect(out[1]!.body).toBe('Your gym fee is due today, Fri, 11 Dec. Please pay at the front desk. If you have already paid, thank you.');
    expect(out[2]!.body).toBe('Your gym fee was due on Fri, 11 Dec. Please pay at the front desk when you can. If you have already paid, thank you.');
    for (const r of out) expect(r.body).not.toMatch(/₹|Rs|\d{3,}/);
    expect(new Date(out[0]!.at).getHours()).toBe(9);
    expect(new Date(out[0]!.at).getMinutes()).toBe(30);
  });
  it.fails('"or on UPI" only when the gym has a UPI ID', () => {
    const out = planGymReminders(base({ feeDueOn: '2026-12-11', feeUpi: true })).reminders.filter((r) => (r.kase as string) === 'fee_due');
    expect(out[0]!.body).toBe('Your gym fee is due on Fri, 11 Dec. Please pay at the front desk or on UPI. If you have already paid, thank you.');
  });
  it('no pay-by day, no fee reminder', () => {
    const out = planGymReminders(base({})).reminders.filter((r) => (r.kase as string) === 'fee_due');
    expect(out).toHaveLength(0);
  });
  it.fails('a birthday morning skips that day\'s fee reminder; the next one still comes', () => {
    const out = planGymReminders(base({ feeDueOn: '2026-12-11', birthday: '12-11' })).reminders;
    expect(out.find((r) => r.day === '2026-12-11')?.kase).toBe('birthday');
    expect(out.filter((r) => (r.kase as string) === 'fee_due').map((r) => r.day)).toEqual(['2026-12-08', '2026-12-14', '2026-12-18']);
  });
  it.fails('only for mornings within 18 hours of the last good read of the gym facts', () => {
    const now = new Date(2026, 11, 4, 20, 0);
    const readAt = { plan: null, dates: now.getTime(), offer: null };
    const out = planGymReminders({ ...base({ feeDueOn: '2026-12-05' }), now, readAt }).reminders.filter((r) => (r.kase as string) === 'fee_due');
    expect(out.map((r) => r.day)).toEqual(['2026-12-05']);
    const stale = { plan: null, dates: new Date(2026, 11, 3, 8, 0).getTime(), offer: null };
    expect(planGymReminders({ ...base({ feeDueOn: '2026-12-05' }), now, readAt: stale }).reminders.filter((r) => (r.kase as string) === 'fee_due')).toHaveLength(0);
  });
});
