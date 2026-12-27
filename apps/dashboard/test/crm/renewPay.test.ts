/**
 * R-950: renewals paid online from the member app, on "Requests from the app": where the money stands, what Approve
 * means, money for a request taken back, and the receipts sweep making the payment the new plan's receipt.
 */
import { describe, expect, it } from 'vitest';

import { decidedLine, type PlanRequestRow } from '../../src/crm/logic/planRequests';
import {
  renewApproveNote,
  renewDoneAction,
  renewDoneNote,
  renewPayFor,
  renewPayLine,
  saidReceipt,
  soldPlanOf,
  takenBackLine,
  takenBackPays,
  type RenewPayState,
  type SoldPlan,
} from '../../src/crm/logic/renewPay';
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

  it('R-1182: a plan sold by hand answered the request: the payment waits for the request row, then becomes its receipt', () => {
    const paid = pay({ status: 'paid', paidP: 450000, paymentId: 'pay_R1' });
    const hand = [{ id: 'ms-hand', memberId: 'm1', priceP: 450000, joiningFeeP: 0, requestId: 'press-1' }];
    expect(renewAsFee(paid, hand, [])).toBeNull();
    expect(renewAsFee(paid, hand, [{ id: RID, membershipId: 'ms-hand' }])?.ref).toBe('ms-hand');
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
    expect(decidedLine(row, renewDoneNote(said))).toMatch(/\. Check your bank or UPI app\. If the money is there, tap Save payment\.$/);
  });
  it('test-mode money, a payment that failed or was never finished, or none: collect it at the desk, as before', () => {
    for (const pays of [[pay({ status: 'paid', paidP: 450000, testMode: true })], [pay({ failed: true })], [pay()], []]) {
      expect(renewDoneNote(renewPayFor(RID, pays))).toBeNull();
      expect(decidedLine(row, renewDoneNote(renewPayFor(RID, pays)))).toMatch(/Collect the fee at the desk\.$/);
    }
  });
});

/**
 * R-950 code review B1 + B4 (10 Dec 2026). B1: an approved renewal said paid by UPI told every desk to save it by hand,
 * so two desks (or one desk twice after a lost answer) could save it twice. Now the card saves it in one tap with a
 * once-only id made from the payment's own id (the same id the receipts sweep and the join page's Approve use), and a
 * payment already saved by hand is not offered again. B4: "nothing to collect" now compares the money paid with what
 * the sold plan costs now (its price may have changed since the member paid, or Approve added a joining fee).
 */
describe('B1 + B4: said paid by UPI is saved once; "nothing to collect" checks the price', () => {
  const said = pay({ id: 'pr_said0000000000001', provider: null, providerName: null, url: null, upiId: 'gym@okhdfc', said: true });
  const saidState = renewPayFor(RID, [said]);
  const paidState = renewPayFor(RID, [pay({ status: 'paid', paidP: 450000 })]);
  const plan = (priceP: number, joiningFeeP = 0) => ({ id: 'ms-new', memberId: 'm1', priceP, joiningFeeP });
  const receipt = (o: { amountP: number; requestId?: string | null; voided?: boolean }) => ({ membershipId: 'ms-new', voided: false, requestId: null, ...o });

  it('what is still unpaid on the sold plan, and whether this payment is already saved', () => {
    expect(soldPlanOf(said, 'ms-new', [plan(450000)], [])).toEqual({ unpaidP: 450000, totalP: 450000, receiptSaved: false });
    expect(soldPlanOf(said, 'ms-new', [plan(450000)], [receipt({ amountP: 450000, requestId: `pay-${said.id}` })])).toEqual({ unpaidP: 0, totalP: 450000, receiptSaved: true });
    expect(soldPlanOf(said, 'ms-new', [plan(450000)], [receipt({ amountP: 450000, requestId: `pay-${said.id}`, voided: true })]), 'a voided receipt is not a save').toEqual({ unpaidP: 450000, totalP: 450000, receiptSaved: false });
    expect(soldPlanOf({ ...said, recorded: true }, 'ms-new', [plan(450000)], [])?.receiptSaved, 'the server says it is saved').toBe(true);
    expect(soldPlanOf(said, 'ms-gone', [plan(450000)], []), 'plan not on this device yet').toBeNull();
    expect(soldPlanOf(said, null, [plan(450000)], [])).toBeNull();
  });

  it('B1: said paid by UPI after Approve offers one Save payment, never a second save', () => {
    expect(renewDoneAction(saidState, { unpaidP: 450000, totalP: 450000, receiptSaved: false })).toBe('save');
    expect(renewDoneNote(saidState, { unpaidP: 450000, totalP: 450000, receiptSaved: false })).toBe('Check your bank or UPI app. If the money is there, tap Save payment.');
    // Saved by hand on the member page (nothing left to pay): no second save, only Done to clear the line.
    expect(renewDoneAction(saidState, { unpaidP: 0, totalP: 450000, receiptSaved: false })).toBe('done');
    expect(renewDoneNote(saidState, { unpaidP: 0, totalP: 450000, receiptSaved: false })).toBe('This plan is already paid in full, so there is nothing to collect. If this UPI payment is extra, give it back.');
    // Saved with Save payment, but the answer from the server was lost: Done tells it; never a second save.
    expect(renewDoneAction(saidState, { unpaidP: 0, totalP: 450000, receiptSaved: true })).toBe('done');
    expect(renewDoneNote(saidState, { unpaidP: 0, totalP: 450000, receiptSaved: true })).toBe('This payment is saved, so there is nothing to collect.');
    expect(renewDoneNote(saidState, { unpaidP: 50000, totalP: 450000, receiptSaved: true })).toBe('This payment is saved. ₹500 is still due: collect it at the desk.');
    // Plan not on this device yet: no button (the card cannot save it to a plan it cannot see).
    expect(renewDoneAction(saidState, null)).toBeNull();
    expect(renewDoneAction(paidState, { unpaidP: 450000, totalP: 450000, receiptSaved: false }), 'paid online: the sweep saves it').toBeNull();
    expect(renewDoneAction({ kind: 'none' }, { unpaidP: 450000, totalP: 450000, receiptSaved: false })).toBeNull();
  });

  it('B1: the receipt Save payment makes carries the payment’s own once-only id (a retry or second desk finds it)', () => {
    const input = saidReceipt({ pay: said, memberId: 'm1', membershipId: 'ms-new', today: '2026-12-10', taker: { id: 's1', name: 'Ravi' } });
    expect(input).toMatchObject({ memberId: 'm1', membershipId: 'ms-new', amountP: 450000, method: 'upi', paidOn: '2026-12-10', collectedBy: 's1', collectedByName: 'Ravi', requestId: `pay-${said.id}` });
    expect(saidReceipt({ pay: said, memberId: 'm1', membershipId: 'ms-new', today: '2026-12-11', taker: { id: null, name: null } }).requestId, 'same payment, same id').toBe(input.requestId);
    // R-978 (decision 2): the printed reference never carries the UPI ID; it is kept in upiTo for the desk only.
    expect(input.reference).toBe('UPI');
    expect(input.reference).not.toMatch(/@/);
    expect(input.upiTo ?? null).toBe(said.upiId ?? null);
  });

  it('B1: said more than the plan costs now: no one-tap save (it would be refused); save what is due, give the extra back', () => {
    const s = { unpaidP: 400000, totalP: 400000, receiptSaved: false };
    expect(renewDoneAction(saidState, s)).toBeNull();
    expect(renewDoneNote(saidState, s)).toBe('Check your bank or UPI app. They paid ₹4,500, ₹500 more than this plan costs now: save ₹4,000 on their member page and give the extra back.');
    expect(renewDoneNote(saidState, { unpaidP: 500000, totalP: 500000, receiptSaved: false }), 'price went up').toBe('Check your bank or UPI app. If the money is there, tap Save payment. ₹500 more is still due after it.');
  });

  it('B4: paid online, the plan now costs more (or a joining fee was added): the rest is still due', () => {
    expect(renewDoneNote(paidState, { unpaidP: 450000, totalP: 450000, receiptSaved: false })).toBe('Paid online, so there is nothing to collect.');
    expect(renewDoneNote(paidState, { unpaidP: 0, totalP: 450000, receiptSaved: true }), 'after the sweep saved it').toBe('Paid online, so there is nothing to collect.');
    expect(renewDoneNote(paidState, { unpaidP: 500000, totalP: 500000, receiptSaved: false })).toBe('Paid ₹4,500 online. ₹500 is still due: collect it at the desk.');
    expect(renewDoneNote(paidState, { unpaidP: 50000, totalP: 450000, receiptSaved: true }), 'after the sweep, the rest').toBe('Paid ₹4,500 online. ₹500 is still due: collect it at the desk.');
    expect(decidedLine({ id: RID, kind: 'renew', from: null, to: null, planId: 'p1', planName: 'Gold', status: 'approved', createdAt: 0, decidedAt: 1, rosterId: 'm1', memberName: 'M', decidedBy: null, membershipId: 'ms-new', startsOn: '2026-12-10', endsOn: '2027-03-09' }, renewDoneNote(paidState, { unpaidP: 500000, totalP: 500000, receiptSaved: false }))).not.toMatch(/nothing to collect/);
  });

  it('B4: paid online, the plan now costs less: never "nothing to collect" without saying they paid extra', () => {
    expect(renewDoneNote(paidState, { unpaidP: 400000, totalP: 400000, receiptSaved: false })).toBe('Paid ₹4,500 online, ₹500 more than this plan costs now. Sort it under "Paid online, receipt not made".');
  });

  it('B4: before Approve, the note says when the plan now costs more or less than what they paid', () => {
    expect(renewApproveNote(paidState, 450000)).toBe('Approve sets up the plan. This payment then becomes its receipt by itself.');
    expect(renewApproveNote(paidState, null), 'price not known: as before').toBe('Approve sets up the plan. This payment then becomes its receipt by itself.');
    expect(renewApproveNote(paidState, 500000)).toBe('Approve sets up the plan. This payment then becomes its receipt by itself. The plan now costs ₹5,000, so ₹500 is still due after it.');
    expect(renewApproveNote(paidState, 400000)).toBe('They paid ₹4,500, but the plan now costs ₹4,000. After Approve, sort it under "Paid online, receipt not made".');
    expect(renewApproveNote(saidState, 450000)).toBe('Check your bank or UPI app first. After Approve, tap Save payment here.');
  });

  // old-dues-said (R-1203, F384): Meena owes ₹1,000 on Starter and paid ₹4,500 for the new plan.
  const covered = { unpaidP: 0, totalP: 450000, receiptSaved: false };
  it.each<[string, RenewPayState, SoldPlan | null, string, string]>([
    ['paid online', paidState, { ...covered, unpaidP: 450000 }, 'Paid online, so there is nothing to collect.', 'Paid online. This plan is paid in full.'],
    ['paid online, the plan is not on this device yet', paidState, null, 'Paid online, so there is nothing to collect.', 'Paid online.'],
    ['UPI payment saved', saidState, { ...covered, receiptSaved: true }, 'This payment is saved, so there is nothing to collect.', 'This payment is saved. This plan is paid in full.'],
    [
      'UPI payment on a plan that is paid already',
      saidState,
      covered,
      'This plan is already paid in full, so there is nothing to collect. If this UPI payment is extra, give it back.',
      'This plan is already paid in full. If this UPI payment is extra, do not give it back yet: look at what they still owe below.',
    ],
    [
      'UPI payment of more than the plan costs',
      saidState,
      { unpaidP: 400000, totalP: 400000, receiptSaved: false },
      'Check your bank or UPI app. They paid ₹4,500, ₹500 more than this plan costs now: save ₹4,000 on their member page and give the extra back.',
      'Check your bank or UPI app. They paid ₹4,500, ₹500 more than this plan costs now: save ₹4,000 on their member page. Do not give the ₹500 back yet: look at what they still owe below.',
    ],
    ['paid at the desk', { kind: 'none' }, covered, 'This plan is fully paid, so there is nothing to collect.', 'This plan is fully paid.'],
  ])('R-1203 %s: "nothing to collect" and "give it back" only when no old money is owed', (_name, state, sold, without, withOld) => {
    expect(renewDoneNote(state, sold)).toBe(without);
    expect(renewDoneNote(state, sold, 0)).toBe(without);
    expect(renewDoneNote(state, sold, 100000)).toBe(withOld);
  });

  it('R-1203: sentences that already ask for money do not change with old money', () => {
    const partly = { unpaidP: 500000, totalP: 500000, receiptSaved: false };
    expect(renewDoneNote(paidState, partly, 100000)).toBe(renewDoneNote(paidState, partly));
    expect(renewDoneNote({ kind: 'none' }, partly, 100000), '"Collect the fee at the desk", as before').toBeNull();
  });
});
