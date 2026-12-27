/**
 * F484 (openspec/changes/receipt-link-on-whatsapp): "Send on WhatsApp" sends a short message with a private link to the
 * receipt. (a) the message, one case per scenario of specs/receipt-message with the whole text; (c) the six states of the
 * desk's button (design D11) and when the hook asks; (d) the desk's lines in Hinglish. (b) the page behind the link: the same
 * paper as the panel's for every kind of receipt, the pay part, the states with their words, and the address while printing.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HINGLISH } from '../../src/crm/lang/hinglish';
import { translate } from '../../src/crm/lang/lang';
import { journeyDone } from '../../src/crm/logic/memberJourney';
import { buildReceiptDoc } from '../../src/crm/logic/receiptDoc';
import { receiptLinkMessage, receiptMessage } from '../../src/crm/logic/whatsapp';
import { receiptLinkUrl, whatsAppHref } from '../../src/crm/shop/invite';
import type { Membership, Payment } from '../../src/crm/types';
import { ReceiptSend, type ReceiptSendProps } from '../../src/crm/ui/ReceiptSend';
import { askOnce, followLink, keptLink, nextLinkState, RECEIPT_SEND_WORDS, sendLine, type LinkEvent, type LinkState } from '../../src/crm/ui/useReceiptLink';
import { isPrintKey, ticketAddress } from '../../src/receipt/hideTicket';
import { answerOf, docFromLink, isPhone, payPart, ticketOf, type LinkReceipt } from '../../src/receipt/receiptData';
import { ReceiptView, StateCard } from '../../src/receipt/ReceiptPage';
import { makeGym, makeMember, makeMembership, makePayment, VALID_GSTIN } from './fixtures';

/** What the hook says while a button is drawn (the drawing test of part c); everything else of that file is the real one. */
const hook = vi.hoisted(() => ({ state: { kind: 'none' } as unknown, asked: [] as unknown[], desk: null as { unconfirmedIds: string[] } | null }));
vi.mock('../../src/crm/ui/useReceiptLink', async (real) => ({
  ...(await real<typeof import('../../src/crm/ui/useReceiptLink')>()),
  useReceiptLink: (o: unknown) => {
    hook.asked.push(o);
    return hook.state;
  },
}));
/** The button also asks the store whether the save of this payment is confirmed (R-1207). */
vi.mock('../../src/crm/store', async (real) => ({
  ...(await real<typeof import('../../src/crm/store')>()),
  useCrm: () => ({ desk: hook.desk }),
}));

const TICKET = '0123456789abcdef'.repeat(3);
const link = { url: receiptLinkUrl(TICKET), endsOn: '2027-03-18' };
const noUpi = { name: 'Iron Temple', upiId: null as string | null };
const upiGym: typeof noUpi = { ...noUpi, upiId: 'iron@okhdfc' };

const plan = (o: Partial<Membership> = {}) =>
  makeMembership({ id: 'ms1', memberId: 'm1', planName: 'Monthly', priceP: 120_000, listPriceP: 120_000, joiningFeeP: 50_000, startsOn: '2026-12-19', endsOn: '2027-01-18', notes: null, ...o });
const paid = (amountP: number, o: Partial<Payment> = {}) =>
  makePayment({ id: 'p1', memberId: 'm1', membershipId: 'ms1', amountP, method: 'upi', paidOn: '2026-12-19', receiptNo: '2026-27/0042', collectedByName: 'Ramesh', ...o });

/** The whole message for one payment on `m`; `olderP` is what Sita owes on other plans. */
function message(m: Membership | null, p: Payment, olderP = 0, g = upiGym): string {
  const own = m && !m.cancelled ? Math.max(0, m.priceP + m.joiningFeeP - p.amountP) : 0;
  return receiptLinkMessage(p, 'Sita Devi', g, own + olderP, { membership: m, memberPayments: [p] }, link);
}
const text = (...lines: string[]) => lines.join('\n');
const first = (amount: string) => `Hi Sita, we received your ${amount} on 19 Dec 2026 (UPI). Receipt no. 2026-27/0042.`;
const YOUR_PLAN = 'Your plan: Monthly, 19 Dec 2026 to 18 Jan 2027.';
const END = [
  `Open your full receipt here: https://app.mettleup.fit/r#${TICKET}`,
  'Anyone with this link can see your receipt, so keep it private. It works until 18 Mar 2027.',
  'Thank you!',
  '– Iron Temple',
];

describe('F484 (a): the short message with the link', () => {
  it('a part payment at a gym with a UPI ID (his reported case)', () => {
    expect(message(plan(), paid(100_000))).toBe(text(first('₹1,000'), YOUR_PLAN, '₹700 is still due on this plan. You can pay it by UPI when you open the receipt.', ...END));
  });

  it('paid in full: no line about money that is due; paid too much: neither', () => {
    expect(message(plan(), paid(170_000))).toBe(text(first('₹1,700'), YOUR_PLAN, ...END));
    expect(message(plan(), paid(200_000))).toBe(text(first('₹2,000'), YOUR_PLAN, ...END));
  });

  it('no UPI ID, or one that cannot be used: no word about UPI', () => {
    const want = text(first('₹1,000'), YOUR_PLAN, '₹700 is still due on this plan.', 'Other dues: ₹800. You can pay this at the front desk.', ...END);
    expect(message(plan(), paid(100_000), 80_000, noUpi)).toBe(want);
    expect(message(plan(), paid(100_000), 80_000, { ...noUpi, upiId: 'not a upi id' })).toBe(want);
  });

  it('older dues: this plan and the rest apart, also when this plan is paid', () => {
    const other = 'Other dues: ₹800. You can pay this at the front desk, or by UPI to iron@okhdfc.';
    expect(message(plan(), paid(100_000), 80_000)).toBe(
      text(first('₹1,000'), YOUR_PLAN, '₹700 is still due on this plan. You can pay it by UPI when you open the receipt.', other, ...END),
    );
    expect(message(plan(), paid(170_000), 80_000)).toBe(text(first('₹1,700'), YOUR_PLAN, other, ...END));
  });

  it('free days, a PT pack, an imported plan, a cancelled plan, no plan', () => {
    const free = plan({ endsOn: '2027-01-25', notes: '+7 days (Gift - extra days): 2027-01-18 -> 2027-01-25' });
    expect(message(free, paid(170_000))).toBe(text(first('₹1,700'), `${YOUR_PLAN} It now ends on 25 Jan 2027.`, ...END));
    const pt = plan({ planName: 'PT 12 sessions', ptSessions: 12, joiningFeeP: 0, endsOn: '2027-02-18' });
    expect(message(pt, paid(120_000))).toBe(text(first('₹1,200'), 'Your PT pack: PT 12 sessions, 19 Dec 2026 to 18 Feb 2027.', ...END));
    const imported = plan({ planName: 'Imported plan', joiningFeeP: 0 });
    expect(message(imported, paid(120_000))).toBe(text(first('₹1,200'), 'Your plan: 19 Dec 2026 to 18 Jan 2027.', ...END));
    const cancelled = plan({ cancelled: true });
    expect(message(cancelled, paid(100_000))).toBe(text(first('₹1,000'), 'This plan was cancelled.', ...END));
    expect(message(cancelled, paid(100_000), 80_000, noUpi)).toBe(
      text(first('₹1,000'), 'This plan was cancelled.', 'Other dues: ₹800. You can pay this at the front desk.', ...END),
    );
    const loose = paid(100_000, { membershipId: null });
    expect(message(null, loose)).toBe(text(first('₹1,000'), ...END));
    expect(message(null, loose, 50_000)).toBe(text(first('₹1,000'), '₹500 is still due. You can pay this at the front desk, or by UPI to iron@okhdfc.', ...END));
    expect(message(null, loose, 50_000, noUpi)).toBe(text(first('₹1,000'), '₹500 is still due. You can pay this at the front desk.', ...END));
  });

  it('never a upi:// address, never who took the money, exactly one web address', () => {
    for (const m of [plan(), plan({ cancelled: true }), null]) {
      const words = message(m, paid(100_000, m ? {} : { membershipId: null }), 80_000);
      expect(words).not.toContain('upi://');
      expect(words).not.toContain('Received by');
      expect(words).not.toContain('Ramesh');
      expect(words.match(/https?:\/\//g)).toEqual(['https://']);
    }
  });

  it('the same from every device: the WhatsApp address keeps the whole text, the # before the secret, ₹ and + included', () => {
    const words = message(plan({ planName: 'Gym + PT & steam #1' }), paid(100_000), 80_000);
    const href = whatsAppHref(words, '+919000117701');
    expect(href.startsWith('https://wa.me/919000117701?text=')).toBe(true);
    expect(href).toContain(`%23${TICKET}`);
    expect(href).not.toContain('#');
    expect(new URL(href).searchParams.get('text')).toBe(words);
    expect(words).toContain('Your plan: Gym + PT & steam #1, ');
  });

  it('the address holds nothing but the secret', () => {
    expect(receiptLinkUrl(TICKET)).toBe(`https://app.mettleup.fit/r#${TICKET}`);
  });

  it('the "Saved" step has the same short message, and none when no money was taken', () => {
    const member = makeMember({ id: 'm1', fullName: 'Sita Devi' });
    const [m, p] = [plan(), paid(100_000)];
    const done = journeyDone({ member, sold: { membership: m, payment: p } }, upiGym, 70_000, [p]);
    expect(done.linkMessage!(link)).toBe(message(m, p));
    // Still works: with no link the plain message of F455.
    expect(done.message).toBe(receiptMessage(p, 'Sita Devi', upiGym, 70_000, { membership: m, memberPayments: [p] }));
    expect(journeyDone({ member, sold: { membership: m, payment: null } }, upiGym).linkMessage).toBeNull();
    expect(journeyDone({ member, sold: null }, upiGym).linkMessage).toBeNull();
  });
});

/** One receipt as the panel has it. */
interface Kind {
  m: Membership | null;
  p: Payment;
  /** The member's other payments. */
  others?: Payment[];
  gym?: Partial<ReturnType<typeof makeGym>>;
}
const SITA = makeMember({ id: 'm1', fullName: 'Sita Devi', phone: '+919000117701' });
const LOGO = { logoUrl: 'https://hdxzqbdiokjklnypfisq.supabase.co/storage/v1/object/public/logos/a.png', bg: '#FFFFFF' };
const gymOf = (k: Kind) => makeGym({ name: 'Iron Temple', upiId: 'iron@okhdfc', ...k.gym });

/** What the gym server answers for it: receipt_link_open of supabase 0177 (design D3), written again here. */
function served(k: Kind, today: string): LinkReceipt {
  const { m, p, others = [] } = k;
  const g = gymOf(k);
  const otherPaidP = m ? others.filter((o) => o.membershipId === m.id && !o.voided).reduce((sum, o) => sum + o.amountP, 0) : 0;
  const due = m !== null && !m.cancelled && !p.voided && m.priceP + m.joiningFeeP - p.amountP - otherPaidP > 0;
  const extensionLines = (m?.notes ?? '').split('\n').flatMap((line) => {
    const e = /^\+(\d+) days \((.*)\): (\d{4}-\d{2}-\d{2}) -> (\d{4}-\d{2}-\d{2})$/.exec(line.trim());
    if (e) return [`+${e[1]} days (${e[2]!.split(' - ')[0]}): ${e[3]} -> ${e[4]}`];
    return /^Reward taken back: \S+ -> \S+$/.test(line.trim()) ? [line.trim()] : [];
  });
  return {
    today, endsOn: '2027-03-18', otherPaidP,
    gym: { name: g.name, address: g.address, phone: g.phone, ...LOGO, ...(p.gstinAtSale === undefined ? { gstin: g.gstin } : {}), ...(due && g.upiId ? { upiId: g.upiId } : {}) },
    member: { fullName: SITA.fullName, phone: SITA.phone },
    payment: {
      receiptNo: p.receiptNo, amountP: p.amountP, method: p.method, paidOn: p.paidOn, reference: p.reference, note: p.note, voided: p.voided,
      collectedByName: p.collectedByName ?? null, ...(p.gstinAtSale === undefined ? {} : { gstinAtSale: p.gstinAtSale }),
    },
    plan: m && {
      planName: m.planName, priceP: m.priceP, joiningFeeP: m.joiningFeeP, listPriceP: m.importId ? m.priceP : m.listPriceP, startsOn: m.startsOn, endsOn: m.endsOn,
      cancelled: m.cancelled, ptSessions: m.ptSessions ?? null, trainer: m.trainer ?? null, dueOn: m.dueOn ?? null, extensionLines,
    },
  };
}

const NOTES = '+7 days (Gift - extra days): 2027-01-18 -> 2027-01-25\nTell Rahul about the locker\n+3 days (Reward - Rahul joined): 2027-01-25 -> 2027-01-28\nReward taken back: 2027-01-28 -> 2027-01-25';
/** The kinds of the scenario "every kind of receipt". */
const KINDS: Record<string, Kind> = {
  'part paid (his reported case)': { m: plan(), p: paid(100_000) },
  'part paid with a pay-by day': { m: plan({ dueOn: '2026-12-26' }), p: paid(100_000) },
  'paid in full': { m: plan(), p: paid(170_000) },
  'the rest paid on other receipts, one of them cancelled, one for another plan': {
    m: plan(), p: paid(50_000),
    others: [paid(60_000, { id: 'p2' }), paid(20_000, { id: 'p3' }), paid(9_900, { id: 'p4', voided: true }), paid(9_900, { id: 'p5', membershipId: 'ms0' })],
  },
  'paid too much': { m: plan(), p: paid(100_000), others: [paid(100_000, { id: 'p2' })] },
  'a discount and a joining fee': { m: plan({ listPriceP: 150_000, discountReason: 'Friend of Rahul' }), p: paid(170_000) },
  'free days, a reward taken back and a staff note': { m: plan({ endsOn: '2027-01-25', notes: NOTES }), p: paid(170_000) },
  'a PT pack with a trainer': { m: plan({ planName: 'PT 12', ptSessions: 12, trainer: 'Asha', joiningFeeP: 0 }), p: paid(120_000) },
  'an imported plan whose sheet had another price': { m: plan({ planName: 'Imported plan', importId: 'imp1', listPriceP: 300_000, joiningFeeP: 0 }), p: paid(120_000, { importId: 'imp1', method: 'other', collectedByName: null }) },
  'a cancelled plan with money not paid': { m: plan({ cancelled: true }), p: paid(100_000) },
  'no plan': { m: null, p: paid(100_000, { membershipId: null, note: 'Locker for a year' }) },
  'a tax invoice': { m: plan(), p: paid(100_000, { gstinAtSale: VALID_GSTIN }) },
  'an old payment with no GST number of its own': { m: plan(), p: paid(100_000), gym: { gstin: VALID_GSTIN } },
  'paid before the gym had a GST number': { m: plan(), p: paid(100_000, { gstinAtSale: null }), gym: { gstin: VALID_GSTIN } },
  'a card, no address, no phone, no UPI ID': { m: plan(), p: paid(100_000, { method: 'card', reference: '4242' }), gym: { address: null, phone: null, upiId: null } },
};
/** The panel's own paper for the same payment. */
const panelDoc = (k: Kind, today: string) => buildReceiptDoc({ gym: gymOf(k), payment: k.p, member: SITA, membership: k.m, memberPayments: [k.p, ...(k.others ?? [])], today });

describe('F484 (b): the page shows the same paper as the panel', () => {
  for (const [name, k] of Object.entries(KINDS)) {
    it(name, () => {
      for (const today of ['2026-12-19', '2027-02-01']) {
        // Through JSON, as it comes over the internet: a field that is not there is really not there.
        expect(docFromLink(JSON.parse(JSON.stringify(served(k, today))) as LinkReceipt), today).toEqual(panelDoc(k, today));
      }
    });
  }

  it("a cancelled receipt: the same, but the desk's reason is not there", () => {
    const k: Kind = { m: plan(), p: paid(100_000, { voided: true, voidReason: 'Typed twice for Rahul' }) };
    const doc = docFromLink(served(k, '2026-12-20'));
    expect(doc).toEqual({ ...panelDoc(k, '2026-12-20'), voidReason: null });
    const html = page(served(k, '2026-12-20'));
    expect(html).toContain('Cancelled: this receipt does not count');
    expect(html).not.toContain('Rahul');
    expect(html).not.toContain('receipt-pay"');
  });

  it("the staff's words are not on the page", () => {
    for (const k of Object.values(KINDS)) expect(page(served(k, '2026-12-19'))).not.toMatch(/Rahul|locker\b/);
  });
});

/** The page with a receipt, as HTML with the plain characters. */
function page(r: LinkReceipt, phone = true, canPrint = true): string {
  return plainText(renderToStaticMarkup(createElement(ReceiptView, { receipt: r, phone, onPrint: canPrint ? () => {} : null })));
}
const plainText = (html: string) => html.replaceAll('&#x27;', "'").replaceAll('&quot;', '"').replaceAll('&amp;', '&');
const DUE = () => served(KINDS['part paid (his reported case)']!, '2026-12-19');

describe('F484 (b): paying what is due', () => {
  it('money due and a UPI ID: this amount, to this gym, with the note that names this receipt', () => {
    expect(payPart(DUE(), docFromLink(DUE()))).toEqual({
      amountP: 70_000, upiId: 'iron@okhdfc', payee: 'Iron Temple', link: 'upi://pay?pa=iron@okhdfc&pn=Iron%20Temple&am=700.00&cu=INR&tn=Balance%20of%202026-27-0042',
    });
  });

  it('nothing to pay: paid, paid too much, a cancelled plan or receipt, no plan, no UPI ID or one that cannot be used', () => {
    const pay = (r: LinkReceipt) => payPart(r, docFromLink(r));
    const withId = (r: LinkReceipt, upiId = 'iron@okhdfc') => ({ ...r, gym: { ...r.gym, upiId } });
    // Also when an answer wrongly holds the UPI ID.
    for (const name of ['paid in full', 'paid too much', 'a cancelled plan with money not paid', 'no plan']) expect(pay(withId(served(KINDS[name]!, '2026-12-19'))), name).toBeNull();
    expect(pay(withId(served({ m: plan(), p: paid(100_000, { voided: true }) }, '2026-12-19')))).toBeNull();
    expect(pay(served(KINDS['a card, no address, no phone, no UPI ID']!, '2026-12-19'))).toBeNull();
    expect(pay(withId(DUE(), 'not a upi id'))).toBeNull();
  });

  it('a phone gets the button, a computer the QR code; both the UPI ID, who gets the money and "do not pay again"', () => {
    const [phone, computer] = [page(DUE()), page(DUE(), false)];
    expect(phone).toMatch(/<a [^>]*href="upi:\/\/pay\?pa=iron@okhdfc&pn=Iron%20Temple&am=700\.00&cu=INR&tn=Balance%20of%202026-27-0042"[^>]*>/);
    expect(phone).toContain('Pay ₹700 with UPI');
    expect(phone).toContain('If your UPI app does not open or refuses the payment, copy this UPI ID and pay inside your app:');
    expect(phone).not.toContain('receipt-qr');
    expect(computer).toContain('data-testid="receipt-qr"');
    expect(computer).toContain('Scan this QR code with any UPI app on your phone to pay ₹700.');
    expect(computer).toContain('You can also copy this UPI ID and pay inside your app:');
    expect(computer).not.toContain('receipt-pay-button');
    expect(computer).not.toContain('href="upi:');
    for (const html of [phone, computer]) {
      for (const words of [
        '₹700 is still due on this plan', 'Is plan ka ₹700 abhi baaki hai', 'Copy UPI ID', 'UPI ID copy kijiye', 'This money goes to Iron Temple.', 'Yeh paisa Iron Temple ko jaata hai.',
        'Did you pay this ₹700 already? Do not pay again. Show your payment at the front desk, and they save it.',
        'Kya yeh ₹700 pehle hi pay kar diya hai? Dobara pay mat kijiye. Front desk par apna payment dikhaiye, woh ise save kar denge.',
      ]) expect(html).toContain(words);
      expect(html).not.toMatch(/I have paid/i);
      expect(html).not.toContain('We do not see your payment'); // one short text, not two (24 Dec 2026)
    }
  });

  it('a cancelled receipt says what to do next; a good one does not', () => {
    const html = page(served({ m: plan(), p: paid(100_000, { voided: true }) }, '2026-12-19'));
    expect(html).toContain("Ask your gym's front desk about this payment.");
    expect(html).toContain('Yeh receipt cancel ho gayi hai. Is payment ke baare mein apne gym ke front desk se poochhiye.');
    expect(page(DUE())).not.toContain('receipt-cancelled-next');
  });

  it('under the paper: print, who can see it and until when; the line for a shared computer only on a computer; none of it printed', () => {
    const [phone, computer] = [page(DUE()), page(DUE(), false)];
    for (const html of [phone, computer]) {
      expect(html).toContain('Print or save as PDF');
      expect(html).toContain('Anyone who has this link can see this receipt, so keep it private. The link works until 18 Mar 2027.');
      expect(html).toContain('Jiske paas yeh link hai, woh yeh receipt dekh sakta hai, isliye ise private rakhiye. Link 18 Mar 2027 tak chalega.');
      const [paper, under] = html.split('class="no-print');
      expect(paper).toContain('receipt-paper');
      expect(under).toContain('receipt-print');
      expect(html.split('class="no-print')).toHaveLength(2);
    }
    expect(computer).toContain('receipt-shared-computer');
    expect(phone).not.toContain('receipt-shared-computer');
    expect(page(DUE(), true, false)).not.toContain('receipt-print');
  });

  it('which device pays by a tap', () => {
    for (const ua of ['Mozilla/5.0 (Linux; Android 16; Pixel 9)', 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)', 'Mozilla/5.0 (iPad; CPU OS 12_0)', 'Mozilla/5.0 (iPod touch)']) expect(isPhone(ua, 5), ua).toBe(true);
    expect(isPhone('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe(true);
    expect(isPhone('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 0)).toBe(false);
    expect(isPhone('Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 10)).toBe(false);
  });
});

describe("F484 (b): the page's states", () => {
  it('the part after # in the address', () => {
    expect(ticketOf(`#${TICKET}`)).toEqual({ kind: 'ok', ticket: TICKET });
    for (const none of ['', '#']) expect(ticketOf(none)).toEqual({ kind: 'none' });
    for (const cut of [`#${TICKET.slice(1)}`, `#${TICKET}0`, `#${TICKET.toUpperCase()}`, `#${TICKET}\n`, '#x']) expect(ticketOf(cut), cut).toEqual({ kind: 'cut' });
  });

  it("the Worker's answers: only its own 404 ENDED says that the link does not work", () => {
    const receipt = DUE();
    expect(answerOf(200, { ok: true, receipt })).toEqual({ kind: 'receipt', receipt });
    expect(answerOf(404, { error: 'ENDED' })).toEqual({ kind: 'ended' });
    const others: [number, unknown][] = [[503, { error: 'NOT_READY' }], [503, { error: 'TRY_AGAIN' }], [500, null], [404, null], [404, { error: 'other' }], [200, { ok: true }], [200, null], [200, 'ok'], [503, { error: 'ENDED' }]];
    for (const [status, body] of others) expect(answerOf(status, body), JSON.stringify([status, body])).toEqual({ kind: 'offline' });
  });

  it('each state has its words, in English with Hinglish under it, and its next step', () => {
    const card = (kind: 'opening' | 'ended' | 'cut' | 'offline') => plainText(renderToStaticMarkup(createElement(StateCard, { kind, onRetry: () => {} })));
    const want = {
      opening: ['Opening your receipt…', 'Aapki receipt khul rahi hai…'],
      ended: [
        'This receipt link does not work', 'Yeh receipt link kaam nahi karta', "Receipt links work for 90 days. Ask your gym's front desk to send you a new one.",
        'Receipt link 90 din chalte hain. Apne gym ke front desk se naya link maangiye.',
      ],
      cut: [
        'Part of this receipt link is missing', 'Is receipt link ka kuch hissa chhoot gaya hai',
        'Go back to the WhatsApp message from your gym and tap the whole link. If the receipt still does not open, ask the front desk to send it again.',
        'Gym ke WhatsApp message par wapas jaakar poora link dabaiye. Receipt phir bhi na khule to front desk se dobara bhejne ko kahiye.',
      ],
      offline: [
        'We could not load your receipt', 'Aapki receipt load nahi ho paayi',
        "Make sure your phone or computer is connected to the internet, then tap “Try again”. If it still does not load, ask your gym's front desk.",
        'Dekhiye ki internet chal raha hai, phir “Try again” dabaiye. Phir bhi na khule to gym ke front desk se poochhiye.', 'Dobara try kijiye',
      ],
    };
    for (const kind of ['opening', 'ended', 'cut', 'offline'] as const) {
      for (const words of want[kind]) expect(card(kind), kind).toContain(words);
      expect(card(kind).includes('receipt-retry'), kind).toBe(kind === 'offline');
      if (kind !== 'opening') expect(card(kind)).toContain(`data-testid="receipt-state-${kind}"`);
    }
  });
});

describe('F484 (b): the printed page holds no secret', () => {
  /** A browser's address and its history entry, which a reload keeps. */
  function browser(url: string) {
    const at = new URL(url, 'https://app.mettleup.fit');
    const win = {
      location: at,
      history: {
        state: null as unknown,
        replaceState(state: unknown, _title: string, to?: string | URL | null): void {
          at.href = new URL(String(to), at).href;
          win.history.state = state;
        },
      },
    };
    return win;
  }

  it('gone from the address while it prints, known to the page all the time, and back after it', () => {
    const win = browser(`/r#${TICKET}`);
    const address = ticketAddress(win);
    address.hide();
    address.hide();
    expect(win.location.href).toBe('https://app.mettleup.fit/r');
    expect(ticketOf(address.hash())).toEqual({ kind: 'ok', ticket: TICKET });
    address.show();
    address.show();
    expect(win.location.href).toBe(`https://app.mettleup.fit/r#${TICKET}`);
    expect(win.history.state).toBeNull();
  });

  it('a browser that never says that printing ended: a reload still opens the same receipt', () => {
    const win = browser(`/r#${TICKET}`);
    ticketAddress(win).hide();
    const again = ticketAddress(win);
    expect(win.location.hash).toBe(`#${TICKET}`);
    expect(again.hash()).toBe(`#${TICKET}`);
  });

  it('another link opened in the same tab is the one that counts; an address with no secret stays as it is', () => {
    const win = browser(`/r#${TICKET}`);
    const address = ticketAddress(win);
    const other = `#${'f'.repeat(48)}`;
    win.location.hash = other;
    expect(address.hash()).toBe(other);
    address.hide();
    address.show();
    expect(win.location.hash).toBe(other);
    const empty = browser('/r');
    const none = ticketAddress(empty);
    none.hide();
    none.show();
    expect([empty.location.href, none.hash()]).toEqual(['https://app.mettleup.fit/r', '']);
  });

  it('knows the keys that print: Chrome can take the address before it says "beforeprint"', () => {
    const key = (k: string, more: Partial<KeyboardEvent> = {}) => isPrintKey({ key: k, ctrlKey: false, metaKey: false, altKey: false, ...more });
    for (const k of ['p', 'P']) {
      expect(key(k, { ctrlKey: true })).toBe(true);
      expect(key(k, { metaKey: true })).toBe(true);
      expect(key(k)).toBe(false);
      expect(key(k, { ctrlKey: true, altKey: true })).toBe(false);
    }
    expect(key('o', { ctrlKey: true })).toBe(false);
  });
});

const OK = { ok: true, ticket: TICKET, endsOn: '2027-03-18' };
const READY: LinkState = { kind: 'ready', link };
const look = (o: Partial<Extract<LinkEvent, { type: 'look' }>> = {}): LinkEvent => ({ type: 'look', server: true, waiting: false, kept: null, ...o });
const answer = (a: unknown): LinkEvent => ({ type: 'answer', answer: a });
const MAKING: LinkState = { kind: 'making' };

describe('F484 (c): the states of the button (design D11)', () => {
  it('none: no online gym, no internet, the database step is not live, or no link will come', () => {
    expect(nextLinkState(null, look({ server: false }))).toEqual({ kind: 'none' });
    // Also over a link that is there and a record that waits: "Saved" with no internet has no new line.
    expect(nextLinkState(READY, look({ server: false, waiting: true, kept: link }))).toEqual({ kind: 'none' });
    expect(nextLinkState(MAKING, { type: 'failed', error: { code: 'PGRST202', message: 'Could not find the function' } })).toEqual({ kind: 'none' });
    for (const error of ['TOO_MANY', 'NO_MEMBER']) expect(nextLinkState(MAKING, answer({ error })), error).toEqual({ kind: 'none' });
  });

  it('making: the first call runs; after 4 seconds the button sends the plain message', () => {
    expect(nextLinkState(null, look())).toEqual(MAKING);
    expect(nextLinkState(MAKING, look())).toEqual(MAKING);
    expect(nextLinkState(MAKING, { type: 'slow' })).toEqual({ kind: 'text' });
  });

  it('ready: a link came, also a late one; a kept one is used at once; the 4 seconds change nothing', () => {
    for (const s of [MAKING, { kind: 'text' } as const]) expect(nextLinkState(s, answer(OK))).toEqual(READY);
    expect(nextLinkState(null, look({ kept: link }))).toEqual(READY);
    expect(nextLinkState(READY, { type: 'slow' })).toEqual(READY);
  });

  it('text: an error, a record that still waits, or an answer nobody knows', () => {
    expect(nextLinkState(MAKING, { type: 'failed', error: new Error('timed out') })).toEqual({ kind: 'text' });
    expect(nextLinkState(null, look({ waiting: true }))).toEqual({ kind: 'text' });
    // A number changed here that is not sent yet: a link made earlier for that number may not open.
    expect(nextLinkState(READY, look({ waiting: true, kept: link }))).toEqual({ kind: 'text' });
    const odd = [{ error: 'NOT_SAVED' }, { error: 'SOMETHING_NEW' }, {}, null, 'ok', { ok: true }, { ...OK, ticket: 'short' }, { ...OK, ticket: `${TICKET}\n` }, { ...OK, endsOn: 'soon' }, { ...OK, ok: 'yes' }];
    for (const a of odd) expect(nextLinkState(MAKING, answer(a)), JSON.stringify(a)).toEqual({ kind: 'text' });
  });

  it('gone: another desk cancelled the receipt; moved: the number on this screen is an old one; both stay', () => {
    expect(nextLinkState(MAKING, answer({ error: 'CANCELLED' }))).toEqual({ kind: 'gone' });
    expect(nextLinkState(MAKING, answer({ error: 'PHONE_CHANGED' }))).toEqual({ kind: 'moved' });
    for (const kind of ['gone', 'moved', 'none'] as const) {
      expect(nextLinkState({ kind }, { type: 'slow' })).toEqual({ kind });
      expect(nextLinkState({ kind }, look())).toEqual({ kind });
    }
    // Neither a dropped internet nor a waiting record may bring the button back over them: it would send the plain message
    // to the old number, or a cancelled receipt.
    for (const kind of ['gone', 'moved'] as const) {
      expect(nextLinkState({ kind }, look({ waiting: true, kept: link }))).toEqual({ kind });
      expect(nextLinkState({ kind }, look({ server: false }))).toEqual({ kind });
    }
  });
});

describe('F484 (c): when the desk asks for the link', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  /** Follows one receipt; `answers` in order (an Error is thrown), then never an answer again. */
  function desk(answers: unknown[]) {
    const seen: string[] = [];
    let state: LinkState = MAKING;
    const ask = vi.fn(async () => {
      if (!answers.length) return new Promise(() => {});
      const a = answers.shift();
      if (a instanceof Error) throw a;
      return a;
    });
    const moved = vi.fn();
    const stop = followLink({ ask, moved, put: (e) => void seen.push((state = nextLinkState(state, e)).kind) });
    return { ask, moved, stop, seen, state: () => state };
  }

  it('no answer: plain text after 4 seconds, not before', async () => {
    const d = desk([]);
    await vi.advanceTimersByTimeAsync(3_900);
    expect(d.seen).toEqual([]);
    await vi.advanceTimersByTimeAsync(100);
    expect(d.state()).toEqual({ kind: 'text' });
  });

  it('an error: asks again every 15 seconds, 4 times at most', async () => {
    const d = desk(Array.from({ length: 9 }, () => new Error('no answer')));
    await vi.advanceTimersByTimeAsync(0);
    expect(d.state()).toEqual({ kind: 'text' });
    await vi.advanceTimersByTimeAsync(14_900);
    expect(d.ask).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(d.ask).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(d.ask).toHaveBeenCalledTimes(5);
  });

  it('a link on the second ask is used, and nothing is asked after it', async () => {
    const d = desk([{ error: 'NOT_SAVED' }, OK, OK]);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(d.state()).toEqual(READY);
    expect(d.ask).toHaveBeenCalledTimes(2);
  });

  it('a changed number: the store is refreshed once and the old number is never asked for again; cancelled: the store is refreshed too, and no more asking', async () => {
    const d = desk([{ error: 'PHONE_CHANGED' }, OK]);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(d.state()).toEqual({ kind: 'moved' });
    expect([d.moved.mock.calls.length, d.ask.mock.calls.length]).toEqual([1, 1]);
    const c = desk([{ error: 'CANCELLED' }, OK]);
    await vi.advanceTimersByTimeAsync(300_000);
    expect([c.state().kind, c.moved.mock.calls.length, c.ask.mock.calls.length]).toEqual(['gone', 1, 1]);
  });

  it('the desk leaves the screen: a late answer changes nothing and nothing is asked again', async () => {
    const d = desk([new Error('no answer'), OK]);
    d.stop();
    await vi.advanceTimersByTimeAsync(300_000);
    expect(d.seen).toEqual([]);
    expect(d.ask).toHaveBeenCalledTimes(1);
  });

  it('opening the same receipt twice makes one link, also while the first call still runs; another number makes its own', async () => {
    const make = vi.fn(async () => OK);
    await Promise.all([askOnce('g1:p1:+919000117701', make), askOnce('g1:p1:+919000117701', make)]);
    expect(make).toHaveBeenCalledTimes(1);
    expect(keptLink('g1:p1:+919000117701', '2026-12-19')).toEqual(link);
    expect(keptLink('g1:p1:+919000117701', '2027-03-18')).toEqual(link);
    expect(keptLink('g1:p1:+919000117701', '2027-03-19')).toBeNull();
    expect(keptLink('g1:p1:+919000117702', '2026-12-19')).toBeNull();
    // A refusal is not kept.
    await askOnce('g1:p2:+919000117701', async () => ({ error: 'NOT_SAVED' }));
    expect(keptLink('g1:p2:+919000117701', '2026-12-19')).toBeNull();
    await askOnce('g1:p2:+919000117701', make);
    expect(make).toHaveBeenCalledTimes(2);
  });
});

describe('F484 (c): what the desk sees in each state', () => {
  /** The button of Sita's receipt in one state, as HTML. */
  function drawn(state: LinkState, o: Partial<ReceiptSendProps> = {}): string {
    hook.state = state;
    const props: ReceiptSendProps = {
      paymentId: 'p1', memberId: 'm1', membershipId: 'ms1', memberName: 'Sita Devi', phone: '+91 90001 17701', label: 'Send on WhatsApp',
      look: 'main', text: 'the plain message', linkText: (l) => `short, ${l.url}`, ...o,
    };
    return renderToStaticMarkup(createElement(ReceiptSend, props));
  }
  const PLAIN = `href="${whatsAppHref('the plain message', '+919000117701')}"`;
  const note = (html: string) => />([^<]*)<\/p>/.exec(html)?.[1]?.replaceAll('&#x27;', "'").replaceAll('&quot;', '"') ?? null;

  it('none: the button and the message of today, and no new line', () => {
    const html = drawn({ kind: 'none' }, { testId: 'r978-joined-whatsapp', look: 'saved' });
    expect(html).toContain(PLAIN);
    expect(html).toContain('data-testid="r978-joined-whatsapp"');
    expect(note(html)).toBeNull();
  });

  it('making: a grey button that cannot be tapped, with no address and never the id of the real one', () => {
    for (const how of ['main', 'saved', 'link'] as const) {
      const html = drawn({ kind: 'making' }, { testId: 'r978-joined-whatsapp', look: how });
      expect(html).toMatch(/^<button type="button" disabled="" data-testid="f484-making"[^>]*>Making the receipt link…<\/button>$/);
    }
  });

  it('ready: the short message to the number of this screen, and who can open the link; text: the plain one', () => {
    const ready = drawn(READY);
    expect(ready).toContain(`href="${whatsAppHref(`short, ${link.url}`, '+919000117701')}"`);
    expect(ready).toContain('class="no-print" data-testid="f484-send-note"');
    expect(note(ready)).toContain('This sends Sita a short message');
    expect(ready).not.toContain('plain');
    const late = drawn({ kind: 'text' });
    expect(late).toContain(PLAIN);
    expect(note(late)).toBe(RECEIPT_SEND_WORDS.text);
  });

  it('gone: only the line that says why, as an alert; moved: only its line; no usable number: nothing', () => {
    const over = drawn({ kind: 'gone' });
    expect(over).not.toMatch(/<a|<button/);
    expect(over).toContain('role="alert"');
    expect(note(over)).toBe(RECEIPT_SEND_WORDS.gone);
    const html = drawn({ kind: 'moved' });
    expect(html).not.toContain('<a');
    expect(html).not.toContain('<button');
    expect(note(html)).toContain('and then "Send on WhatsApp" comes back.');
    for (const phone of [null, '', '12345']) for (const s of [READY, { kind: 'moved' } as const]) expect(drawn(s, { phone }), String(phone)).toBe('');
  });

  it('the number that is asked for is the number in the WhatsApp address', () => {
    hook.asked = [];
    expect(drawn(READY, { phone: '+919000117702' })).toContain('https://wa.me/919000117702?');
    expect(hook.asked).toEqual([{ paymentId: 'p1', memberId: 'm1', membershipId: 'ms1', phone: '+919000117702' }]);
  });

  it('R-1207: nothing while the save of this payment is not confirmed', () => {
    hook.desk = { unconfirmedIds: ['p1'] };
    try {
      expect(drawn(READY)).toBe('');
      hook.desk = { unconfirmedIds: ['p2'] };
      expect(drawn(READY)).toContain('<a');
    } finally {
      hook.desk = null;
    }
  });
});

describe("F484 (d): the desk's lines", () => {
  /** The line as the desk reads it. */
  const reads = (lang: 'en' | 'hinglish', state: LinkState, name: string, label: string) => {
    const l = sendLine(state, name, label);
    return l && translate(lang, l.words, l.values);
  };

  it('the words of design D11', () => {
    expect(RECEIPT_SEND_WORDS).toEqual({
      making: 'Making the receipt link…',
      ready: 'This sends {name} a short message with a link to the full receipt. Anyone with the link can open it, without signing in, until {day}.',
      readyNoName: 'This sends the member a short message with a link to the full receipt. Anyone with the link can open it, without signing in, until {day}.',
      text: 'The receipt link is not ready yet. Wait a few seconds for it, or tap the button now to send the receipt as plain text.',
      moved: 'This member\'s mobile number was just changed. The new number shows here in a few seconds, and then "{label}" comes back.',
      gone: 'This receipt was just cancelled at another desk. Do not give it to the member.',
      offline: 'There is no internet. “{label}” comes back when you are connected.',
    });
    expect(reads('en', READY, 'Sita Devi', 'Send on WhatsApp')).toBe(
      'This sends Sita a short message with a link to the full receipt. Anyone with the link can open it, without signing in, until 18 Mar 2027.',
    );
    for (const kind of ['none', 'making'] as const) expect(reads('en', { kind }, 'Sita Devi', 'Send on WhatsApp'), kind).toBeNull();
  });

  it('a member with no name to greet (none typed, or only "Mr"): "the member", never an empty gap', () => {
    for (const name of ['', '  ', 'Mr']) {
      expect(reads('en', READY, name, 'Send on WhatsApp')).toMatch(/^This sends the member a short message with a link /);
      expect(reads('hinglish', READY, name, 'Send on WhatsApp')).toMatch(/^Member ko ek chhota message jaayega .* 18 Mar 2027 tak /);
    }
  });

  it('the line for a changed number names the button by the label it has on that screen', () => {
    const moved: LinkState = { kind: 'moved' };
    for (const label of ['Send on WhatsApp', 'Send receipt on WhatsApp']) {
      expect(reads('en', moved, 'Sita Devi', label)).toBe(
        `This member's mobile number was just changed. The new number shows here in a few seconds, and then "${label}" comes back.`,
      );
    }
    expect(reads('hinglish', moved, 'Sita Devi', 'Receipt WhatsApp par bhejiye')).toBe(
      'Is member ka mobile number abhi badla gaya hai. Naya number kuch second mein yahan dikhega, phir "Receipt WhatsApp par bhejiye" button wapas aa jaayega.',
    );
  });

  it('each one has its Hinglish, with the same values in it', () => {
    const values = (line: string) => (line.match(/\{\w+\}/g) ?? []).sort();
    expect(Object.values(RECEIPT_SEND_WORDS).map((en) => HINGLISH[en])).toEqual([
      'Receipt ka link ban raha hai…',
      '{name} ko ek chhota message jaayega jismein poori receipt ka link hai. Link se koi bhi {day} tak bina sign in receipt khol sakta hai.',
      'Member ko ek chhota message jaayega jismein poori receipt ka link hai. Link se koi bhi {day} tak bina sign in receipt khol sakta hai.',
      'Receipt ka link abhi taiyaar nahi hai. Kuch second rukiye, ya abhi button dabaiye aur receipt text mein jaayegi.',
      'Is member ka mobile number abhi badla gaya hai. Naya number kuch second mein yahan dikhega, phir "{label}" button wapas aa jaayega.',
      'Yeh receipt abhi doosre desk par cancel hui hai. Ise member ko mat dijiye.',
      'Internet nahi hai. Internet aane par “{label}” button wapas aa jaayega.',
    ]);
    for (const en of Object.values(RECEIPT_SEND_WORDS)) expect(values(HINGLISH[en] ?? ''), en).toEqual(values(en));
  });
});
