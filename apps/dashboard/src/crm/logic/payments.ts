/**
 * Payment methods — the one place their order and labels are defined.
 *
 * Order matters and is not alphabetical: an Indian value gym collects cash and UPI
 * for almost everything, so those lead every dropdown and every report column. A
 * collection report whose first column is "Bank transfer" makes the owner hunt for
 * the number they actually care about.
 */

import type { Payment, PaymentMethod } from '../types';

/**
 * Admin audit C7-28 (16 Oct 2026): the method every money sheet starts on. Selling started on UPI
 * and collecting on Cash, so cash taken at a sale was counted as UPI and the drawer never matched.
 */
export const DEFAULT_PAYMENT_METHOD: PaymentMethod = 'cash';

/** Every method, in the order they appear in forms and reports. */
export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  'cash',
  'upi',
  'card',
  'bank',
  'other',
] as const;

const METHOD_LABEL = (): Record<PaymentMethod, string> => ({
  cash: 'Cash',
  upi: 'UPI',
  card: 'Card',
  bank: 'Bank transfer',
  other: 'Other',
});

/**
 * Human label for a method. Falls back to the raw value rather than an empty
 * string: a row imported from a future version with an unknown method must still
 * be readable in the ledger, not blank.
 */
export function methodLabel(method: PaymentMethod): string {
  return METHOD_LABEL()[method] ?? String(method);
}

/**
 * R-1186: what the desk reads after a payment is saved, the same on every page: the receipt number, and that the
 * payment is only on this device when there is no internet. PURE.
 */
export function savedPaymentWords(p: Pick<Payment, 'offline' | 'receiptNo'>): string {
  return p.offline
    ? `Payment saved on this device. Receipt ${p.receiptNo}. It goes online when the internet is back.`
    : `Payment saved. Receipt ${p.receiptNo}.`;
}

/**
 * R-1065: money the gym took in MettleUp: not cancelled, and not brought in by an import. Every
 * "Collected" figure uses this. Imported receipts are the gym's history: they stay on the member's page
 * and in the lists, marked "Imported". PURE.
 */
export function takenHere(p: Pick<Payment, 'voided' | 'importId'>): boolean {
  return !p.voided && !p.importId;
}

/** Options for a `<select>`, in report order. */
export function methodOptions(): { value: PaymentMethod; label: string }[] {
  return PAYMENT_METHODS.map((value) => ({ value, label: methodLabel(value) }));
}
