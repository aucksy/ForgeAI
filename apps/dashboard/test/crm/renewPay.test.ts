/**
 * R-950: renewals paid online from the member app, on "Requests from the app": where the money stands, what Approve
 * means, money for a request taken back, and the receipts sweep making the payment the new plan's receipt.
 */
import { describe, expect, it } from 'vitest';

import { decidedLine, type PlanRequestRow } from '../../src/crm/logic/planRequests';
import { renewApproveNote, renewDoneNote, renewPayFor, renewPayLine, takenBackLine, takenBackPays } from '../../src/crm/logic/renewPay';
import { renewAsFee, sweepPaid, type SweepApi } from '../../src/crm/pay/PaidOnline';
import type { PayRequest, RenewPay } from '../../src/crm/pay/payApi';

const RID = '1a2b3c4d-0000-4000-8000-000000000001';

const pay = (o: Partial<RenewPay> = {}): RenewPay => ({
  id: 'pr_0123456789abcdef0001',
  kind: 'renew',
  memberId: 'm1',
  ref: RID,
  amountP: 450000,
  label: 'Gold 3 months',
  note: 'Renew Gold 3 months',
  upiId: null,
  payee: 'Iron Temple',
  provider: 'razorpay',
  providerName: 'Razorpay',
  testMode: false,
  url: 'https://rzp.io/i/abc',
  status: 'open',
  failed: false,
  paidP: 0,
  method: null,
  paymentId: null,
  paidAt: null,
  late: false,
  receiptNo: null,
  recorded: false,
  createdAt: '2026-12-10T10:00:00.000Z',
  expiresAt: null,
  said: false,
  ...o,
});

describe('where a renewal request’s money stands', () => {
  it('paid wins, then said paid by UPI, then open (failed or started), then nothing', () => {
    const paid = pay({ id: 'b', status: 'paid', paidP: 450000 });
    expect(renewPayFor(RID, [pay({ id: 'a' }), paid])).toEqual({ kind: 'paid', pay: paid });
    const said = pay({ id: 'c', provider: null, providerName: null, url: null, upiId: 'gym@okhdfc', said: true });
    expect(renewPayFor(RID, [said]).kind).toBe('said');
    expect(renewPayFor(RID, [pay({ failed: true })]).kind).toBe('failed');
    expect(renewPayFor(RID, [pay()]).kind).toBe('started');
    expect(renewPayFor(RID, [pay({ status: 'cancelled' })]).kind).toBe('none');
    expect(renewPayFor('other', [paid]).kind).toBe('none');
    expect(renewPayFor(RID, [pay({ kind: 'join', status: 'paid' })]).kind, 'only renewal payments').toBe('none');
  });

  it('the line the desk sees (approved prototype words) and what Approve then does', () => {
    expect(renewPayLine(renewPayFor(RID, [pay({ status: 'paid', paidP: 450000 })]))).toEqual({ text: 'Paid ₹4,500 online', tone: 'good' });
    const said = renewPayFor(RID, [pay({ provider: null, said: true })]);
    expect(renewPayLine(said)).toEqual({ text: 'Said paid by UPI ₹4,500, check it', tone: 'warn' });
    expect(renewPayLine(renewPayFor(RID, [pay({ failed: true })]))?.text).toMatch(/did not go through · Not paid$/);
    expect(renewPayLine(renewPayFor(RID, [pay({ status: 'paid', testMode: true })]))?.text).toMatch(/test mode/);
    expect(renewPayLine({ kind: 'none' })).toBeNull();
    expect(renewApproveNote(renewPayFor(RID, [pay({ status: 'paid' })]))).toMatch(/becomes its receipt/);
    expect(renewApproveNote(said)).toMatch(/^Check your bank/);
    expect(renewApproveNote({ kind: 'none' }), 'as before: "The member pays at the desk"').toBeNull();
  });
});

describe('money for a request taken back or declined', () => {
  const paid = pay({ status: 'paid', paidP: 450000 });
  it('is listed until the desk marks it done; never for a waiting or set-up request', () => {
    expect(takenBackPays([paid], [{ id: RID, status: 'pending' }])).toEqual([]);
    expect(takenBackPays([paid], [{ id: RID, status: 'approved' }])).toEqual([]);
    expect(takenBackPays([paid], [{ id: RID, status: 'declined' }])).toEqual([paid]);
    expect(takenBackPays([paid], [])).toEqual([paid]);
    expect(takenBackPays([{ ...paid, recorded: true }], []), 'the desk tapped Done').toEqual([]);
    expect(takenBackPays([pay()], []), 'nothing paid: nothing to give back').toEqual([]);
    expect(takenBackPays([pay({ status: 'paid', testMode: true })], []), 'test mode is never money').toEqual([]);
    const said = pay({ provider: null, said: true });
    expect(takenBackPays([said], [])).toEqual([said]);
    expect(takenBackLine(paid, 'Asha Verma')).toMatch(/^Asha Verma paid ₹4,500 online to renew Gold 3 months, but the request was taken back or declined\./);
    expect(takenBackLine(said, 'Asha Verma')).toMatch(/^Asha Verma says they paid ₹4,500 by UPI/);
  });
});

describe('the receipts sweep', () => {
  const memberships = [{ id: 'ms-new', memberId: 'm1', priceP: 450000, joiningFeeP: 0, requestId: RID }];

  it('a paid renewal becomes the receipt of the plan Approve sold for it; before Approve it waits', async () => {
    const paid = pay({ status: 'paid', paidP: 450000, paymentId: 'pay_R1' });
    expect(renewAsFee(paid, memberships)?.ref).toBe('ms-new');
    expect(renewAsFee(paid, [])).toBeNull();
    expect(renewAsFee({ ...paid, memberId: 'm2' }, memberships)).toBeNull();
    const fee = { ...paid, kind: 'fee' } as PayRequest;
    expect(renewAsFee(fee, [])).toBe(fee);

    const saved: { membershipId: string; requestId: string; amountP: number }[] = [];
    const recorded: string[] = [];
    const api: SweepApi = {
      claim: (async (_k: string, id: string) => ({ token: `t-${id}`, request: paid })) as SweepApi['claim'],
      recorded: (async (_k: string, id: string) => {
        recorded.push(id);
        return paid;
      }) as SweepApi['recorded'],
      recheck: (async () => ({ request: null, refunded: false })) as SweepApi['recheck'],
    };
    const ctx = (ms: typeof memberships) => ({
      snap: { memberships: ms, payments: [], enquiries: [] } as never,
      unpaid: () => 450000,
      day: '2026-12-10',
      taker: { id: null, name: null },
      save: async (input: { membershipId: string; requestId?: string | null; amountP: number }) => {
        saved.push({ membershipId: input.membershipId, requestId: input.requestId ?? '', amountP: input.amountP });
        return { receiptNo: 'R-9' };
      },
    });
    expect(await sweepPaid('k1', [paid], ctx([]) as never, api)).toEqual([]);
    expect(saved).toEqual([]);
    expect(await sweepPaid('k1', [paid], ctx(memberships) as never, api)).toEqual([]);
    expect(saved).toEqual([{ membershipId: 'ms-new', requestId: `pay-${paid.id}`, amountP: 450000 }]);
    expect(recorded).toEqual([paid.id]);
  });
});

describe('the line under an approved renewal (R-950 G6: never "collect" money already paid)', () => {
  const row: PlanRequestRow = {
    id: RID, kind: 'renew', from: null, to: null, planId: 'p1', planName: 'Gold 3 months', status: 'approved',
    createdAt: 0, decidedAt: 1, rosterId: 'm1', memberName: 'Meera Iyer', decidedBy: 'Ramesh', membershipId: 'ms-new',
    startsOn: '2026-12-10', endsOn: '2027-03-09',
  };
  it('paid online: nothing to collect; said paid by UPI (also after Approve): check the bank, then save it', () => {
    const paid = renewPayFor(RID, [pay({ status: 'paid', paidP: 450000 })]);
    expect(decidedLine(row, renewDoneNote(paid))).toMatch(/^Renewed by Ramesh: .+\. Paid online, so there is nothing to collect\.$/);
    const said = renewPayFor(RID, [pay({ provider: null, providerName: null, url: null, upiId: 'gym@okhdfc', said: true })]);
    expect(decidedLine(row, renewDoneNote(said))).toMatch(/\. Check your bank or UPI app, then save the payment on their member page\.$/);
  });
  it('test-mode money, a payment that failed or was never finished, or none: collect it at the desk, as before', () => {
    for (const pays of [[pay({ status: 'paid', paidP: 450000, testMode: true })], [pay({ failed: true })], [pay()], []]) {
      expect(renewDoneNote(renewPayFor(RID, pays))).toBeNull();
      expect(decidedLine(row, renewDoneNote(renewPayFor(RID, pays)))).toMatch(/Collect the fee at the desk\.$/);
    }
  });
});
