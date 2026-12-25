/**
 * R-950 B1 family (10 Dec 2026): money that came in online but could not become a receipt by itself ("Paid online,
 * receipt not made"), and money for a renewal the member took back or the desk declined, used to be saved by hand on
 * the member page: a new id per sheet, so two desks, a double tap or a lost reply could save it twice. Now each is saved
 * with one tap, with the payment's own once-only id (pay-<payment id>, as the receipts sweep and Approve use), and a
 * receipt already made with that id is never offered again; the sweep tells the server about it after a lost reply.
 */
import { describe, expect, it } from 'vitest';

import { renewDoneNote } from '../../src/crm/logic/renewPay';
import { saveOptions, savedReceipt, onlineReceipt, settleOnline, type SettleApi } from '../../src/crm/pay/saveOnline';
import { sweepPaid, type SweepApi } from '../../src/crm/pay/PaidOnline';
import type { PayRequest } from '../../src/crm/pay/payApi';

const req = (o: Partial<PayRequest> = {}): PayRequest => ({
  id: 'pr_fam00000000000001',
  kind: 'fee',
  memberId: 'm1',
  ref: 'ms-1',
  amountP: 150000,
  label: 'Monthly',
  note: '',
  upiId: null,
  payee: 'Shakti Gym',
  provider: 'razorpay',
  providerName: 'Razorpay',
  testMode: false,
  url: null,
  status: 'paid',
  failed: false,
  paidP: 150000,
  method: 'card',
  paymentId: 'pay_FAM1',
  paidAt: '2026-12-10T05:00:00.000Z',
  late: false,
  receiptNo: null,
  recorded: false,
  createdAt: '2026-12-10T04:00:00.000Z',
  expiresAt: null,
  ...o,
});

const plan = (id: string, o: Record<string, unknown> = {}) => ({
  id,
  memberId: 'm1',
  planName: 'Monthly',
  startsOn: '2026-11-01',
  endsOn: '2026-11-30',
  priceP: 150000,
  joiningFeeP: 0,
  cancelled: false,
  ...o,
});
const receipt = (o: Record<string, unknown>) => ({ memberId: 'm1', membershipId: 'ms-1', amountP: 150000, voided: false, requestId: null, receiptNo: 'R-1', ...o });

describe('a receipt already saved with the payment’s own id', () => {
  it('is found (and a voided one is not)', () => {
    const r = req();
    expect(savedReceipt(r, [receipt({ requestId: `pay-${r.id}`, receiptNo: 'R-7' })])?.receiptNo).toBe('R-7');
    expect(savedReceipt(r, [receipt({ requestId: `pay-${r.id}`, voided: true })])).toBeNull();
    expect(savedReceipt(r, [receipt({ requestId: 'other' })])).toBeNull();
  });
});

describe('where the money can be saved: the member’s plans with something due', () => {
  it('newest plan first; the amount saved is what is due at most, the rest is extra to give back', () => {
    const r = req({ paidP: 200000 });
    const ms = [plan('ms-old', { startsOn: '2026-10-01' }), plan('ms-new', { startsOn: '2026-12-01', planName: 'Gold' }), plan('ms-x', { cancelled: true })];
    const opts = saveOptions(r, 'm1', ms, [receipt({ membershipId: 'ms-old', amountP: 150000 })]);
    expect(opts.map((o) => o.membershipId)).toEqual(['ms-new']);
    expect(opts[0]).toMatchObject({ saveP: 150000, extraP: 50000, planName: 'Gold' });
    expect(saveOptions(req(), 'm1', ms, [])[0]).toMatchObject({ membershipId: 'ms-new', saveP: 150000, extraP: 0 });
  });
  it('the plan that was paid for comes first, also when a later plan is booked', () => {
    const ms = [{ ...plan('ms-now'), startsOn: '2026-12-01' }, { ...plan('ms-booked'), startsOn: '2027-01-01' }];
    expect(saveOptions(req({ kind: 'fee', ref: 'ms-now' }), 'm1', ms, []).map((o) => o.membershipId)).toEqual(['ms-now', 'ms-booked']);
    expect(saveOptions(req({ kind: 'renew', ref: 'req-1' }), 'm1', ms, []).map((o) => o.membershipId), 'it names no plan: newest first').toEqual(['ms-booked', 'ms-now']);
  });
  it('none when nothing is due, no member is known, or it is test-mode money', () => {
    expect(saveOptions(req(), 'm1', [plan('ms-1')], [receipt({})])).toEqual([]);
    expect(saveOptions(req(), null, [plan('ms-1')], [])).toEqual([]);
    expect(saveOptions(req({ testMode: true }), 'm1', [plan('ms-1')], [])).toEqual([]);
    expect(saveOptions(req({ memberId: 'm2' }), 'm2', [plan('ms-1')], []), 'another member’s plan').toEqual([]);
  });
  it('said paid by UPI (not confirmed by a company): the amount they said', () => {
    const said = req({ status: 'open', provider: null, paidP: 0, method: null, amountP: 120000 });
    expect(saveOptions(said, 'm1', [plan('ms-1')], [])[0]).toMatchObject({ saveP: 120000, extraP: 0 });
  });
});

describe('the receipt one tap makes', () => {
  it('carries the payment’s own once-only id, so a second desk or a retry gets the same receipt back', () => {
    const r = req({ kind: 'renew', ref: 'req-1' });
    const input = onlineReceipt(r, { membershipId: 'ms-new', saveP: 150000 }, 'm1', '2026-12-10', { id: 's1', name: 'Ravi' });
    expect(input).toMatchObject({ memberId: 'm1', membershipId: 'ms-new', amountP: 150000, method: 'card', reference: 'Razorpay pay_FAM1', requestId: `pay-${r.id}`, collectedBy: 's1', collectedByName: 'Ravi' });
    expect(input.paidOn).toBe('2026-12-10');
    const said = req({ status: 'open', provider: null, providerName: null, paymentId: null, method: null, upiId: 'gym@okhdfc' });
    expect(onlineReceipt(said, { membershipId: 'ms-1', saveP: 150000 }, 'm1', '2026-12-10', { id: null, name: null })).toMatchObject({ method: 'upi', reference: 'UPI', upiTo: 'gym@okhdfc', requestId: `pay-${said.id}` });
  });
});

describe('telling the server it is saved', () => {
  const calls: string[] = [];
  const api = (token: string | null): SettleApi => ({
    claim: (async (_k: string, id: string) => {
      calls.push(`claim ${id}`);
      return { token, request: req() };
    }) as SettleApi['claim'],
    recorded: (async (_k: string, id: string, o: { token?: string | null; receiptNo: string; method?: string; amountP?: number }) => {
      calls.push(`recorded ${id} ${o.token ?? '-'} ${o.receiptNo} ${o.method ?? '-'} ${o.amountP ?? '-'}`);
      return req();
    }) as SettleApi['recorded'],
  });
  it('paid through a company: claim, then recorded with the lease; a claim another desk holds = leave it to them', async () => {
    calls.length = 0;
    await settleOnline('k', req(), 'R-7', api('t1'));
    expect(calls).toEqual([`claim pr_fam00000000000001`, `recorded pr_fam00000000000001 t1 R-7 - -`]);
    calls.length = 0;
    await settleOnline('k', req(), 'R-7', api(null));
    expect(calls).toEqual([`claim pr_fam00000000000001`]);
  });
  it('said paid by UPI: recorded as checked at the desk, with the amount saved', async () => {
    calls.length = 0;
    await settleOnline('k', req({ status: 'open', provider: null, amountP: 120000 }), 'R-8', api('t1'), 120000);
    expect(calls).toEqual([`recorded pr_fam00000000000001 - R-8 upi 120000`]);
  });
});

describe('the receipts sweep after a lost reply', () => {
  it('a receipt already saved with the payment’s id is told to the server, never saved again or listed as stuck', async () => {
    const r = req();
    const saved: unknown[] = [];
    const recorded: string[] = [];
    const sweepApi: SweepApi = {
      claim: (async (_k: string, id: string) => ({ token: `t-${id}`, request: r })) as SweepApi['claim'],
      recorded: (async (_k: string, id: string, o: { receiptNo: string }) => {
        recorded.push(`${id} ${o.receiptNo}`);
        return r;
      }) as SweepApi['recorded'],
      recheck: (async () => ({ request: null, refunded: false })) as SweepApi['recheck'],
    };
    const left = await sweepPaid(
      'k',
      [r],
      {
        snap: { memberships: [plan('ms-1')], payments: [receipt({ requestId: `pay-${r.id}`, receiptNo: 'R-9' })], enquiries: [] } as never,
        unpaid: () => 0,
        day: '2026-12-10',
        taker: { id: null, name: null },
        save: async (i: unknown) => {
          saved.push(i);
          return { receiptNo: 'X' };
        },
      },
      sweepApi,
    );
    expect(left).toEqual([]);
    expect(saved).toEqual([]);
    expect(recorded).toEqual([`${r.id} R-9`]);
  });
});

describe('the approved renewal line once its plan is paid another way', () => {
  it('never says "Collect the fee at the desk" for a plan already fully paid (money taken back saved to it, or paid at the desk)', () => {
    expect(renewDoneNote({ kind: 'none' }, { unpaidP: 0, totalP: 150000, receiptSaved: false })).toBe('This plan is fully paid, so there is nothing to collect.');
    expect(renewDoneNote({ kind: 'none' }, { unpaidP: 150000, totalP: 150000, receiptSaved: false }), 'still due: the desk line, as before').toBeNull();
    expect(renewDoneNote({ kind: 'none' }, null)).toBeNull();
  });
});
