/**
 * F455 (openspec/changes/receipt-shows-plan): the WhatsApp receipt names the plan, its dates and its total, and says
 * what is still due on this plan apart from other dues. One case per message scenario of the spec, with the exact text.
 */
import { describe, expect, it } from 'vitest';

import { buildReceiptDoc, planMoney } from '../../src/crm/logic/receiptDoc';
import { journeyDone, saleNow } from '../../src/crm/logic/memberJourney';
import { receiptMessage } from '../../src/crm/logic/whatsapp';
import type { Membership, Payment } from '../../src/crm/types';
import { makeGym, makeMember, makeMembership, makePayment } from './fixtures';

const gym = { name: 'Iron Temple', upiId: null as string | null };
const upiGym = { ...gym, upiId: 'sita.gym@okhdfc' };

const plan = (o: Partial<Membership> = {}) =>
  makeMembership({ id: 'ms1', memberId: 'm1', planName: 'Monthly', priceP: 120_000, listPriceP: 120_000, joiningFeeP: 50_000, startsOn: '2026-12-19', endsOn: '2027-01-18', notes: null, ...o });
const paid = (amountP: number, o: Partial<Payment> = {}) =>
  makePayment({ id: 'p1', memberId: 'm1', membershipId: 'ms1', amountP, method: 'upi', paidOn: '2026-12-19', receiptNo: '2026-27/0042', collectedByName: 'Ramesh', ...o });

/** The whole message for one payment on `m`; `olderP` is what Sita owes on other plans. */
function message(m: Membership | null, p: Payment, olderP = 0, g = gym): string[] {
  const own = m && !m.cancelled ? Math.max(0, m.priceP + m.joiningFeeP - p.amountP) : 0;
  return receiptMessage(p, 'Sita Devi', g, own + olderP, { membership: m, memberPayments: [p] }).split('\n');
}

const first = (amount: string) => `Hi Sita, we received your ${amount} on 19 Dec 2026 (UPI). Receipt no. 2026-27/0042. Received by Ramesh.`;
const END = ['Thank you!', '– Iron Temple'];
const YOUR_PLAN = 'Your plan: Monthly, 19 Dec 2026 to 18 Jan 2027.';
const FULL = 'You have paid for this plan in full.';
const TOTAL = 'Plan total: ₹1,700 (₹1,200 for the plan + ₹500 joining fee).';

describe('F455: the receipt names the plan', () => {
  it("a new member's first payment (owner's case F455)", () => {
    expect(message(plan(), paid(170_000))).toEqual([first('₹1,700'), YOUR_PLAN, TOTAL, FULL, ...END]);
  });

  it('no joining fee', () => {
    expect(message(plan({ joiningFeeP: 0 }), paid(120_000))).toEqual([first('₹1,200'), YOUR_PLAN, 'Plan total: ₹1,200.', FULL, ...END]);
  });

  it('a part payment on the plan, with the pay-by day', () => {
    const lines = message(plan({ dueOn: '2026-12-26' }), paid(100_000));
    expect(lines).toEqual([first('₹1,000'), YOUR_PLAN, TOTAL, '₹700 is still due on this plan.', 'Pay the rest by Sat, 26 Dec 2026.', ...END]);
  });

  it('a part payment with older dues: this plan and the rest apart, the UPI lines for both', () => {
    const lines = message(plan(), paid(100_000), 80_000, upiGym);
    expect(lines.slice(0, 5)).toEqual([first('₹1,000'), YOUR_PLAN, TOTAL, '₹700 is still due on this plan.', 'Other dues: ₹800.']);
    expect(lines[5]).toContain('Pay ₹1,500 on UPI to sita.gym@okhdfc');
    expect(lines.join('\n')).toContain('am=1500.00');
    expect(lines.slice(-2)).toEqual(END);
  });

  it('a part payment at a gym with no UPI ID', () => {
    const lines = message(plan(), paid(100_000));
    expect(lines).toContain('₹700 is still due on this plan.');
    expect(lines.join('\n')).not.toContain('upi://');
    expect(lines.join('\n')).not.toContain('Other dues');
  });

  it('a resent receipt of a paid plan', () => {
    expect(message(plan(), paid(170_000), 80_000)).toEqual([first('₹1,700'), YOUR_PLAN, TOTAL, FULL, 'Other dues: ₹800.', ...END]);
  });

  it('a discount, and the owner’s own higher price', () => {
    const m = plan({ listPriceP: 150_000, joiningFeeP: 0 });
    expect(message(m, paid(120_000))).toEqual([first('₹1,200'), YOUR_PLAN, 'Plan price ₹1,500, discount ₹300.', 'Plan total: ₹1,200.', FULL, ...END]);
    expect(message({ ...m, ownPrice: true }, paid(120_000))).toContain('Price before discount ₹1,500, discount ₹300.');
  });

  it('a free extension: the dates as sold, then the extension', () => {
    const m = plan({ endsOn: '2027-01-25', notes: '+7 days (Gift - extra days): 2027-01-18 -> 2027-01-25' });
    expect(message(m, paid(170_000)).slice(1, 4)).toEqual([YOUR_PLAN, 'Extended free by 7 days (gift) to 25 Jan 2027.', TOTAL]);
  });

  it('a PT pack', () => {
    const m = plan({ planName: 'PT 12 sessions', ptSessions: 12, joiningFeeP: 0, endsOn: '2027-02-18' });
    const lines = message(m, paid(120_000));
    expect(lines[1]).toBe('Your PT pack: PT 12 sessions, 19 Dec 2026 to 18 Feb 2027.');
    expect(lines).toContain('You have paid for this PT pack in full.');
    expect(lines.join('\n')).not.toContain('Your plan');
  });

  it('a cancelled plan: no total and nothing due on it; other dues are still said', () => {
    const m = plan({ cancelled: true, dueOn: '2026-12-26', listPriceP: 150_000 });
    expect(message(m, paid(100_000))).toEqual([first('₹1,000'), 'This plan was cancelled.', ...END]);
    expect(message(m, paid(100_000), 80_000)).toEqual([first('₹1,000'), 'This plan was cancelled.', 'Other dues: ₹800.', ...END]);
  });

  it('an imported plan has no name to say', () => {
    expect(message(plan({ planName: 'Imported plan', joiningFeeP: 0 }), paid(120_000))[1]).toBe('Your plan: 19 Dec 2026 to 18 Jan 2027.');
    expect(message(plan({ planName: ' ', joiningFeeP: 0 }), paid(120_000))[1]).toBe('Your plan: 19 Dec 2026 to 18 Jan 2027.');
  });

  it('the last of two payments says the plan is paid in full; too much is said as on the paper; a cancelled receipt does not count', () => {
    const send = (last: Payment, before: Payment) => receiptMessage(last, 'Sita Devi', gym, 0, { membership: plan({ joiningFeeP: 0 }), memberPayments: [before, last] }).split('\n');
    const before = paid(100_000, { id: 'p0' });
    expect(send(paid(20_000), before)).toContain(FULL);
    const over = send(paid(70_000), before);
    expect(over).toContain('₹500 was paid above the plan total. Please ask the front desk about it.');
    expect(over).not.toContain(FULL);
    expect(send(paid(20_000), { ...before, voided: true })).toContain('₹1,000 is still due on this plan.');
  });

  it('an imported plan never shows a discount nobody gave, in the message or on the paper', () => {
    const m = plan({ importId: 'i1', listPriceP: 1_200_000, joiningFeeP: 0 });
    const p = paid(120_000);
    expect(message(m, p)).toEqual([first('₹1,200'), YOUR_PLAN, 'Plan total: ₹1,200.', FULL, ...END]);
    const doc = buildReceiptDoc({ gym: makeGym(), payment: p, member: makeMember({ id: 'm1' }), membership: m, memberPayments: [p], today: '2026-12-19' });
    expect([doc.plan!.priceP, doc.plan!.discountP, doc.plan!.totalP]).toEqual([120_000, 0, 120_000]);
  });

  it('the note after a sale follows a cancel made later on the same page', () => {
    const [m, p] = [plan({ dueOn: '2026-12-26' }), paid(100_000)];
    const member = makeMember({ id: 'm1', fullName: 'Sita Devi' });
    const note = (ms: Membership[], ps: Payment[]) => journeyDone({ member, sold: saleNow({ membership: m, payment: p }, ms, ps) }, gym, 0, ps);
    expect(journeyDone({ member, sold: { membership: m, payment: p } }, gym, 70_000, [p]).message).toContain('₹700 is still due on this plan.');
    const stopped = note([{ ...m, cancelled: true }], [p]).message!;
    expect(stopped).toContain('This plan was cancelled.');
    expect(stopped).not.toMatch(/still due|Pay the rest/);
    expect(note([m], [{ ...p, voided: true }])).toMatchObject({ message: null, paymentId: null });
    // Not in the snapshot yet: the sale as it was saved.
    expect(note([], []).paymentId).toBe('p1');
  });

  it('a payment made on a pay link has the same lines, and no made-up person', () => {
    const lines = message(plan(), paid(170_000, { collectedByName: null, reference: 'pay_Q1w2E3' }));
    expect(lines).toEqual(['Hi Sita, we received your ₹1,700 on 19 Dec 2026 (UPI). Receipt no. 2026-27/0042.', YOUR_PLAN, TOTAL, FULL, ...END]);
  });

  it('a debt with no plan', () => {
    expect(message(null, paid(100_000, { membershipId: null }), 50_000)).toEqual([first('₹1,000'), '₹500 is still due.', ...END]);
  });

  it('says the same dates, discount, balance and pay-by day as the printed receipt', () => {
    const m = plan({ listPriceP: 150_000, dueOn: '2026-12-26', endsOn: '2027-01-25', notes: '+7 days (Gift - extra days): 2027-01-18 -> 2027-01-25' });
    const p = paid(100_000);
    const doc = buildReceiptDoc({ gym: makeGym(), payment: p, member: makeMember({ id: 'm1' }), membership: m, memberPayments: [p], today: '2026-12-19' });
    const text = message(m, p).join('\n');
    const p1 = doc.plan!;
    for (const words of [`${p1.name}, ${p1.from} to ${p1.to}.`, ...p1.extensions, 'Plan price ₹1,500, discount ₹300', 'Plan total: ₹1,700']) expect(text).toContain(words);
    expect([p1.priceP, p1.discountP, p1.totalP]).toEqual([150_000, 30_000, 170_000]);
    expect(text).toContain(doc.payByLine!);
    expect(doc.balanceP).toBe(70_000);
    expect(text).toContain('₹700 is still due on this plan.');
    expect(planMoney(doc)!.title).toBe('₹700 due');
  });
});
