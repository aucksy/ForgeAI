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
import { emptySnapshot, LocalCrmData, memoryStore } from '../../src/crm/data/local';
import { buildReceiptDoc, receiptFacts } from '../../src/crm/logic/receiptDoc';
import { makeGym, makeMember, makeMembership, makePayment } from './fixtures';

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
  it('the front desk may give more than 10% off (owner, 4 Dec 2026: no limit)', () => {
    expect(validateSale(sale({ priceP: 300_000, collectNowP: 0, dueOn: '2026-12-11' }), [], TODAY, 'staff')).toBeNull();
    expect('STAFF_MAX_DISCOUNT_PCT' in selling).toBe(false);
    expect('staffLowestPrice' in selling).toBe(false);
  });
  it('a discount needs a reason', () => {
    expect(validateSale(sale({ discountReason: null }), [], TODAY, 'staff')).toEqual({
      field: 'discountReason',
      message: 'Pick a reason for the discount.',
    });
  });
  it('a discount bigger than the plan price is refused', () => {
    expect(validateSale(sale({ priceP: -1 }), [], TODAY, 'owner')?.message).toBe('The discount cannot be more than the plan price of ₹4,500.');
  });
  it('something still due needs a pay-by day, today or later, within 60 days', () => {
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
  it('coming before the day, today on it, late after it', () => {
    const m = { ...ms(), dueOn: '2026-12-11' } as never;
    expect(dueState(m, paid(200_000), '2026-12-10')).toMatchObject({ state: 'coming', unpaidP: 200_000, dueOn: '2026-12-11' });
    expect(dueState(m, paid(200_000), '2026-12-11')).toMatchObject({ state: 'today' });
    expect(dueState(m, paid(200_000), '2026-12-14')).toMatchObject({ state: 'late', lateDays: 3, lateFrom: '2026-12-11' });
  });
  it('paid in full is paid; an old sale with no day keeps the old rule', () => {
    expect(dueState({ ...ms(), dueOn: '2026-12-11' } as never, paid(400_000), '2026-12-14').state).toBe('paid');
    expect(dueState(ms({ startsOn: '2026-12-10' }), paid(0), TODAY).state).toBe('not_started');
    expect(dueState(ms({ startsOn: '2026-12-01' }), paid(0), TODAY)).toMatchObject({ state: 'late', lateFrom: '2026-12-01' });
  });
  it('the pay-by day wins over "not started"', () => {
    expect(dueState({ ...ms({ startsOn: '2026-12-20' }), dueOn: '2026-12-11' } as never, paid(0), '2026-12-12').state).toBe('late');
  });
});

describe('R-893 the "Due amount reminders" card', () => {
  const riya = makeMember({ id: 'm-riya', fullName: 'Riya Sharma', phone: '+919876543210' });
  const noPhone = makeMember({ id: 'm-amit', fullName: 'Amit Rao', phone: '' });
  const gone = makeMember({ id: 'm-left', fullName: 'Left Person', archived: true });
  const due = (id: string, memberId: string, over = {}) =>
    ({ ...makeMembership({ id, memberId, startsOn: '2026-12-01', endsOn: '2027-02-28', priceP: 400_000, joiningFeeP: 0 }), dueOn: '2026-12-11', ...over }) as never;

  it('one row per unpaid member due that day: name and phone; no number shows null; left and cancelled never show', () => {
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
  it('a paid member and a snoozed member leave; the snoozed one comes back on its day', () => {
    const snoozed = due('a', 'm-riya', { dueSnoozeUntil: '2026-12-15' });
    expect(feeDueRows({ members: [riya], memberships: [snoozed], payments: [], today: '2026-12-11' }).rows).toHaveLength(0);
    expect(feeDueRows({ members: [riya], memberships: [snoozed], payments: [], today: '2026-12-15' }).rows).toHaveLength(1);
    const paidUp = [makePayment({ membershipId: 'a', amountP: 400_000 })];
    expect(feeDueRows({ members: [riya], memberships: [due('a', 'm-riya')], payments: paidUp, today: '2026-12-11' }).rows).toHaveLength(0);
  });
  it('at most 10 rows, and the total for "See all N in Dues"', () => {
    const members = Array.from({ length: 12 }, (_, i) => makeMember({ id: `m${i}`, fullName: `Member ${String(i).padStart(2, '0')}` }));
    const memberships = members.map((m, i) => due(`ms${i}`, m.id));
    const list = feeDueRows({ members, memberships, payments: [], today: '2026-12-11' });
    expect(list.rows).toHaveLength(10);
    expect(list.total).toBe(12);
  });
  it('Remind me later: tomorrow up to 15 days ahead, never past the plan end; applySnooze writes who on this device', () => {
    expect(snoozeRange('2026-12-11', '2027-02-28')).toEqual({ from: '2026-12-12', to: '2026-12-26' });
    expect(snoozeRange('2026-12-11', '2026-12-15')).toEqual({ from: '2026-12-12', to: '2026-12-15' });
    expect(snoozeRange('2026-12-11', '2026-12-11')).toBeNull();
    expect(snoozeAllowed('2026-12-11', '2026-12-11', '2027-02-28')).toBe(false);
    expect(snoozeAllowed('2026-12-27', '2026-12-11', '2027-02-28')).toBe(false);
    const m = applySnooze(due('a', 'm-riya'), '2026-12-15', { id: 's1', name: 'Ramesh' }, 1_000);
    expect(m).toMatchObject({ dueSnoozeUntil: '2026-12-15', dueSnoozedBy: 's1', dueSnoozedByName: 'Ramesh', dueSnoozedAt: 1_000 });
  });
  // R-893 G5 B3: the row is the member; picking a day must move every plan that put them on the card.
  it('a member with two due plans is one row that carries both plans and the earlier last day', () => {
    const list = feeDueRows({
      members: [riya],
      memberships: [due('a', 'm-riya'), due('b', 'm-riya', { endsOn: '2027-01-10' })],
      payments: [],
      today: '2026-12-11',
    });
    expect(list.rows).toHaveLength(1);
    expect(list.rows[0]).toMatchObject({ membershipIds: ['a', 'b'], endsOn: '2027-01-10' });
    const both = [due('a', 'm-riya', { dueSnoozeUntil: '2026-12-15' }), due('b', 'm-riya', { dueSnoozeUntil: '2026-12-15' })];
    expect(feeDueRows({ members: [riya], memberships: both, payments: [], today: '2026-12-11' }).rows).toHaveLength(0);
  });
  it('the title names the day; the push is always a count, even for one', () => {
    expect(feeDueTitle('2026-12-11')).toBe('Due amount reminders - due on Fri, 11 Dec');
    expect(feeDuePushWords(1)).toBe('1 member has a fee due today.');
    expect(feeDuePushWords(3)).toBe('3 members have fees due today.');
  });
});

describe('R-893 fee_due alert kind', () => {
  const raw = { ok: true, alerts: [{ id: 'a1', kind: 'fee_due', line: '3 members have fees due today.', route: '/money/dues', urgent: true, at: 1 }] };
  it('the admin app reads a fee_due alert', () => {
    expect(gymAlertsFrom(raw)?.map((a) => a.kind)).toEqual(['fee_due']);
  });
  // R-893 (owner, 4 Dec 2026, "I'm okay with second"): a person who is front desk AND ticked as Trainer gets it too.
  it('the owner and every staff key get fee_due, also one ticked as Trainer', () => {
    const list = [{ id: 'a1', kind: 'fee_due', line: 'x', route: '/', urgent: true, at: 1 }] as unknown as GymAlert[];
    expect(alertsFor(list, 'staff')).toHaveLength(1);
    expect(alertsFor(list, 'owner')).toHaveLength(1);
  });
});

// R-893 G5 B4/B6: the numbers and names as SAVED, not only what the sheet shows.
describe('R-893 the saved sale and the saved snooze', () => {
  const setup = async () => {
    const db = new LocalCrmData({ store: memoryStore(), seed: () => emptySnapshot(0, 'Gym'), today: () => TODAY, now: () => 5_000 });
    const m = await db.createMember({ fullName: 'Riya Sharma', phone: '+919876543210' } as never);
    const plan = await db.createPlan({ name: '3 Months', durationUnit: 'month', durationCount: 3, priceP: 450_000, joiningFeeP: 0, description: null, active: true, sortOrder: 1 } as never);
    const sell = (over: Record<string, unknown>) =>
      db.sellMembership({ memberId: m.id, planId: plan.id, startsOn: TODAY, joiningFeeP: 0, notes: null, method: 'cash', reference: null, paidOn: TODAY, soldBy: 'st-2', soldByName: 'Sunita', ...over } as never);
    return { db, sell };
  };
  it('Change price lower: the plan price stays the list price, the gap is the discount, the reason is saved', async () => {
    const { sell } = await setup();
    const { membership } = await sell({ priceP: 120_000, collectNowP: 120_000, discountReason: 'Friend or family', listPriceP: null });
    expect(membership).toMatchObject({ priceP: 120_000, listPriceP: 450_000, discountReason: 'Friend or family' });
  });
  it('a typed LOWER list price is never saved as the list price (no discount hidden)', async () => {
    const { sell } = await setup();
    const { membership } = await sell({ priceP: 120_000, collectNowP: 120_000, discountReason: 'Other', listPriceP: 120_000 });
    expect(membership.listPriceP).toBe(450_000);
  });
  it('Change price higher plus a discount: the higher price is the list price and the discount is off it', async () => {
    const { sell } = await setup();
    const { membership, payment } = await sell({ priceP: 450_000, collectNowP: 450_000, discountReason: 'Festival offer', listPriceP: 500_000 });
    expect(membership).toMatchObject({ priceP: 450_000, listPriceP: 500_000, discountReason: 'Festival offer' });
    const doc = buildReceiptDoc({ gym: makeGym(), payment: payment!, member: null, membership, memberPayments: [payment!], today: TODAY });
    // 2nd G5 review B1: the owner's raised price is not the plan's price.
    expect(membership.ownPrice).toBe(true);
    expect(doc.plan).toMatchObject({ priceP: 500_000, discountP: 50_000 });
    expect(receiptFacts(doc)[0]).toMatchObject({ label: 'Plan total', value: '₹5,000 − ₹500 discount = ₹4,500' });
    expect(JSON.stringify(doc)).not.toContain('Plan price');
    expect(JSON.stringify(doc)).not.toContain('Festival offer');
  });
  it('a discount off the plan price prints "Plan price" on the receipt, never the reason', async () => {
    const { sell } = await setup();
    const { membership, payment } = await sell({ priceP: 400_000, collectNowP: 400_000, discountReason: 'Festival offer' });
    expect(membership.ownPrice).toBeUndefined();
    const doc = buildReceiptDoc({ gym: makeGym(), payment: payment!, member: null, membership, memberPayments: [payment!], today: TODAY });
    expect(doc.plan).toMatchObject({ priceP: 450_000, discountP: 50_000 });
    expect(receiptFacts(doc)[0]).toMatchObject({ label: 'Plan total', value: '₹4,500 − ₹500 discount = ₹4,000' });
    expect(JSON.stringify(doc)).not.toContain('Festival offer');
  });
  // 2nd G5 review C1: the owner's rule holds on the save path too, not only in the sell sheet.
  it('a price below the plan price with no reason is not saved', async () => {
    const { db, sell } = await setup();
    await expect(sell({ priceP: 400_000, collectNowP: 400_000 })).rejects.toThrow('Pick a reason for the discount.');
    await expect(sell({ priceP: 400_000, collectNowP: 400_000, discountReason: '  ' })).rejects.toThrow('Pick a reason for the discount.');
    expect((await db.load()).memberships).toHaveLength(0);
    await expect(sell({ priceP: 450_000, collectNowP: 450_000 })).resolves.toBeTruthy();
    await expect(sell({ priceP: 500_000, collectNowP: 500_000, listPriceP: 500_000 })).resolves.toBeTruthy();
  });
  it('snoozeFeeDue keeps the day and who on the SAVED plan (browser-only gym)', async () => {
    const { db, sell } = await setup();
    const { membership } = await sell({ priceP: 450_000, collectNowP: 200_000, dueOn: '2026-12-11' });
    await db.snoozeFeeDue(membership.id, '2026-12-08', { id: 'st-2', name: 'Sunita' });
    const saved = (await db.load()).memberships.find((x) => x.id === membership.id);
    expect(saved).toMatchObject({ dueSnoozeUntil: '2026-12-08', dueSnoozedBy: 'st-2', dueSnoozedByName: 'Sunita', dueSnoozedAt: 5_000 });
  });
});
