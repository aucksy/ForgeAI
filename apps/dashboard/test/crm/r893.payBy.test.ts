/**
 * R-893 G5 (coordinator decisions, 4 Dec 2026): the pay-by day on the member page, the receipt, Money > Dues and
 * Today; "Paid upfront" only for a sale paid in full now. Design: docs/designs/R-893.md, approved board.
 */
import { describe, expect, it } from 'vitest';

import { validateSale, PAID_UPFRONT, type SaleInput } from '../../src/crm/logic/selling';
import {
  DESK_MOVE_RULE,
  dueDayProblem,
  dueState,
  payByWords,
  stillDueLine,
  withMovedDueOn,
} from '../../src/crm/logic/feeDue';
import { emptySnapshot, LocalCrmData, memoryStore } from '../../src/crm/data/local';
import { buildReceiptDoc } from '../../src/crm/logic/receiptDoc';
import { makeGym, makeMembership, makePayment } from './fixtures';

const TODAY = '2026-12-04';

const plan = (over: Record<string, unknown> = {}) =>
  ({ ...makeMembership({ id: 'ms-riya', startsOn: '2026-12-10', endsOn: '2027-03-09', priceP: 400_000, listPriceP: 450_000, joiningFeeP: 0 }), ...over }) as never;
const paid = (amountP: number) => [makePayment({ membershipId: 'ms-riya', amountP })];

describe('R-893 pay-by words (Money > Dues, member page)', () => {
  it('Dues "Pay by": a day ahead, today, late, none', () => {
    const m = plan({ dueOn: '2026-12-11' });
    expect(payByWords(dueState(m, paid(200_000), TODAY), TODAY)).toBe('Fri, 11 Dec (in 7 days)');
    expect(payByWords(dueState(m, paid(200_000), '2026-12-10'), '2026-12-10')).toBe('Fri, 11 Dec (in 1 day)');
    expect(payByWords(dueState(m, paid(200_000), '2026-12-11'), '2026-12-11')).toBe('Today');
    expect(payByWords(dueState(m, paid(200_000), '2026-12-12'), '2026-12-12')).toBe('1 day late (due on Fri, 11 Dec)');
    expect(payByWords(dueState(m, paid(200_000), '2026-12-14'), '2026-12-14')).toBe('3 days late (due on Fri, 11 Dec)');
    expect(payByWords(dueState(plan({ startsOn: '2026-12-01' }), paid(0), TODAY), TODAY)).toBe('No day set');
  });
  it('member page line: amount and day; nothing when paid', () => {
    const m = plan({ dueOn: '2026-12-11' });
    expect(stillDueLine(dueState(m, paid(200_000), TODAY), '₹2,000')).toBe('Still due: ₹2,000 by Fri, 11 Dec');
    expect(stillDueLine(dueState(m, paid(200_000), '2026-12-11'), '₹2,000')).toBe('Still due: ₹2,000 by today, Fri, 11 Dec');
    expect(stillDueLine(dueState(m, paid(200_000), '2026-12-14'), '₹2,000')).toBe('Still due: ₹2,000 · 3 days late (due on Fri, 11 Dec)');
    expect(stillDueLine(dueState(plan({ startsOn: '2026-12-01' }), paid(0), TODAY), '₹4,000')).toBe('Still due: ₹4,000 · no pay-by day');
    expect(stillDueLine(dueState(m, paid(400_000), TODAY), '₹0')).toBeNull();
  });
});

describe('R-893 Change pay-by day: who may set or move it (same rule as the server, 0126)', () => {
  it('everyone: a real day, not past, within 60 days, not on a cancelled plan', () => {
    const m = plan({ dueOn: '2026-12-11' });
    expect(dueDayProblem(m, 'nope', TODAY, true)).toBe('Pick the day the member will pay the rest.');
    expect(dueDayProblem(m, '2026-12-03', TODAY, true)).toContain('cannot be in the past');
    expect(dueDayProblem(m, '2027-02-03', TODAY, true)).toBe('Pick a day within 60 days.');
    expect(dueDayProblem(plan({ dueOn: '2026-12-11', cancelled: true }), '2026-12-12', TODAY, true)).toBe('This plan was cancelled.');
    expect(dueDayProblem(m, '2027-01-30', TODAY, true)).toBeNull();
  });
  it('front desk: a first day only before the plan starts', () => {
    expect(dueDayProblem(plan(), '2026-12-11', TODAY, false)).toBeNull();
    expect(dueDayProblem(plan({ startsOn: '2026-12-01' }), '2026-12-11', TODAY, false)).toBe(
      'Only the owner can set a pay-by day on a plan that has already started.',
    );
    expect(dueDayProblem(plan({ startsOn: '2026-12-01' }), '2026-12-11', TODAY, true)).toBeNull();
  });
  it('front desk: moves a set day once, by up to 15 days; the owner any time', () => {
    const m = plan({ dueOn: '2026-12-11', dueMoves: 0 });
    expect(dueDayProblem(m, '2026-12-26', TODAY, false)).toBeNull();
    expect(dueDayProblem(m, '2026-12-27', TODAY, false)).toBe('The front desk can move it by up to 15 days, to Sat, 26 Dec at the latest.');
    const moved = plan({ dueOn: '2026-12-18', dueMoves: 1 });
    expect(dueDayProblem(moved, '2026-12-20', TODAY, false)).toBe('This pay-by day was already moved once. Only the owner can move it again.');
    expect(dueDayProblem(moved, '2026-12-18', TODAY, false)).toBeNull();
    expect(dueDayProblem(moved, '2026-12-30', TODAY, true)).toBeNull();
    expect(DESK_MOVE_RULE).toContain('once, by up to 15 days');
  });
  it('a move counts once, stamps who, and ends any snooze', () => {
    const m = plan({ dueOn: '2026-12-11', dueMoves: 0, dueSnoozeUntil: '2026-12-13', dueSnoozedBy: 's1' });
    const next = withMovedDueOn(m, '2026-12-18', { id: 'st-2', name: 'Sunita' }, 9_000);
    expect(next).toMatchObject({ dueOn: '2026-12-18', dueMoves: 1, dueSetBy: 'st-2', dueSetByName: 'Sunita', dueSetAt: 9_000, dueSnoozeUntil: null, dueSnoozedBy: null });
    expect(withMovedDueOn(plan(), '2026-12-11', { id: 'st-2', name: 'Sunita' }, 9_000)).toMatchObject({ dueOn: '2026-12-11', dueMoves: 0 });
  });
});

describe('R-893 "Paid upfront" only when nothing is left to pay', () => {
  const sale = (over: Record<string, unknown> = {}): SaleInput =>
    ({
      planId: 'plan-3m', startsOn: TODAY, endsOn: '2027-03-03', priceP: 420_000, listPriceP: 450_000, joiningFeeP: 0, listJoiningFeeP: 0,
      collectNowP: 420_000, paidOn: TODAY, discountReason: PAID_UPFRONT, dueOn: null, ...over,
    }) as SaleInput;
  it('paid in full now: allowed', () => {
    expect(validateSale(sale(), [], TODAY, 'staff')).toBeNull();
  });
  it('money still due: refused with a reason, on the sheet and on the save path', async () => {
    expect(validateSale(sale({ collectNowP: 200_000, dueOn: '2026-12-11' }), [], TODAY, 'staff')).toEqual({
      field: 'discountReason',
      message: '"Paid upfront" is only for a sale paid in full now. Pick another reason.',
    });
    const db = new LocalCrmData({ store: memoryStore(), seed: () => emptySnapshot(0, 'Gym'), today: () => TODAY, now: () => 5_000 });
    const m = await db.createMember({ fullName: 'Riya Sharma', phone: '+919876543210' } as never);
    const p = await db.createPlan({ name: '3 Months', durationUnit: 'month', durationCount: 3, priceP: 450_000, joiningFeeP: 0, description: null, active: true, sortOrder: 1 } as never);
    const sell = (over: Record<string, unknown>) =>
      db.sellMembership({ memberId: m.id, planId: p.id, startsOn: TODAY, joiningFeeP: 0, notes: null, method: 'cash', reference: null, paidOn: TODAY, soldBy: 'st-2', soldByName: 'Sunita', priceP: 420_000, discountReason: PAID_UPFRONT, ...over } as never);
    await expect(sell({ collectNowP: 200_000, dueOn: '2026-12-11' })).rejects.toThrow('only for a sale paid in full now');
    await expect(sell({ collectNowP: 420_000 })).resolves.toBeTruthy();
  });
});

describe('R-893 the pay-by day, saved and printed', () => {
  const setup = async () => {
    const db = new LocalCrmData({ store: memoryStore(), seed: () => emptySnapshot(0, 'Gym'), today: () => TODAY, now: () => 5_000 });
    const m = await db.createMember({ fullName: 'Riya Sharma', phone: '+919876543210' } as never);
    const p = await db.createPlan({ name: '3 Months', durationUnit: 'month', durationCount: 3, priceP: 450_000, joiningFeeP: 0, description: null, active: true, sortOrder: 1 } as never);
    const { membership, payment } = await db.sellMembership({
      memberId: m.id, planId: p.id, startsOn: TODAY, joiningFeeP: 0, notes: null, method: 'cash', reference: null, paidOn: TODAY,
      soldBy: 'st-2', soldByName: 'Sunita', priceP: 450_000, collectNowP: 200_000, dueOn: '2026-12-11',
    } as never);
    return { db, membership, payment: payment! };
  };
  it('the receipt says when the rest is due; nothing once paid or with no day', async () => {
    const { membership, payment } = await setup();
    const doc = buildReceiptDoc({ gym: makeGym(), payment, member: null, membership, memberPayments: [payment], today: TODAY });
    expect(doc.payByLine).toBe('Pay the rest by Fri, 11 Dec 2026');
    const full = makePayment({ membershipId: membership.id, amountP: 250_000 });
    expect(buildReceiptDoc({ gym: makeGym(), payment, member: null, membership, memberPayments: [payment, full], today: TODAY }).payByLine).toBeNull();
    const noDay = { ...membership, dueOn: null } as never;
    expect(buildReceiptDoc({ gym: makeGym(), payment, member: null, membership: noDay, memberPayments: [payment], today: TODAY }).payByLine).toBeNull();
  });
  it('setDueOn saves the moved day; a second desk move is refused and nothing changes', async () => {
    const { db, membership } = await setup();
    // The plan started today, so a first day on it is the owner's; the desk moves the sale's day.
    await db.setDueOn(membership.id, '2026-12-18', { id: 'st-2', name: 'Sunita' }, false);
    let saved = (await db.load()).memberships.find((x) => x.id === membership.id);
    expect(saved).toMatchObject({ dueOn: '2026-12-18', dueMoves: 1, dueSetBy: 'st-2', dueSetByName: 'Sunita' });
    await expect(db.setDueOn(membership.id, '2026-12-20', { id: 'st-2', name: 'Sunita' }, false)).rejects.toThrow('already moved once');
    saved = (await db.load()).memberships.find((x) => x.id === membership.id);
    expect(saved).toMatchObject({ dueOn: '2026-12-18' });
    await db.setDueOn(membership.id, '2026-12-30', { id: 'own', name: 'Owner' }, true);
    saved = (await db.load()).memberships.find((x) => x.id === membership.id);
    expect(saved).toMatchObject({ dueOn: '2026-12-30', dueMoves: 2 });
  });
});
