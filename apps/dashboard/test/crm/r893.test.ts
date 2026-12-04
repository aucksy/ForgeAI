/**
 * R-893 (owner, 4 Dec 2026): discount with a reason, a pay-by day, and the staff "Due amount reminders" card.
 * G3 tests first: written before the build as it.fails; the build turns each back into a plain `it`.
 * Design: docs/designs/R-893.md sections 4 and 6.
 */
import { describe, expect, it } from 'vitest';

import * as selling from '../../src/crm/logic/selling';
import { validateSale, type SaleInput } from '../../src/crm/logic/selling';
import { alertsFor, gymAlertsFrom, type GymAlert } from '../../src/crm/logic/gymAlerts';
import { applySnooze, dueState, feeDuePushWords, feeDueRows, feeDueTitle, snoozeAllowed, snoozeRange } from '../../src/crm/logic/feeDue';
import { makeMember, makeMembership, makePayment } from './fixtures';

const TODAY = '2026-12-04';

// Riya Sharma: 3 Months ₹4,500, ₹500 off "Festival offer", ₹2,000 paid, ₹2,000 due by Fri 11 Dec.
const sale = (over: Record<string, unknown> = {}): SaleInput => {
  const s = {
    planId: 'plan-3m',
    startsOn: TODAY,
    endsOn: '2027-03-03',
    priceP: 400_000,
    listPriceP: 450_000,
    joiningFeeP: 0,
    listJoiningFeeP: 0,
    collectNowP: 200_000,
    paidOn: TODAY,
    discountReason: 'Festival offer',
    dueOn: '2026-12-11',
    ...over,
  };
  return s as SaleInput;
};

describe('R-893 sell sheet: no desk discount limit, reason required, pay-by day', () => {
  it.fails('the front desk may give more than 10% off (owner, 4 Dec 2026: no limit)', () => {
    expect(validateSale(sale({ priceP: 300_000, collectNowP: 0, dueOn: '2026-12-11' }), [], TODAY, 'staff')).toBeNull();
    expect('STAFF_MAX_DISCOUNT_PCT' in selling).toBe(false);
    expect('staffLowestPrice' in selling).toBe(false);
  });
  it.fails('a discount needs a reason', () => {
    expect(validateSale(sale({ discountReason: null }), [], TODAY, 'staff')).toEqual({
      field: 'discountReason',
      message: 'Pick a reason for the discount.',
    });
  });
  it.fails('a discount bigger than the plan price is refused', () => {
    expect(validateSale(sale({ priceP: -1 }), [], TODAY, 'owner')?.message).toBe('The discount cannot be more than the plan price of ₹4,500.');
  });
  it.fails('something still due needs a pay-by day, today or later, within 60 days', () => {
    expect(validateSale(sale({ dueOn: null }), [], TODAY, 'staff')).toEqual({
      field: 'dueOn',
      message: 'Pick the day the member will pay the remaining ₹2,000.',
    });
    expect(validateSale(sale({ dueOn: '2026-12-03' }), [], TODAY, 'staff')?.message).toBe(
      'The "Pay the rest by" day cannot be in the past. Pick today or a later day.',
    );
    expect(validateSale(sale({ dueOn: '2027-02-03' }), [], TODAY, 'staff')?.message).toBe('Pick a day within 60 days.');
  });
  it('no discount and paid in full needs neither a reason nor a day', () => {
    expect(validateSale(sale({ priceP: 450_000, collectNowP: 450_000, discountReason: null, dueOn: null }), [], TODAY, 'staff')).toBeNull();
  });
});

describe('R-893 dueState: the pay-by day decides late', () => {
  const ms = (over = {}) => makeMembership({ id: 'ms-riya', startsOn: TODAY, endsOn: '2027-03-03', priceP: 400_000, listPriceP: 450_000, joiningFeeP: 0, ...over });
  const paid = (amountP: number) => [makePayment({ membershipId: 'ms-riya', amountP })];
  it.fails('coming before the day, today on it, late after it', () => {
    const m = { ...ms(), dueOn: '2026-12-11' } as never;
    expect(dueState(m, paid(200_000), '2026-12-10')).toMatchObject({ state: 'coming', unpaidP: 200_000, dueOn: '2026-12-11' });
    expect(dueState(m, paid(200_000), '2026-12-11')).toMatchObject({ state: 'today' });
    expect(dueState(m, paid(200_000), '2026-12-14')).toMatchObject({ state: 'late', lateDays: 3, lateFrom: '2026-12-11' });
  });
  it.fails('paid in full is paid; an old sale with no day keeps the old rule', () => {
    expect(dueState({ ...ms(), dueOn: '2026-12-11' } as never, paid(400_000), '2026-12-14').state).toBe('paid');
    expect(dueState(ms({ startsOn: '2026-12-10' }), paid(0), TODAY).state).toBe('not_started');
    expect(dueState(ms({ startsOn: '2026-12-01' }), paid(0), TODAY)).toMatchObject({ state: 'late', lateFrom: '2026-12-01' });
  });
  it.fails('the pay-by day wins over "not started"', () => {
    expect(dueState({ ...ms({ startsOn: '2026-12-20' }), dueOn: '2026-12-11' } as never, paid(0), '2026-12-12').state).toBe('late');
  });
});

describe('R-893 the "Due amount reminders" card', () => {
  const riya = makeMember({ id: 'm-riya', fullName: 'Riya Sharma', phone: '+919876543210' });
  const noPhone = makeMember({ id: 'm-amit', fullName: 'Amit Rao', phone: '' });
  const gone = makeMember({ id: 'm-left', fullName: 'Left Person', archived: true });
  const due = (id: string, memberId: string, over = {}) =>
    ({ ...makeMembership({ id, memberId, startsOn: '2026-12-01', endsOn: '2027-02-28', priceP: 400_000, joiningFeeP: 0 }), dueOn: '2026-12-11', ...over }) as never;

  it.fails('one row per unpaid member due that day: name and phone; no number shows null; left and cancelled never show', () => {
    const list = feeDueRows({
      members: [riya, noPhone, gone],
      memberships: [due('a', 'm-riya'), due('b', 'm-amit'), due('c', 'm-left'), due('d', 'm-riya', { cancelled: true })],
      payments: [],
      today: '2026-12-11',
    });
    expect(list.day).toBe('2026-12-11');
    expect(list.rows.map((r) => [r.name, r.phone])).toEqual([
      ['Amit Rao', null],
      ['Riya Sharma', '+919876543210'],
    ]);
  });
  it.fails('a paid member and a snoozed member leave; the snoozed one comes back on its day', () => {
    const snoozed = due('a', 'm-riya', { dueSnoozeUntil: '2026-12-15' });
    expect(feeDueRows({ members: [riya], memberships: [snoozed], payments: [], today: '2026-12-11' }).rows).toHaveLength(0);
    expect(feeDueRows({ members: [riya], memberships: [snoozed], payments: [], today: '2026-12-15' }).rows).toHaveLength(1);
    const paidUp = [makePayment({ membershipId: 'a', amountP: 400_000 })];
    expect(feeDueRows({ members: [riya], memberships: [due('a', 'm-riya')], payments: paidUp, today: '2026-12-11' }).rows).toHaveLength(0);
  });
  it.fails('at most 10 rows, and the total for "See all N in Dues"', () => {
    const members = Array.from({ length: 12 }, (_, i) => makeMember({ id: `m${i}`, fullName: `Member ${String(i).padStart(2, '0')}` }));
    const memberships = members.map((m, i) => due(`ms${i}`, m.id));
    const list = feeDueRows({ members, memberships, payments: [], today: '2026-12-11' });
    expect(list.rows).toHaveLength(10);
    expect(list.total).toBe(12);
  });
  it.fails('Remind me later: tomorrow up to 15 days ahead, never past the plan end; who snoozed is kept', () => {
    expect(snoozeRange('2026-12-11', '2027-02-28')).toEqual({ from: '2026-12-12', to: '2026-12-26' });
    expect(snoozeRange('2026-12-11', '2026-12-15')).toEqual({ from: '2026-12-12', to: '2026-12-15' });
    expect(snoozeRange('2026-12-11', '2026-12-11')).toBeNull();
    expect(snoozeAllowed('2026-12-11', '2026-12-11', '2027-02-28')).toBe(false);
    expect(snoozeAllowed('2026-12-27', '2026-12-11', '2027-02-28')).toBe(false);
    const m = applySnooze(due('a', 'm-riya'), '2026-12-15', { id: 's1', name: 'Ramesh' }, 1_000);
    expect(m).toMatchObject({ dueSnoozeUntil: '2026-12-15', dueSnoozedBy: 's1', dueSnoozedByName: 'Ramesh', dueSnoozedAt: 1_000 });
  });
  it.fails('the title names the day; the push is always a count, even for one', () => {
    expect(feeDueTitle('2026-12-11')).toBe('Due amount reminders - due on Fri, 11 Dec');
    expect(feeDuePushWords(1)).toBe('1 member has a fee due today.');
    expect(feeDuePushWords(3)).toBe('3 members have fees due today.');
  });
});

describe('R-893 fee_due alert kind', () => {
  const raw = { ok: true, alerts: [{ id: 'a1', kind: 'fee_due', line: '3 members have fees due today.', route: '/money/dues', urgent: true, at: 1 }] };
  it.fails('the admin app reads a fee_due alert', () => {
    expect(gymAlertsFrom(raw)?.map((a) => a.kind)).toEqual(['fee_due']);
  });
  it.fails('a trainer never gets fee_due; the owner and the front desk do', () => {
    const list = [{ id: 'a1', kind: 'fee_due', line: 'x', route: '/', urgent: true, at: 1 }] as unknown as GymAlert[];
    const forRole = alertsFor as unknown as (l: GymAlert[], r: 'owner' | 'staff', o?: { trainer: boolean }) => GymAlert[];
    expect(forRole(list, 'staff', { trainer: true })).toHaveLength(0);
    expect(forRole(list, 'staff', { trainer: false })).toHaveLength(1);
    expect(forRole(list, 'owner', { trainer: true })).toHaveLength(1);
  });
});
