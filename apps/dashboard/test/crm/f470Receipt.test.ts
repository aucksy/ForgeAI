/**
 * F470 (openspec/changes/receipt-payment-first): the receipt's paper, "Two cards". The facts, the plan's money and the
 * small details behind it, one case per scenario that states an amount or a plan fact, and the 3 rules of the payment
 * reference. The look is e2e/f470-receipt.spec.mjs.
 */
import { describe, expect, it } from 'vitest';

import { gymLine, buildReceiptDoc, methodInSentence, planMoney, receiptFacts, referenceOnReceipt, type ReceiptDoc } from '../../src/crm/logic/receiptDoc';
import { referenceToSave } from '../../src/crm/logic/oneForm';
import { saidReceipt } from '../../src/crm/logic/renewPay';
import type { Membership, Payment, PaymentMethod } from '../../src/crm/types';
import { makeGym, makeMember, makeMembership, makePayment } from './fixtures';

const DAY = '2026-10-17';
const plan = (o: Partial<Membership> = {}) =>
  makeMembership({ id: 't1', memberId: 'm1', planName: 'Quarterly', priceP: 400_000, listPriceP: 450_000, joiningFeeP: 50_000, startsOn: DAY, endsOn: '2027-01-16', dueOn: '2026-10-31', notes: null, ...o });
const plain = (o: Partial<Membership> = {}) => plan({ priceP: 150_000, listPriceP: 150_000, joiningFeeP: 0, dueOn: null, ...o });
const pay = (amountP: number, o: Partial<Payment> = {}) =>
  makePayment({ id: 'p1', memberId: 'm1', membershipId: 't1', amountP, method: 'upi', reference: null, note: null, paidOn: DAY, receiptNo: '2026-27/0042', ...o });

const paper = (m: Membership | null, p: Payment, others: Payment[] = [], today = DAY): ReceiptDoc =>
  buildReceiptDoc({ gym: makeGym(), payment: p, member: makeMember({ id: 'm1' }), membership: m, memberPayments: [p, ...others], today });
const fact = (doc: ReceiptDoc, label: string) => receiptFacts(doc).find((f) => f.label === label)?.value;

describe('F470: the gym on one line', () => {
  it('an address typed on several lines keeps its breaks as commas, with no double comma', () => {
    expect(gymLine({ gymName: 'Shakti Gym', gymAddress: 'Shop 4\n MG Road,\n\nJaipur' })).toBe('Shakti Gym, Shop 4, MG Road, Jaipur');
    expect(gymLine({ gymName: 'Gym for Men and Women,', gymAddress: null })).toBe('Gym for Men and Women');
  });
});

describe('F470: how much of the plan is paid', () => {
  it('a part payment with a discount and a joining fee: every receipt counts, and paid + due is the total', () => {
    const doc = paper(plan(), pay(200_000), [pay(100_000, { id: 'p0', receiptNo: '2026-27/0041' })]);
    expect(planMoney(doc)).toEqual({ kind: 'due', paidP: 300_000, totalP: 450_000, dueP: 150_000, title: '₹1,500 due', lines: ['by Sat, 31 Oct 2026'] });
    expect(fact(doc, 'Plan total')).toBe('₹4,500 − ₹500 discount + ₹500 joining fee = ₹4,500');
    // 2,000 on this receipt and 1,000 on the other: 3,000 paid.
    expect(fact(doc, 'Paid on other receipts')).toBe('₹1,000');
    expect(doc.plan!.endsNow).toBeNull();
    expect(doc.plan).toMatchObject({ kind: 'plan', name: 'Quarterly', from: '17 Oct 2026', to: '16 Jan 2027', sessions: null, trainer: null });
  });

  it('paid in full, and a later copy says its day and the total', () => {
    const doc = paper(plain(), pay(150_000));
    expect(planMoney(doc)).toMatchObject({ kind: 'paid', title: 'Paid in full', lines: [] });
    // One payment for the whole price: the total would only say the big amount again.
    expect(fact(doc, 'Plan total')).toBeUndefined();
    const later = paper(plain(), pay(50_000), [pay(100_000, { id: 'p2', paidOn: '2026-11-03' })], '2026-11-05');
    expect(planMoney(later)!.title).toBe('Paid in full as on 5 Nov 2026');
    expect(fact(later, 'Plan total')).toBe('₹1,500');
    // 500 on this receipt and 1,000 on the other: the amounts on the paper add up.
    expect(fact(later, 'Paid on other receipts')).toBe('₹1,000');
    expect(fact(doc, 'Paid on other receipts')).toBeUndefined();
  });

  it('a due with no pay-by day, and one opened on a later day', () => {
    const doc = paper(plain(), pay(50_000));
    expect(planMoney(doc)!.lines).toEqual(['at the front desk']);
    // "paid of ₹1,500" names the total already.
    expect(fact(doc, 'Plan total')).toBeUndefined();
    const later = paper(plan(), pay(200_000), [], '2026-11-05');
    expect(planMoney(later)!.lines).toEqual(['by Sat, 31 Oct 2026', 'This is the amount still due on 5 Nov 2026.']);
  });

  it('two desks took too much: the extra money shows, and it never says "Paid in full"', () => {
    const doc = paper(plain(), pay(100_000), [pay(100_000, { id: 'p2' })]);
    expect(fact(doc, 'Paid on other receipts')).toBe('₹1,000');
    expect(planMoney(paper(plain(), pay(100_000), [pay(100_000, { id: 'p2' })], '2026-11-05'))!.title).toBe('₹500 was paid above the plan total as on 5 Nov 2026');
    expect(planMoney(doc)).toMatchObject({ kind: 'over', paidP: 200_000, title: '₹500 was paid above the plan total', lines: ['Please ask the front desk about it.'] });
    expect(fact(doc, 'Plan total')).toBe('₹1,500');
  });

  it('a PT pack: its sessions, its trainer and its own words', () => {
    const doc = paper(plain({ planName: 'PT 12 sessions', ptSessions: 12, trainer: ' Rohit Meena ' }), pay(150_000));
    expect(doc.plan).toMatchObject({ kind: 'pt', name: 'PT 12 sessions', sessions: 12, trainer: 'Rohit Meena' });
    expect(planMoney(doc)!.title).toBe('Paid in full');
    const part = paper(plan({ ptSessions: 12 }), pay(100_000));
    expect(fact(part, 'PT pack total')).toBe('₹4,500 − ₹500 discount + ₹500 joining fee = ₹4,500');
    expect(planMoney(paper(plain({ ptSessions: 12 }), pay(200_000)))!.title).toBe('₹500 was paid above the PT pack total');
  });

  it('a cancelled receipt: nothing is said about what is paid or due, and its money never counts elsewhere', () => {
    const gone = pay(150_000, { voided: true, voidReason: 'Entered twice' });
    expect(planMoney(paper(plain(), gone, [pay(150_000, { id: 'p2' })]))).toBeNull();
    expect(planMoney(paper(plain(), pay(50_000, { id: 'p2' }), [gone]))).toMatchObject({ paidP: 50_000, dueP: 100_000 });
  });

  it('a cancelled plan: nothing is chased, with money unpaid and without', () => {
    const owed = paper(plain({ cancelled: true }), pay(50_000));
    expect(owed.plan!.cancelled).toBe(true);
    expect(planMoney(owed)).toBeNull();
    expect(fact(owed, 'Not paid (plan cancelled)')).toBe('₹1,000');
    expect(fact(owed, 'Plan total')).toBe('₹1,500');
    expect(fact(paper(plain({ cancelled: true }), pay(150_000)), 'Not paid (plan cancelled)')).toBeUndefined();
  });

  it('a payment with no plan', () => {
    const doc = paper(null, pay(70_000, { membershipId: null }));
    expect(doc.plan).toBeNull();
    expect(planMoney(doc)).toBeNull();
    expect(receiptFacts(doc).map((f) => f.label)).not.toContain('Plan total');
  });

  it('an imported plan has no name of its own: none is made up', () => {
    expect(paper(plain({ planName: 'Imported plan' }), pay(150_000)).plan!.name).toBeNull();
    expect(paper(plain({ planName: ' ', ptSessions: 5 }), pay(150_000)).plan!.name).toBeNull();
  });

  it("the owner's own price is never called the plan's price", () => {
    const doc = paper(plan({ ownPrice: true, listPriceP: 400_000 }), pay(200_000));
    expect(fact(doc, 'Plan total')).toBe('₹4,000 + ₹500 joining fee = ₹4,500');
    expect(JSON.stringify(receiptFacts(doc))).not.toMatch(/plan price/i);
  });

  it('free days added after the sale, and the note', () => {
    const doc = paper(plain({ endsOn: '2027-01-19', notes: '+3 days (Gift - extra days): 2027-01-16 -> 2027-01-19' }), pay(150_000, { note: ' Paid online ' }));
    expect(doc.plan).toMatchObject({ to: '16 Jan 2027', extensions: ['Extended free by 3 days (gift) to 19 Jan 2027'] });
    expect(fact(doc, 'Note')).toBe('Paid online');
    expect(fact(paper(plain(), pay(150_000, { note: ' ' })), 'Note')).toBeUndefined();
  });

  it('the method reads inside a sentence', () => {
    expect((['cash', 'upi', 'card', 'bank', 'other'] as const).map(methodInSentence)).toEqual(['cash', 'UPI', 'card', 'bank transfer', null]);
    expect(methodInSentence('cheque' as PaymentMethod)).toBe('cheque');
  });

  it('the discount reason is nowhere in what the paper is made from', () => {
    const doc = paper(plan({ discountReason: 'Friend or family' }), pay(200_000));
    expect(JSON.stringify([doc, receiptFacts(doc), planMoney(doc)])).not.toContain('Friend or family');
  });
});

describe('F470: the payment reference (22 Dec 2026)', () => {
  const said = (method: PaymentMethod, reference: string | null) => referenceOnReceipt(method, reference);

  it('rule 1: a renewal paid in the app is saved with only the word "UPI": the paper leaves it out', () => {
    const renewal = saidReceipt({ pay: { id: 'r1', amountP: 150_000, upiId: 'iron@okhdfc' } as never, memberId: 'm1', membershipId: 't1', today: DAY, taker: { id: 'u1', name: 'Sunita Verma' } });
    expect(renewal.reference).toBe('UPI');
    const doc = paper(plain(), pay(150_000, { method: renewal.method, reference: renewal.reference, note: renewal.note }));
    expect(doc.reference).toBeNull();
    expect(receiptFacts(doc).map((f) => f.label)).not.toContain('Payment reference');
    expect(said('upi', ' upi ')).toBeNull();
    // Must stay: a real number that only starts with the word.
    expect(said('upi', 'UPI 4411 2093')).toEqual({ label: 'Payment reference', value: 'UPI 4411 2093' });
  });

  it('rule 2: 4 digits on a card payment are the card\'s last digits, and nothing else is', () => {
    expect(said('card', ' 4411 ')).toEqual({ label: 'Card ending', value: '4411' });
    for (const [method, value] of [['card', '44112'], ['card', 'AB12'], ['card', 'Razorpay pay_4411'], ['upi', '4411'], ['bank', '4411']] as const) {
      expect(said(method, value), `${method} ${value}`).toEqual({ label: 'Payment reference', value });
    }
    expect(said('card', null)).toBeNull();
    expect(said('card', ' ')).toBeNull();
  });

  it('rule 3: cash saves no reference, also when one was typed before; every other way keeps it', () => {
    expect(referenceToSave('cash', 'UPI 4411 2093')).toBeNull();
    for (const method of ['upi', 'card', 'bank', 'other'] as const) {
      expect(referenceToSave(method, ' 4411 '), method).toBe('4411');
      expect(referenceToSave(method, ' '), method).toBeNull();
    }
  });

  it('a long bank number takes the whole line, a short one does not', () => {
    const wide = (reference: string) => receiptFacts(paper(plain(), pay(150_000, { method: 'bank', reference }))).find((f) => f.label === 'Payment reference')!.wide;
    expect(wide('HDFC0001234567890123')).toBe(true);
    expect(wide('UTR 9001')).toBeUndefined();
  });
});
