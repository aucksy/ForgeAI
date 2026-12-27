import { describe, expect, it } from 'vitest';
import {
  categoryLabel,
  categoryOptions,
  EXPENSE_CATEGORIES,
  expensesInMonth,
  gstInDays,
  monthBounds,
  monthSummary,
  monthTitle,
  shiftMonth,
  shopOrdersCut,
  shopTakingsP,
  totalsByCategory,
  totalsByMonth,
} from '../../src/crm/logic/expenses';
import type { Expense } from '../../src/crm/types';
import { VALID_GSTIN, makePayment } from './fixtures';

let seq = 0;
function makeExpense(over: Partial<Expense> = {}): Expense {
  seq += 1;
  return {
    id: `exp_${seq}`,
    gymId: 'gym_1',
    spentOn: '2026-10-05',
    amountP: 1_000_000,
    category: 'rent',
    note: null,
    createdAt: seq,
    ...over,
  };
}

describe('monthSummary', () => {
  it('counts only standing receipts paid in the month, minus that month’s spend', () => {
    const payments = [
      makePayment({ paidOn: '2026-10-01', amountP: 300_000 }),
      makePayment({ paidOn: '2026-10-31', amountP: 200_000 }),
      makePayment({ paidOn: '2026-10-15', amountP: 999_999, voided: true }),
      makePayment({ paidOn: '2026-09-30', amountP: 50_000 }),
      makePayment({ paidOn: '2026-11-01', amountP: 70_000 }),
    ];
    const expenses = [
      makeExpense({ spentOn: '2026-10-02', amountP: 100_000 }),
      makeExpense({ spentOn: '2026-10-31', amountP: 50_050 }),
      makeExpense({ spentOn: '2026-09-30', amountP: 400_000 }),
    ];
    expect(monthSummary(payments, expenses, '2026-10')).toEqual({
      feesP: 500_000,
      shopP: 0,
      collectedP: 500_000,
      spentP: 150_050,
      profitP: 349_950,
    });
  });

  it('goes negative when the month spent more than it collected', () => {
    const s = monthSummary([makePayment({ paidOn: '2026-10-03', amountP: 100 })], [makeExpense({ amountP: 500 })], '2026-10');
    expect(s.profitP).toBe(-400);
  });

  it('is all zeros for an empty month', () => {
    expect(monthSummary([], [], '2026-10')).toEqual({ feesP: 0, shopP: 0, collectedP: 0, spentP: 0, profitP: 0 });
  });
});

// R-1207, line 14: the line under Profit follows the rule of the receipt (receiptDoc.ts).
describe('gstInDays', () => {
  const inOctober = (over: Parameters<typeof makePayment>[0], gymGstin: string | null = null) =>
    gstInDays([makePayment({ paidOn: '2026-10-15', gstinAtSale: VALID_GSTIN, ...over })], '2026-10-01', '2026-10-31', gymGstin);

  it('counts the first and the last day, and no day outside them', () => {
    expect(inOctober({ paidOn: '2026-10-01' })).toBe(true);
    expect(inOctober({ paidOn: '2026-10-31' })).toBe(true);
    expect(inOctober({ paidOn: '2026-09-30' })).toBe(false);
    expect(inOctober({ paidOn: '2026-11-01' })).toBe(false);
  });

  it('a cancelled receipt, a wrong number, or no number when the money was taken: no GST', () => {
    expect(inOctober({ voided: true })).toBe(false);
    expect(inOctober({ gstinAtSale: '27AAPFU0939F1ZX' })).toBe(false);
    expect(inOctober({ gstinAtSale: null }, VALID_GSTIN)).toBe(false);
  });

  it('an old record without the field uses the number the gym has today', () => {
    const old = makePayment({ paidOn: '2026-10-15' });
    delete (old as { gstinAtSale?: string | null }).gstinAtSale;
    expect(gstInDays([old], '2026-10-01', '2026-10-31', VALID_GSTIN)).toBe(true);
    expect(gstInDays([old], '2026-10-01', '2026-10-31', null)).toBe(false);
  });

  it('one such receipt among others is enough, and none is no GST', () => {
    expect(gstInDays([makePayment({ paidOn: '2026-10-02' }), makePayment({ paidOn: '2026-10-03', gstinAtSale: VALID_GSTIN })], '2026-10-01', '2026-10-31', null)).toBe(true);
    expect(gstInDays([], '2026-10-01', '2026-10-31', VALID_GSTIN)).toBe(false);
  });

  it('changes no sum', () => {
    const row = { paidOn: '2026-10-15', amountP: 150_000 };
    const plain = monthSummary([makePayment({ ...row, gstinAtSale: null })], [], '2026-10');
    expect(monthSummary([makePayment({ ...row, gstinAtSale: VALID_GSTIN })], [], '2026-10')).toEqual(plain);
    expect(plain.profitP).toBe(150_000);
  });
});

describe('totals', () => {
  const expenses = [
    makeExpense({ spentOn: '2026-10-01', category: 'salary', amountP: 1_500_000 }),
    makeExpense({ spentOn: '2026-10-10', category: 'electricity', amountP: 300_000 }),
    makeExpense({ spentOn: '2026-10-20', category: 'electricity', amountP: 200_000 }),
    makeExpense({ spentOn: '2026-10-21', category: 'repairs', amountP: 500_000 }),
    makeExpense({ spentOn: '2026-09-01', category: 'rent', amountP: 2_000_000 }),
  ];

  it('sums by month', () => {
    const m = totalsByMonth(expenses);
    expect(m.get('2026-10')).toBe(2_500_000);
    expect(m.get('2026-09')).toBe(2_000_000);
    expect(m.has('2026-08')).toBe(false);
  });

  it('sums by category for one month, biggest first, ties in glossary order', () => {
    expect(totalsByCategory(expenses, '2026-10')).toEqual([
      { category: 'salary', totalP: 1_500_000, count: 1 },
      { category: 'electricity', totalP: 500_000, count: 2 },
      { category: 'repairs', totalP: 500_000, count: 1 },
    ]);
  });

  it('sums every expense when no month is given', () => {
    const all = totalsByCategory(expenses);
    expect(all[0]).toEqual({ category: 'rent', totalP: 2_000_000, count: 1 });
    expect(all.reduce((t, r) => t + r.totalP, 0)).toBe(4_500_000);
  });
});

describe('expensesInMonth', () => {
  it('keeps only the month and lists newest first, later entry first on the same day', () => {
    const a = makeExpense({ spentOn: '2026-10-05', createdAt: 1 });
    const b = makeExpense({ spentOn: '2026-10-05', createdAt: 2 });
    const c = makeExpense({ spentOn: '2026-10-20' });
    const d = makeExpense({ spentOn: '2026-11-01' });
    expect(expensesInMonth([a, b, c, d], '2026-10').map((e) => e.id)).toEqual([c.id, b.id, a.id]);
  });
});

describe('R-1207: the shop in the profit', () => {
  const at = (day: string, time = '12:00') => Date.parse(`${day}T${time}:00+05:30`);
  const order = (day: string, totalP: number, status: 'ordered' | 'ready' | 'collected' | 'cancelled' = 'collected', time?: string) => ({ status, totalP, updatedAt: at(day, time) });

  it('shopTakingsP counts orders handed over, on the first and the last day too', () => {
    const orders = [
      order('2026-10-04', 1),
      order('2026-10-05', 10, 'collected', '00:05'),
      order('2026-10-10', 100, 'collected', '23:55'),
      order('2026-10-11', 1_000),
      order('2026-10-07', 10_000, 'ready'),
      order('2026-10-07', 20_000, 'ordered'),
      order('2026-10-07', 40_000, 'cancelled'),
    ];
    expect(shopTakingsP(orders, '2026-10-05', '2026-10-10')).toBe(110);
    expect(shopTakingsP([], '2026-10-05', '2026-10-10')).toBe(0);
  });

  it('shopOrdersCut: a full list of 300 that starts after the first asked day', () => {
    const list = (n: number, oldest: string) => [{ createdAt: at(oldest) }, ...Array.from({ length: n - 1 }, () => ({ createdAt: at('2026-10-20') }))];
    expect(shopOrdersCut(list(300, '2026-10-02'), '2026-10-01')).toBe(true);
    expect(shopOrdersCut(list(299, '2026-10-02'), '2026-10-01')).toBe(false);
    expect(shopOrdersCut(list(300, '2026-10-01'), '2026-10-01')).toBe(false);
    expect(shopOrdersCut(list(300, '2026-09-30'), '2026-10-01')).toBe(false);
    expect(shopOrdersCut([], '2026-10-01')).toBe(false);
  });

  it('monthSummary is as before: the orders handed over in the month', () => {
    const orders = [order('2026-10-01', 5_000), order('2026-10-31', 7_000, 'collected', '23:55'), order('2026-09-30', 900, 'collected', '23:55'), order('2026-11-01', 800), order('2026-10-09', 700, 'ready')];
    expect(monthSummary([makePayment({ paidOn: '2026-10-03', amountP: 100_000 })], [makeExpense({ amountP: 30_000 })], '2026-10', orders)).toEqual({
      feesP: 100_000, shopP: 12_000, collectedP: 112_000, spentP: 30_000, profitP: 82_000,
    });
  });
});

describe('months', () => {
  it('shifts across a year boundary', () => {
    expect(shiftMonth('2026-01', -1)).toBe('2025-12');
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
  });

  it('knows each month’s first and last day, leap years included', () => {
    expect(monthBounds('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    expect(monthBounds('2026-10')).toEqual({ from: '2026-10-01', to: '2026-10-31' });
  });

  it('titles a month', () => {
    expect(monthTitle('2026-10')).toBe('October 2026');
  });
});

describe('category labels', () => {
  it('has a label for every category', () => {
    expect(categoryOptions().map((o) => o.value)).toEqual([...EXPENSE_CATEGORIES]);
    expect(categoryLabel('rent')).toBe('Rent');
  });
});
