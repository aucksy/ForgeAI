/**
 * R-978 slice 1, ask A (owner, 10 Dec 2026: "the same journey, not just the same form"). Every way a new person joins
 * goes through the SAME steps, in the same order:
 *   1 number check, 2 same-number ask ("Is this the same person?"), 3 member details, 4 Payment (with Discount),
 *   5 the receipt, 6 the same message to the member.
 * By hand: Members > + Add member, Enquiries > Add as member, Joined in the app > Add to list. From a notification:
 * Today / the bell / Enquiries > a "Joined online" request (paid online, or paying at the desk). The only difference
 * allowed: what the person already gave is filled in, and money they paid online is locked in Payment.
 *
 * This file is the ONE save both use (saveMemberJourney) and the ONE "done" step (journeyDone). The form
 * (ui/forms/MemberFormSheet.tsx) calls it for a person added by hand and for a request paying at the desk; Approve on
 * a request paid online (ui/JoinedOnlineCard.tsx approveJoin) calls the same function between its server checks.
 */

import type { SellMembershipInput, SellMembershipResult } from '../data/adapter';
import type { Gender, Member, MemberDraft, Membership, Payment, PaymentMethod } from '../types';
import { batchKey } from './batches';
import { formatDayShort, isValidDateISO, type DateISO } from './dates';
import { firstName } from './decline';
import { LATE_SAVE_WORDS } from './deskAsk';
import { emptyMemberForm, splitE164, type MemberFields, type MemberFormDraft } from './members';
import { formatINR } from './money';
import { hasRealName } from './oneForm';
import { passCompanyOf, samePass } from './passMembers';
import { receiptLinkMessage, receiptMessage, type GymWords, type ReceiptLink } from './whatsapp';

/**
 * Step 3's boxes as the form opens: empty when added by hand, or filled with what the person already gave (a request
 * from the app or the join page, an enquiry, an app member). The only difference between the ways in. R-1189: the
 * server's "App member" (their app sent no name) is no name: the box is empty, so Next asks for the real one. PURE.
 */
export function journeyForm(initial: { fullName?: string; phone?: string; gender?: Gender } | null | undefined, today: DateISO): MemberFormDraft {
  const blank = emptyMemberForm(today);
  if (!initial) return blank;
  const phone = initial.phone ? splitE164(initial.phone) : null;
  return {
    ...blank,
    fullName: hasRealName(initial.fullName) ? (initial.fullName ?? '') : '',
    gender: initial.gender ?? blank.gender,
    dialCode: phone?.dialCode ?? blank.dialCode,
    phone: phone?.national ?? '',
  };
}

/**
 * R-1207 line 3: the details the desk typed for a person who was on the list before. Nothing that is saved is emptied,
 * and the old notes stay. Never the name, the number, the joining date or the pass. `atOpen`: the form as it opened (a
 * request fills in the gender by itself; that one is used only when none is saved). PURE.
 */
export function linkedDetails(saved: Member, value: MemberFields, atOpen: Pick<MemberFormDraft, 'gender'>): Partial<MemberDraft> {
  const out: Partial<MemberDraft> = {};
  for (const k of ['email', 'dateOfBirth', 'address', 'emergencyName', 'emergencyPhone'] as const) {
    if (value[k] !== null && value[k] !== (saved[k] ?? null)) out[k] = value[k];
  }
  const picked = value.gender !== null && value.gender !== atOpen.gender;
  if (value.gender !== null && value.gender !== (saved.gender ?? null) && (picked || !saved.gender)) out.gender = value.gender;
  if (value.batch && batchKey(value.batch) !== batchKey(saved.batch)) out.batch = value.batch;
  // Whole lines: "Knee pain" is new next to "Knee pain since 2024"; the same note twice is not.
  if (value.notes !== null && !`\n${saved.notes ?? ''}\n`.includes(`\n${value.notes}\n`)) out.notes = saved.notes ? `${saved.notes}\n${value.notes}` : value.notes;
  return out;
}

/**
 * R-1207 line 3: which of the three things this form does not save on a person who was on the list did the desk change
 * (the joining date, the pass, "Can train at every branch")? In this order; none = an empty list. PURE.
 */
export function detailsLeftOut(
  saved: Member,
  now: { joinedOn: string; joinedOnAtOpen: string; passCompany: string | null; allBranches: boolean },
): ('joinedOn' | 'passCompany' | 'allBranches')[] {
  const out: ('joinedOn' | 'passCompany' | 'allBranches')[] = [];
  if (now.joinedOn !== now.joinedOnAtOpen && now.joinedOn !== saved.joinedOn) out.push('joinedOn');
  if (now.passCompany !== null && !samePass(now.passCompany, passCompanyOf(saved))) out.push('passCompany');
  if (now.allBranches && saved.allBranches !== true) out.push('allBranches');
  return out;
}

/**
 * R-1207 line 3: sends the details, at most three times. After a slow save the store may only have sent the earlier one
 * (LATE_SAVE_WORDS), so the first failure always gets a second try. The same details sent twice change nothing.
 */
export async function saveDetails(send: () => Promise<unknown>): Promise<boolean> {
  for (let n = 1; ; n += 1) {
    try {
      await send();
      return true;
    } catch (e) {
      if (n === 1 || (n === 2 && e instanceof Error && e.message === LATE_SAVE_WORDS)) continue;
      console.warn('[ForgeErr] one member form: the details were not saved', e);
      return false;
    }
  }
}

export interface JourneyDeps {
  createMember: (draft: MemberDraft) => Promise<Member>;
  setMemberArchived: (id: string, archived: boolean) => Promise<unknown>;
  sellMembership: (input: SellMembershipInput) => Promise<SellMembershipResult>;
}

export interface JourneyInput {
  /** Step 3: the person, as validated by the form (the same boxes for both ways in). */
  person: MemberDraft;
  /** Step 2: "Same person" picked (or the member an earlier press already saved): no second member is made. */
  linked: Member | null;
  /** Step 4: the plan and the money; null = "No plan now". The member id is filled in here. */
  sale: Omit<SellMembershipInput, 'memberId'> | null;
}

export interface JourneyResult {
  member: Member;
  /** True when this save made the member (false: linked to someone already on the list). */
  created: boolean;
  /** The plan sold and its receipt; null when no plan was sold. */
  sold: SellMembershipResult | null;
}

/** The member is saved but the plan is not: the next press sells to `member` (never a second member). */
export class JourneyPlanError extends Error {
  readonly member: Member;
  readonly reason: unknown;
  /** F593: this press made the member. Their photo is not saved yet: the press that sells the plan saves it. */
  readonly created: boolean;
  constructor(member: Member, reason: unknown, created = false) {
    super(reason instanceof Error ? reason.message : 'The plan was not saved.');
    this.name = 'JourneyPlanError';
    this.member = member;
    this.reason = reason;
    this.created = created;
  }
}

/**
 * Steps 3 and 4 saved, the same way for every way in: the linked member (brought back if archived) or a new member
 * from `person`, then the plan and its receipt. Throws whatever createMember throws (a number already taken), or
 * JourneyPlanError when the member saved and the plan did not.
 */
export async function saveMemberJourney(deps: JourneyDeps, input: JourneyInput): Promise<JourneyResult> {
  let member = input.linked;
  let created = false;
  if (member?.archived) {
    await deps.setMemberArchived(member.id, false);
    member = { ...member, archived: false };
  }
  if (!member) {
    member = await deps.createMember({ ...input.person, archived: false });
    created = true;
  }
  if (!input.sale) return { member, created, sold: null };
  try {
    const sold = await deps.sellMembership({ ...input.sale, memberId: member.id });
    return { member, created, sold };
  } catch (e) {
    throw new JourneyPlanError(member, e, created);
  }
}

/** The sale as the journey takes it (the member id is filled in by saveMemberJourney). PURE. */
export function journeySale(input: SellMembershipInput): Omit<SellMembershipInput, 'memberId'> {
  const { memberId, ...rest } = input;
  void memberId;
  return rest;
}

/** Steps 5 and 6: the line on the member's page after saving, and its buttons. member-words */
export const JOURNEY_WORDS = {
  member: '{name} is a member now.',
  receipt: 'Receipt {no}, {amount}.',
  due: '{amount} is still due.',
  noPlan: '{name} is on your list. No plan yet: sell one from this page.',
  openReceipt: 'Open receipt',
  sendReceipt: 'Send receipt on WhatsApp',
} as const;

export interface JourneyDone {
  /** Which line to show (JOURNEY_WORDS key) and its values. */
  lines: { key: keyof typeof JOURNEY_WORDS; values: Record<string, string> }[];
  /** The receipt to open, when money was taken. */
  paymentId: string | null;
  /** Step 6: the message the member gets on WhatsApp if the desk taps Send (the receipt). Null: nothing to send. */
  message: string | null;
  /** F484: the short message with the private link, once the gym server gave one. Null when `message` is null. */
  linkMessage: ((link: ReceiptLink) => string) | null;
}

/**
 * The sale as it stands NOW. The note stays on the member's page while the desk works there: a plan or a receipt cancelled
 * in the meantime must not be asked for or confirmed. Not in the snapshot yet: as it was saved. PURE.
 */
export function saleNow(sold: JourneyResult['sold'], memberships: readonly Membership[], payments: readonly Payment[]): JourneyResult['sold'] {
  if (!sold) return sold;
  const pay = sold.payment ? payments.find((p) => p.id === sold.payment!.id) ?? sold.payment : null;
  return { ...sold, membership: memberships.find((m) => m.id === sold.membership.id) ?? sold.membership, payment: pay?.voided ? null : pay };
}

/**
 * Steps 5 and 6, the same for every way in: what the member page says after the save, the receipt to open, and the
 * one message to the member (the receipt on WhatsApp, the same text as the Receipt screen's; nothing is sent unless
 * the desk taps it). `memberPayments`: the member's payments, for what is still due on this plan (F455). PURE.
 */
export function journeyDone(result: Pick<JourneyResult, 'member' | 'sold'>, gym: GymWords, stillDueP?: number, memberPayments?: readonly Payment[]): JourneyDone {
  const name = result.member.fullName;
  const sold = result.sold;
  if (!sold) return { lines: [{ key: 'noPlan', values: { name } }], paymentId: null, message: null, linkMessage: null };
  // What they still owe: the member page passes its own total (a linked member may owe for an older plan too).
  const dueP = stillDueP ?? Math.max(0, sold.membership.priceP + sold.membership.joiningFeeP - (sold.payment?.amountP ?? 0));
  const lines: JourneyDone['lines'] = [{ key: 'member', values: { name } }];
  const p = sold.payment;
  if (p) lines.push({ key: 'receipt', values: { no: p.receiptNo, amount: formatINR(p.amountP) } });
  if (dueP > 0) lines.push({ key: 'due', values: { amount: formatINR(dueP) } });
  const extra = { membership: sold.membership, memberPayments: memberPayments ?? (p ? [p] : []) };
  return {
    lines,
    paymentId: p?.id ?? null,
    message: p ? receiptMessage(p, name, gym, dueP, extra) : null,
    linkMessage: p ? (link) => receiptLinkMessage(p, name, gym, dueP, extra, link) : null,
  };
}

/**
 * R-995 item 1 (owner's pick, 11 Dec board "doneScreen"): after a save that sold a plan (add, request, renew, sell),
 * a "Saved" screen comes first: who, the big amount, then "Send receipt on WhatsApp", "Open {name}’s page", "Open
 * receipt". `{name}` is the first name. member-words
 */
export const SAVED_WORDS = {
  screen: 'Saved',
  member: '{name} is a member now',
  back: '{name} is back',
  renewed: '{name}’s plan is renewed',
  sold: '{name}’s new plan is saved',
  received: 'received, {way}',
  receivedPlain: 'received',
  paidOnline: 'paid online',
  toPay: 'to pay by {day}',
  stillDue: 'still due',
  duePill: '{amount} due by {day}',
  duePillNoDay: '{amount} still due',
  sendReceipt: 'Send receipt on WhatsApp',
  openPage: 'Open {name}’s page',
  openReceipt: 'Open receipt',
  again: 'Add another member',
} as const;

export type SavedKind = 'member' | 'back' | 'renewed' | 'sold';
export interface SavedLine {
  key: keyof typeof SAVED_WORDS;
  values: Record<string, string>;
}
export interface SavedView {
  title: SavedLine;
  /** The big amount: money received, or (nothing paid) the money to pay. null: nothing to show. */
  amount: string | null;
  /** due = nothing received yet, the big amount is what they owe (drawn in the warning colour). */
  tone: 'paid' | 'due';
  amountLine: SavedLine | null;
  /** Part paid: the pill "₹2,000 due by 20 Oct". */
  duePill: SavedLine | null;
  openPage: SavedLine;
  /** A payment was saved: "Send receipt on WhatsApp" and "Open receipt" can show. */
  receipt: boolean;
}

/** The way, as the Saved screen says it after "received, " (the board: "received, UPI"). */
const SAVED_WAY: Record<PaymentMethod, string | null> = { cash: 'cash', upi: 'UPI', card: 'card', bank: 'bank transfer', other: null };

/** R-995 item 1: the Saved screen's words and rules, the same for every way in. PURE. */
export function savedView(o: {
  kind: SavedKind;
  name: string;
  receivedP: number;
  method: PaymentMethod | null;
  /** Paid online (a request paid in the app or on the web page). */
  online: boolean;
  /** Money left to pay after this save. */
  dueP: number;
  dueOn: DateISO | null;
  /** A payment row was saved (the receipt exists). */
  hasPayment: boolean;
}): SavedView {
  const name = firstName(o.name);
  const got = Math.max(0, o.receivedP);
  const due = Math.max(0, o.dueP);
  const day = o.dueOn && isValidDateISO(o.dueOn) ? formatDayShort(o.dueOn) : null;
  let amount: string | null = null;
  let tone: SavedView['tone'] = 'paid';
  let amountLine: SavedLine | null = null;
  if (got > 0) {
    amount = formatINR(got);
    const way = o.method ? SAVED_WAY[o.method] : null;
    amountLine = o.online ? { key: 'paidOnline', values: {} } : way ? { key: 'received', values: { way } } : { key: 'receivedPlain', values: {} };
  } else if (due > 0) {
    amount = formatINR(due);
    tone = 'due';
    amountLine = day ? { key: 'toPay', values: { day } } : { key: 'stillDue', values: {} };
  }
  const duePill: SavedLine | null =
    got > 0 && due > 0 ? (day ? { key: 'duePill', values: { amount: formatINR(due), day } } : { key: 'duePillNoDay', values: { amount: formatINR(due) } }) : null;
  return {
    title: { key: o.kind, values: { name } },
    amount,
    tone,
    amountLine,
    duePill,
    openPage: { key: 'openPage', values: { name } },
    receipt: o.hasPayment,
  };
}
