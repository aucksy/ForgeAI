/**
 * R-669 (F234, owner 18 Nov 2026): the desk confirmed a shop payment, the member app dropped the pay button, but the
 * order still said only "Collected". My orders now names BOTH facts on every order: where it is (Ordered, Ready,
 * Collected, Cancelled) and, when the phone knows it, whether it is paid ("Collected · Paid"). Owner's yes on the 7
 * lines: 29 Nov 2026 (docs/designs/R-669.md section 13).
 *
 * Every pickup state is walked with every payment state:
 *   unknown  = the phone never reached the payment server this visit (offline, an older server), or its list of 20
 *              is full and this order is not in it;
 *   unpaid   = reached, and the order has no open or paid request;
 *   waiting  = an OPEN request (the member started paying; a UPI payment the desk has not confirmed);
 *   paid     = a paid request, or Collected (the desk's only hand-over button is "Collected (paid)").
 *
 * Tests first: BUILT = false landed these as it.fails (commit b9c834595, shared main CI stayed green); the build
 * (G4) flipped it to true.
 */
import { describe, expect, it } from 'vitest';

import * as gym from '@/shop/gym';
import * as pay from '@/shop/memberPay';
import type { MemberPayRequest } from '@/shop/memberPay';
import type { GymOrder, OrderStatus } from '@/shop/types';

const BUILT = true;
const check = BUILT ? it : it.fails;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const g = gym as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const p = pay as any;

const STATUSES: OrderStatus[] = ['ordered', 'ready', 'collected', 'cancelled'];

function order(status: OrderStatus, id = 'o1'): GymOrder {
  return {
    id,
    orderNo: 12,
    createdAt: '2026-11-29T12:00:00.000Z',
    updatedAt: '2026-11-29T12:00:00.000Z',
    lines: [],
    totalP: 60000,
    status,
    cancelledBy: status === 'cancelled' ? 'member' : null,
  };
}

function req(status: MemberPayRequest['status'], id = 'r1', ref = 'o1'): MemberPayRequest {
  return {
    id,
    kind: 'shop',
    ref,
    amountP: 60000,
    label: 'Order 12',
    note: '',
    upiId: 'gym@upi',
    payee: 'Test Gym',
    providerName: null,
    testMode: false,
    url: null,
    status,
    failed: false,
    paidP: status === 'paid' ? 60000 : 0,
    paidAt: status === 'paid' ? '2026-11-29T12:05:00.000Z' : null,
    recorded: status === 'paid',
    deskOnly: false,
  };
}

const REACHED = { reached: true, full: false };
const NOT_REACHED = { reached: false, full: false };
const FULL = { reached: true, full: true };

type Case = { name: string; reqs: MemberPayRequest[]; known: { reached: boolean; full: boolean } };
const PAY_CASES: Case[] = [
  { name: 'not reached', reqs: [], known: NOT_REACHED },
  { name: 'reached, nothing asked', reqs: [], known: REACHED },
  { name: 'reached, list full, order not in it', reqs: [], known: FULL },
  { name: 'open request', reqs: [req('open')], known: REACHED },
  { name: 'paid request', reqs: [req('paid')], known: REACHED },
  { name: 'cancelled request', reqs: [req('cancelled')], known: REACHED },
  { name: 'expired request', reqs: [req('expired')], known: REACHED },
];

/** The expected answer for every pickup x payment pair: [state, pill, grey line, pay part shown, can cancel]. */
const EXPECT: Record<OrderStatus, Record<string, [string, string, string | null, boolean, boolean]>> = {
  ordered: {
    'not reached': ['unknown', 'Ordered', 'Not paid yet? Pay at the desk when you collect it.', false, true],
    'reached, nothing asked': ['unpaid', 'Ordered · Not paid', 'Pay at the desk when you collect it.', true, true],
    // The pay button stays when the server answered (as before R-669): it hands back the order's own request.
    'reached, list full, order not in it': ['unknown', 'Ordered', 'Not paid yet? Pay at the desk when you collect it.', true, true],
    'open request': ['waiting', 'Ordered', 'Paid by UPI? The desk confirms it when you collect.', true, true],
    'paid request': ['paid', 'Ordered · Paid', 'Paid. The gym can see it.', false, false],
    'cancelled request': ['unpaid', 'Ordered · Not paid', 'Pay at the desk when you collect it.', true, true],
    'expired request': ['unpaid', 'Ordered · Not paid', 'Pay at the desk when you collect it.', true, true],
  },
  ready: {
    'not reached': ['unknown', 'Ready', 'Not paid yet? Pay at the desk when you collect it.', false, false],
    'reached, nothing asked': ['unpaid', 'Ready · Not paid', 'Pay when you collect it.', true, false],
    'reached, list full, order not in it': ['unknown', 'Ready', 'Not paid yet? Pay at the desk when you collect it.', true, false],
    'open request': ['waiting', 'Ready', 'Paid by UPI? The desk confirms it when you collect.', true, false],
    'paid request': ['paid', 'Ready · Paid', 'Paid. The gym can see it.', false, false],
    'cancelled request': ['unpaid', 'Ready · Not paid', 'Pay when you collect it.', true, false],
    'expired request': ['unpaid', 'Ready · Not paid', 'Pay when you collect it.', true, false],
  },
  collected: Object.fromEntries(PAY_CASES.map((c) => [c.name, ['paid', 'Collected · Paid', null, false, false]])) as Record<
    string,
    [string, string, string | null, boolean, boolean]
  >,
  cancelled: {
    'not reached': ['unknown', 'Cancelled', null, false, false],
    'reached, nothing asked': ['unknown', 'Cancelled', null, false, false],
    'reached, list full, order not in it': ['unknown', 'Cancelled', null, false, false],
    'open request': ['unknown', 'Cancelled', null, false, false],
    'paid request': ['paid', 'Cancelled · Paid', 'You paid for this order. Ask the desk about your money.', false, false],
    'cancelled request': ['unknown', 'Cancelled', null, false, false],
    'expired request': ['unknown', 'Cancelled', null, false, false],
  },
};

describe('R-669 every pickup state with every payment state', () => {
  for (const status of STATUSES) {
    for (const c of PAY_CASES) {
      check(`${status} + ${c.name}`, () => {
        const o = order(status);
        const [state, pill, line, showPay, canCancel] = EXPECT[status][c.name];
        const s = g.orderPayState(o, c.reqs, c.known);
        expect(s).toBe(state);
        expect(g.orderPill(o, s)).toBe(pill);
        expect(g.orderPayLine(o, s)).toBe(line);
        expect(g.showOrderPay(o, s, c.known)).toBe(showPay);
        expect(g.canCancelOrder(o, s)).toBe(canCancel);
      });
    }
  }
});

describe('R-669 the rules that must always hold', () => {
  check('Collected is always Paid, even when the phone knows nothing about payments', () => {
    for (const c of PAY_CASES) expect(g.orderPayState(order('collected'), c.reqs, c.known)).toBe('paid');
  });

  check('never "Not paid" when the phone could not reach the payment server', () => {
    for (const status of STATUSES) {
      for (const reqs of [[], [req('open')], [req('cancelled')]]) {
        const o = order(status);
        expect(g.orderPill(o, g.orderPayState(o, reqs, NOT_REACHED))).not.toMatch(/Not paid/);
      }
    }
  });

  check('an open request (maybe paid by UPI, desk not confirmed yet) never reads "Not paid"', () => {
    for (const status of STATUSES) {
      const o = order(status);
      expect(g.orderPill(o, g.orderPayState(o, [req('open')], REACHED))).not.toMatch(/Not paid/);
    }
  });

  check('an order older than the server's 30 days, with no request in the list, is not called "Not paid"', () => {
    const at = Date.parse('2026-12-30T12:00:00.000Z'); // 31 days after the order
    const known = { reached: true, full: false, at };
    expect(g.orderPayState(order('ready'), [], known)).toBe('unknown');
    expect(g.showOrderPay(order('ready'), 'unknown', known)).toBe(true);
    // A day later it is still inside the window: no request = not paid.
    expect(g.orderPayState(order('ready'), [], { ...known, at: Date.parse('2026-11-30T12:00:00.000Z') })).toBe('unpaid');
  });

  check('a paid request wins over a newer open or cancelled one', () => {
    const reqs = [req('open', 'r2'), req('cancelled', 'r3'), req('paid', 'r1')];
    expect(g.orderPayState(order('ready'), reqs, REACHED)).toBe('paid');
  });

  check('the grey line never contradicts the pill, and "Paid" is said once', () => {
    for (const status of STATUSES) {
      for (const c of PAY_CASES) {
        const o = order(status);
        const s = g.orderPayState(o, c.reqs, c.known);
        const pill: string = g.orderPill(o, s);
        const line: string = g.orderPayLine(o, s) ?? '';
        if (pill.endsWith('· Paid')) {
          expect(line, `${status}/${c.name}`).not.toMatch(/when you collect/);
          // The pay part (with its own buttons) is gone once paid: the card says Paid in one place only.
          expect(g.showOrderPay(o, s), `${status}/${c.name}`).toBe(false);
        }
        if (pill.endsWith('· Not paid')) expect(line, `${status}/${c.name}`).not.toMatch(/^Paid/);
      }
    }
  });

  check('the pill is read aloud without the dot: "Ready, paid"', () => {
    expect(g.orderPillSpoken(order('ready'), 'paid')).toBe('Ready, paid');
    expect(g.orderPillSpoken(order('ordered'), 'unpaid')).toBe('Ordered, not paid');
    expect(g.orderPillSpoken(order('collected'), 'paid')).toBe('Collected, paid');
    expect(g.orderPillSpoken(order('ready'), 'waiting')).toBe('Ready');
  });

  // Holds today and after the build (the pickup word and the sentence are unchanged), so a plain `it`.
  it('the sentence under the pill still never repeats the pill word', () => {
    for (const status of STATUSES) {
      const o = order(status);
      const word = gym.gymStatusBadge(o).toLowerCase();
      expect((gym.gymStatusText(o) ?? '').toLowerCase().startsWith(word)).toBe(false);
    }
  });
});

describe('R-669 what the phone remembers during one visit', () => {
  const empty = { reached: false, full: false, requests: [] as MemberPayRequest[] };

  check('a failed refresh keeps the last answer (a known Paid does not vanish on weak wifi)', () => {
    const first = p.mergePayAnswer(empty, { requests: [req('paid')], gymUpi: null });
    expect(first.reached).toBe(true);
    const after = p.mergePayAnswer(first, null);
    expect(after).toEqual(first);
  });

  check('Paid never goes back to open within a visit (a late answer started before the payment)', () => {
    const paid = p.mergePayAnswer(empty, { requests: [req('paid')], gymUpi: null });
    const late = p.mergePayAnswer(paid, { requests: [req('open')], gymUpi: null });
    expect(p.shopRequestsFor(late, 'o1').map((r: MemberPayRequest) => r.status)).toEqual(['paid']);
  });

  check('a paid request that drops off the server list of 20 is kept', () => {
    const paid = p.mergePayAnswer(empty, { requests: [req('paid')], gymUpi: null });
    const others = Array.from({ length: 20 }, (_, i) => ({ ...req('open', `f${i}`, 'x'), kind: 'fee' as const, ref: null }));
    const next = p.mergePayAnswer(paid, { requests: others, gymUpi: null });
    expect(next.full).toBe(true);
    expect(p.shopRequestsFor(next, 'o1').map((r: MemberPayRequest) => r.status)).toEqual(['paid']);
  });

  check('the list is full at 20 requests, fees and shop together', () => {
    const nineteen = Array.from({ length: 19 }, (_, i) => req('open', `r${i}`, `o${i}`));
    expect(p.mergePayAnswer(empty, { requests: nineteen, gymUpi: null }).full).toBe(false);
    expect(p.mergePayAnswer(empty, { requests: [...nineteen, req('open', 'r19', 'o19')], gymUpi: null }).full).toBe(true);
  });

  check('one fresh request (pay started, or checked on return from the UPI app) is merged in, Paid kept', () => {
    const start = p.mergePayAnswer(empty, { requests: [], gymUpi: null });
    const opened = p.withPayRequest(start, req('open'));
    expect(p.shopRequestsFor(opened, 'o1').map((r: MemberPayRequest) => r.status)).toEqual(['open']);
    const paid = p.withPayRequest(opened, req('paid'));
    expect(p.shopRequestsFor(paid, 'o1').map((r: MemberPayRequest) => r.status)).toEqual(['paid']);
    expect(p.shopRequestsFor(p.withPayRequest(paid, req('open')), 'o1').map((r: MemberPayRequest) => r.status)).toEqual(['paid']);
  });

  check('a new request goes first, so the card shows the newest open one (a changed total makes a new one)', () => {
    const k = p.mergePayAnswer(empty, { requests: [req('open', 'r1')], gymUpi: null });
    const next = p.withPayRequest(k, req('open', 'r2'));
    expect(p.shopRequestsFor(next, 'o1').find((r: MemberPayRequest) => r.status === 'open').id).toBe('r2');
  });

  check('the server answer remembers when it came (its 30 days count back from then)', () => {
    expect(p.mergePayAnswer(empty, { requests: [], gymUpi: null }, 1234).at).toBe(1234);
  });

  check('fees are never read as an order payment', () => {
    const fee = { ...req('paid', 'f1', 'o1'), kind: 'fee' as const };
    const k = p.mergePayAnswer(empty, { requests: [fee], gymUpi: null });
    expect(p.shopRequestsFor(k, 'o1')).toEqual([]);
  });
});

describe('R-669 the approved words, exactly', () => {
  check('the new lines read as the owner approved them', () => {
    expect(pay.PAY_WORDS.orderPaid).toBe('Paid. The gym can see it.');
    expect(p.PAY_WORDS.orderWaiting).toBe('Paid by UPI? The desk confirms it when you collect.');
    expect(p.PAY_WORDS.orderUnknown).toBe('Not paid yet? Pay at the desk when you collect it.');
    expect(p.PAY_WORDS.orderCancelledPaid).toBe('You paid for this order. Ask the desk about your money.');
  });
});
