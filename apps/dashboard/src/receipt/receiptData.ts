/**
 * F484 (openspec/changes/receipt-link-on-whatsapp, design D8 and D9): what the member's receipt page works out. The gym
 * server's answer (receipt_link_open, supabase 0177) becomes the inputs of the panel's own `buildReceiptDoc()`, so the
 * paper here can never say something else than the desk's paper. PURE.
 */
import type { LogoBrand } from '../crm/brand/headerLogo';
import { buildReceiptDoc, type ReceiptDoc } from '../crm/logic/receiptDoc';
import { upiBalanceNote, upiPayLink, validUpiId } from '../crm/logic/upiPay';
import type { DateISO, Member, Membership, Paise, Payment, PaymentMethod } from '../crm/types';

/** The answer of the gym server: only these fields ever leave it (design D3). */
export interface LinkReceipt {
  /** Today in India. */
  today: DateISO;
  /** The last day the link opens. */
  endsOn: DateISO;
  /** What counts on this plan from its other receipts. */
  otherPaidP: Paise;
  gym: LogoBrand & {
    name: string;
    address: string | null;
    phone: string | null;
    /** Only for a payment that never recorded the gym's GST number. */
    gstin?: string | null;
    /** Only while money is due on this plan. */
    upiId?: string | null;
  };
  member: { fullName: string; phone: string };
  payment: {
    receiptNo: string;
    amountP: Paise;
    method: PaymentMethod;
    paidOn: DateISO;
    reference: string | null;
    note: string | null;
    voided: boolean;
    collectedByName: string | null;
    gstinAtSale?: string | null;
  };
  plan: {
    planName: string;
    priceP: Paise;
    joiningFeeP: Paise;
    listPriceP: Paise;
    startsOn: DateISO;
    endsOn: DateISO;
    cancelled: boolean;
    ptSessions: number | null;
    trainer: string | null;
    dueOn: DateISO | null;
    extensionLines: string[];
  } | null;
}

export type LinkTicket = { kind: 'ok'; ticket: string } | { kind: 'cut' } | { kind: 'none' };

/** The secret after # in the address. cut: something is there, but not a whole one. PURE. */
export function ticketOf(hash: string): LinkTicket {
  const ticket = hash.replace(/^#/, '');
  if (!ticket) return { kind: 'none' };
  return /^[0-9a-f]{48}$/.test(ticket) ? { kind: 'ok', ticket } : { kind: 'cut' };
}

export type LinkAnswer = { kind: 'receipt'; receipt: LinkReceipt } | { kind: 'ended' } | { kind: 'offline' };

/**
 * What the Worker's answer means. Only its own "ENDED" says that the link does not work: any other fault may pass, so the
 * page then offers "Try again". PURE.
 */
export function answerOf(status: number, body: unknown): LinkAnswer {
  const b = body as { ok?: unknown; receipt?: LinkReceipt; error?: unknown } | null;
  if (status === 200 && b?.ok === true && b.receipt) return { kind: 'receipt', receipt: b.receipt };
  return { kind: status === 404 && b?.error === 'ENDED' ? 'ended' : 'offline' };
}

/** The panel's paper for this answer. The ids are made up: the answer holds none. PURE. */
export function docFromLink(r: LinkReceipt): ReceiptDoc {
  const row = { gymId: 'gym', createdAt: 0, updatedAt: 0 };
  const member: Member = {
    ...row, id: 'member', fullName: r.member.fullName, phone: r.member.phone, email: null, gender: null, dateOfBirth: null, address: null,
    emergencyName: null, emergencyPhone: null, joinedOn: r.payment.paidOn, photoUri: null, notes: null, archived: false, appUserId: null,
  };
  const membership: Membership | null = r.plan && {
    ...row, id: 'plan', memberId: 'member', planId: '', planName: r.plan.planName, priceP: r.plan.priceP, joiningFeeP: r.plan.joiningFeeP,
    listPriceP: r.plan.listPriceP, startsOn: r.plan.startsOn, endsOn: r.plan.endsOn, cancelled: r.plan.cancelled,
    notes: r.plan.extensionLines.join('\n'), soldBy: null, ptSessions: r.plan.ptSessions, trainer: r.plan.trainer, dueOn: r.plan.dueOn,
  };
  const payment: Payment = {
    ...row, id: 'payment', memberId: 'member', membershipId: membership ? 'plan' : null, amountP: r.payment.amountP, method: r.payment.method,
    paidOn: r.payment.paidOn, receiptNo: r.payment.receiptNo, reference: r.payment.reference, note: r.payment.note, voided: r.payment.voided,
    voidReason: null, collectedBy: null, collectedByName: r.payment.collectedByName,
    // Undefined when the payment never recorded one: the paper then takes the gym's number of today.
    gstinAtSale: r.payment.gstinAtSale,
  };
  // The plan's other receipts, as one payment.
  const others: Payment = { ...payment, id: 'others', amountP: r.otherPaidP, voided: false };
  return buildReceiptDoc({
    gym: { gymId: 'gym', name: r.gym.name, joinCode: '', phone: r.gym.phone, address: r.gym.address, gstin: r.gym.gstin ?? null, createdAt: 0 },
    payment,
    member,
    membership,
    memberPayments: r.otherPaidP > 0 ? [payment, others] : [payment],
    today: r.today,
  });
}

export interface PayPart {
  amountP: Paise;
  upiId: string;
  /** Who gets the money: the gym. */
  payee: string;
  /** upi://pay with the amount and the note filled in: the phone's button, and what the QR code holds. */
  link: string;
}

/** What is due on THIS plan now and how to pay it, or null when there is nothing to pay here. PURE. */
export function payPart(r: LinkReceipt, doc: ReceiptDoc): PayPart | null {
  const upiId = validUpiId(r.gym.upiId);
  const amountP = doc.balanceP ?? 0;
  if (!upiId || !doc.plan || doc.plan.cancelled || doc.voided || amountP <= 0) return null;
  return { amountP, upiId, payee: doc.gymName, link: upiPayLink({ upiId, payee: doc.gymName, amountP, note: upiBalanceNote(doc.receiptNo) }) };
}

/** A phone or a tablet, where a upi:// button can open an app. An iPad says that it is a Mac, but it has touch. PURE. */
export function isPhone(ua: string, touchPoints: number): boolean {
  return /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
}
