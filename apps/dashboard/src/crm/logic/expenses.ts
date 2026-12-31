/**
 * Kharcha (expenses) — money going OUT, so the panel can show what the gym actually kept.
 *
 * Pure: no store, no React. Every amount is whole paise; a month is a `'YYYY-MM'` key, the same
 * bucket `monthKey` gives every other report. "Collected" counts only receipts that still stand
 * (a voided receipt is money that never really came in), so profit here agrees with the Money
 * screen's totals for the same month.
 */

import { addMonths, dateISOFromEpoch, monthKey, toISO, type DateISO } from './dates';
import { gstAppliesTo } from './gst';
import { sumPaise, type Paise } from './money';
import { takenHere } from './payments';
import type { Expense, ExpenseCategory, Payment } from '../types';

/** Display order everywhere: the big fixed costs first, "other" last. */
export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'rent',
  'salary',
  'electricity',
  'equipment',
  'stock',
  'repairs',
  'other',
];

/** The category's name on screen. */
export function categoryLabel(category: ExpenseCategory): string {
  switch (category) {
    case 'rent':
      return 'Rent';
    case 'salary':
      return 'Salary';
    case 'electricity':
      return 'Electricity';
    case 'equipment':
      return 'Equipment';
    case 'stock':
      return 'Supplement stock';
    case 'repairs':
      return 'Repairs';
    default:
      return 'Other';
  }
}

export function categoryOptions(): { value: ExpenseCategory; label: string }[] {
  return EXPENSE_CATEGORIES.map((c) => ({ value: c, label: categoryLabel(c) }));
}

/** `'YYYY-MM'` shifted by whole months (negative goes back). */
export function shiftMonth(month: string, by: number): string {
  return monthKey(addMonths(`${month}-01`, by));
}

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** `October 2026` for a `'YYYY-MM'` key. Month names stay English: owners read them that way. */
export function monthTitle(month: string): string {
  const [y, m] = month.split('-').map(Number);
  if (!y || !m || m < 1 || m > 12) return month;
  return `${MONTHS_EN[m - 1]} ${y}`;
}

/** First and last day of a `'YYYY-MM'` month. */
export function monthBounds(month: string): { from: string; to: string } {
  const [y, m] = month.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { from: toISO(y, m, 1), to: toISO(y, m, last) };
}

/** The month's expenses, newest first (same day: the one entered last first). */
export function expensesInMonth(expenses: readonly Expense[], month: string): Expense[] {
  return expenses
    .filter((e) => monthKey(e.spentOn) === month)
    .sort((a, b) => b.spentOn.localeCompare(a.spentOn) || b.createdAt - a.createdAt);
}

/** Spend per `'YYYY-MM'`. Months with nothing spent are absent. */
export function totalsByMonth(expenses: readonly Expense[]): Map<string, Paise> {
  const out = new Map<string, Paise>();
  for (const e of expenses) {
    const k = monthKey(e.spentOn);
    out.set(k, (out.get(k) ?? 0) + Math.round(e.amountP));
  }
  return out;
}

/**
 * Spend per category for one month (or for every expense given when `month` is omitted),
 * biggest first, only categories with money in them.
 */
export function totalsByCategory(
  expenses: readonly Expense[],
  month?: string,
): { category: ExpenseCategory; totalP: Paise; count: number }[] {
  const rows = new Map<ExpenseCategory, { totalP: Paise; count: number }>();
  for (const e of expenses) {
    if (month !== undefined && monthKey(e.spentOn) !== month) continue;
    const row = rows.get(e.category) ?? { totalP: 0, count: 0 };
    row.totalP += Math.round(e.amountP);
    row.count += 1;
    rows.set(e.category, row);
  }
  return [...rows.entries()]
    .map(([category, r]) => ({ category, ...r }))
    .sort(
      (a, b) =>
        b.totalP - a.totalP || EXPENSE_CATEGORIES.indexOf(a.category) - EXPENSE_CATEGORIES.indexOf(b.category),
    );
}

export interface MonthSummary {
  /** Fee receipts in the month that were not voided. */
  feesP: Paise;
  /**
   * Admin audit C7-14 (16 Oct 2026): shop orders handed over (collected) in the month. Profit left
   * them out while counting the supplement stock bought for the shop as Kharcha, so a gym with a
   * shop saw its profit far too low. Stock stays a Kharcha (money that went out that month).
   */
  shopP: Paise;
  /** Fees + shop: all the money that came in. */
  collectedP: Paise;
  spentP: Paise;
  /** collected − spent; negative when the month lost money. */
  profitP: Paise;
}

/** The part of a shop order the summary reads (shop/logic.ts Order). */
export interface ShopTakings {
  status: 'ordered' | 'ready' | 'collected' | 'cancelled';
  totalP: Paise;
  /** When it last changed; for a collected order, when it was handed over (epoch ms). */
  updatedAt: number;
}

/** The shop orders handed over from `from` to `to`, both days in (R-1207, line 37). PURE. */
export function shopTakingsP(orders: readonly ShopTakings[], from: DateISO, to: DateISO): Paise {
  return sumPaise(
    orders
      .filter((o) => {
        const day = dateISOFromEpoch(o.updatedAt);
        return o.status === 'collected' && day >= from && day <= to;
      })
      .map((o) => o.totalP),
  );
}

/** The server gives the open orders and only the newest others, this many of all (owner_orders, supabase/migrations/0219_every_open_order.sql). */
export const SHOP_ORDERS_MAX = 300;

/** R-1207, line 37: can orders be missing from the days since `from`? The list is full and starts after that day. PURE. */
export function shopOrdersCut(orders: readonly { createdAt: number }[], from: DateISO): boolean {
  if (orders.length < SHOP_ORDERS_MAX) return false;
  return dateISOFromEpoch(orders.reduce((oldest, o) => Math.min(oldest, o.createdAt), Infinity)) > from;
}

/** Collection (fees and shop), kharcha and munafa (profit) for one `'YYYY-MM'` month. */
export function monthSummary(
  payments: readonly Payment[],
  expenses: readonly Expense[],
  month: string,
  shopOrders: readonly ShopTakings[] = [],
): MonthSummary {
  const feesP = sumPaise(
    payments.filter((p) => takenHere(p) && monthKey(p.paidOn) === month).map((p) => p.amountP),
  );
  const { from, to } = monthBounds(month);
  const shopP = shopTakingsP(shopOrders, from, to);
  const collectedP = feesP + shopP;
  const spentP = sumPaise(expenses.filter((e) => monthKey(e.spentOn) === month).map((e) => e.amountP));
  return { feesP, shopP, collectedP, spentP, profitP: collectedP - spentP };
}

/**
 * R-1207, line 14: is there GST in the money taken from `from` to `to` (both days in)? The rule of the
 * receipt (receiptDoc.ts): the GSTIN the gym had when the money was taken; an old record without that
 * field uses the one of today; null means there was none.
 */
export function gstInDays(payments: readonly Payment[], from: DateISO, to: DateISO, gymGstin: string | null): boolean {
  return payments.some(
    (p) =>
      !p.voided && p.paidOn >= from && p.paidOn <= to && gstAppliesTo(p.gstinAtSale === undefined ? gymGstin : p.gstinAtSale),
  );
}
