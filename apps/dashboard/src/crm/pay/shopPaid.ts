/**
 * R-1381: shop orders that a member paid online. The panel-wide check (paidOnlineJob.tsx) reads them with the fee payments;
 * the Shop page shows them, so the desk does not ask for the money again and gives it back when the order is cancelled.
 */

import { useSyncExternalStore } from 'react';

import { isRealMoney } from '../logic/joinPay';
import { formatINR, type Paise } from '../logic/money';
import type { PayRequest } from './payApi';
import { justPaidOnline } from './payWords';

export interface ShopPaid {
  orderId: string;
  paidP: Paise;
  /** The payment at our server; missing from an older server (then there is no "Mark as given back"). */
  id?: string;
  /** The company that holds the money ("Razorpay"); null for a plain UPI payment. */
  by?: string | null;
  /** The owner said that this money was given back. */
  settled?: boolean;
  /** When it came in; later than the hand-over = the desk took the money too. */
  paidAt?: string | null;
}

const NONE: readonly ShopPaid[] = [];
let held: { key: string; list: readonly ShopPaid[] } | null = null;
const listeners = new Set<() => void>();
const tell = () => {
  for (const f of [...listeners]) f();
};

/** The server's list for one gym key, or (a function) a change of the list that is held for it. */
export function setShopPaid(key: string, next: readonly ShopPaid[] | ((old: readonly ShopPaid[]) => readonly ShopPaid[])): void {
  held = { key, list: typeof next === 'function' ? next(readShopPaid(key)) : next };
  tell();
}

/** What is known for this gym key. After a change of branch the list of the old gym is never read as the new one's. */
export function readShopPaid(key: string | null): readonly ShopPaid[] {
  return key && held?.key === key ? held.list : NONE;
}

export function useShopPaid(key: string | null): readonly ShopPaid[] {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => {
        listeners.delete(f);
      };
    },
    () => readShopPaid(key),
  );
}

/**
 * Payments that the server just told, added to what is held for this key. Nothing is taken away: an answer that was asked
 * for before a payment came in, or before "Money given back", never hides it again.
 */
export function addShopPaid(key: string | null, news: readonly ShopPaid[]): void {
  if (!key || news.length === 0) return;
  // An older server sends no ids: its list as it is.
  if (news.some((x) => !x.id)) return setShopPaid(key, news);
  setShopPaid(key, (old) => {
    const byId = new Map(old.map((x) => [x.id, x]));
    for (const x of news) byId.set(x.id, { ...x, settled: Boolean(x.settled) || byId.get(x.id)?.settled === true });
    return [...byId.values()];
  });
}

/** A payment request of a shop order that is paid with real money, as the list holds it; else null. PURE. */
export function shopPaidOf(orderId: string, r: PayRequest | null): ShopPaid | null {
  if (!r || r.status !== 'paid' || !isRealMoney(r)) return null;
  return { orderId, paidP: r.paidP || r.amountP, id: r.id, by: r.providerName, settled: false, paidAt: r.paidAt };
}

/** What an order's card says about online money. PURE. */
export type OrderMoney =
  | { kind: 'none' }
  /** All of it is paid. */
  | { kind: 'paid'; paidP: Paise }
  /** A part is paid; the desk takes the rest. */
  | { kind: 'part'; paidP: Paise; leftP: Paise }
  /** More came in than the order costs: paid two times, or paid online after the desk took the money. `extraP` goes back. */
  | { kind: 'over'; paidP: Paise; extraP: Paise; by: string | null; id: string | null }
  /** The order is cancelled and the gym still holds the money. */
  | { kind: 'give-back'; paidP: Paise; by: string | null; id: string | null }
  | { kind: 'given-back'; paidP: Paise };

const sum = (rows: readonly ShopPaid[]): Paise => rows.reduce((s, x) => s + x.paidP, 0);

export function orderMoney(order: { orderId: string; totalP: Paise; status: string; updatedAt?: number }, list: readonly ShopPaid[]): OrderMoney {
  const mine = list.filter((x) => x.orderId === order.orderId && x.paidP > 0);
  if (mine.length === 0) return { kind: 'none' };
  if (order.status === 'cancelled') {
    // Two payments for one order (rare): one line for each, the next one after the first is given back.
    const open = mine.find((x) => !x.settled);
    return open ? { kind: 'give-back', paidP: open.paidP, by: open.by ?? null, id: open.id ?? null } : { kind: 'given-back', paidP: sum(mine) };
  }
  const held = mine.filter((x) => !x.settled);
  if (held.length === 0) return { kind: 'none' };
  const paidP = sum(held);
  // Handed over, and then a payment came in: the desk took that money already, so all of it is too much.
  const handed = order.status === 'collected' ? (order.updatedAt ?? 0) : 0;
  const late = handed > 0 ? held.find((x) => Date.parse(x.paidAt ?? '') > handed) : undefined;
  if (late) return { kind: 'over', paidP, extraP: late.paidP, by: late.by ?? null, id: late.id ?? null };
  if (paidP > order.totalP) {
    const extraP = paidP - order.totalP;
    const one = held.find((x) => x.paidP === extraP);
    return { kind: 'over', paidP, extraP, by: (one ?? held[0]).by ?? null, id: one?.id ?? null };
  }
  return paidP === order.totalP ? { kind: 'paid', paidP } : { kind: 'part', paidP, leftP: order.totalP - paidP };
}

/** Does this order have online money that must go back, with a payment the owner can mark? PURE. */
export function mustGoBack(m: OrderMoney): boolean {
  return m.kind === 'give-back' || (m.kind === 'over' && m.id !== null);
}

/**
 * The order ids the server is asked about (at most 8 KB a call): the cancelled ones, the open ones, and as many handed-over
 * ones as there is room for (one that was paid two times says so also after 45 days). PURE.
 */
export function askedOrders(orders: readonly { orderId: string; status: string }[]): { orders: string[]; cancelled: string[] } {
  const ids = (is: (status: string) => boolean, most: number) => orders.filter((o) => is(o.status)).slice(0, most).map((o) => o.orderId);
  const cancelled = ids((s) => s === 'cancelled', 110);
  const open = ids((s) => s !== 'cancelled' && s !== 'collected', 60);
  return { orders: [...open, ...ids((s) => s === 'collected', 170 - open.length - cancelled.length)], cancelled };
}

/**
 * "Collected (paid)" was tapped, and the server knows an online payment that this desk did not: what to take now. PURE.
 */
export function newlyPaidLine(order: { orderId: string; totalP: Paise; status: string; memberName: string }, fresh: readonly ShopPaid[], list: readonly ShopPaid[]): string {
  const now = orderMoney(order, list);
  if (now.kind !== 'part') return justPaidOnline('shop', order.memberName, { paidP: sum(fresh), amountP: sum(fresh) });
  return `${order.memberName} paid ${formatINR(now.paidP)} online for this order. Take only ${formatINR(now.leftP)}. Then tap "Collected (paid)" again.`;
}
