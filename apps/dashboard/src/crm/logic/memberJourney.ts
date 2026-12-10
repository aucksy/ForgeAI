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
import type { Gender, Member, MemberDraft } from '../types';
import type { DateISO } from './dates';
import { emptyMemberForm, splitE164, type MemberFormDraft } from './members';
import { formatINR } from './money';
import { receiptMessage, type GymWords } from './whatsapp';

/**
 * Step 3's boxes as the form opens: empty when added by hand, or filled with what the person already gave (a request
 * from the app or the join page, an enquiry, an app member). The only difference between the ways in. PURE.
 */
export function journeyForm(initial: { fullName?: string; phone?: string; gender?: Gender } | null | undefined, today: DateISO): MemberFormDraft {
  const blank = emptyMemberForm(today);
  if (!initial) return blank;
  const phone = initial.phone ? splitE164(initial.phone) : null;
  return {
    ...blank,
    fullName: initial.fullName ?? '',
    gender: initial.gender ?? blank.gender,
    dialCode: phone?.dialCode ?? blank.dialCode,
    phone: phone?.national ?? '',
  };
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
  constructor(member: Member, reason: unknown) {
    super(reason instanceof Error ? reason.message : 'The plan was not saved.');
    this.name = 'JourneyPlanError';
    this.member = member;
    this.reason = reason;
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
    throw new JourneyPlanError(member, e);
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
}

/**
 * Steps 5 and 6, the same for every way in: what the member page says after the save, the receipt to open, and the
 * one message to the member (the receipt on WhatsApp, the same text as the Receipt screen's; nothing is sent unless
 * the desk taps it). PURE.
 */
export function journeyDone(result: Pick<JourneyResult, 'member' | 'sold'>, gym: GymWords, stillDueP?: number): JourneyDone {
  const name = result.member.fullName;
  const sold = result.sold;
  if (!sold) return { lines: [{ key: 'noPlan', values: { name } }], paymentId: null, message: null };
  // What they still owe: the member page passes its own total (a linked member may owe for an older plan too).
  const dueP = stillDueP ?? Math.max(0, sold.membership.priceP + sold.membership.joiningFeeP - (sold.payment?.amountP ?? 0));
  const lines: JourneyDone['lines'] = [{ key: 'member', values: { name } }];
  const p = sold.payment;
  if (p) lines.push({ key: 'receipt', values: { no: p.receiptNo, amount: formatINR(p.amountP) } });
  if (dueP > 0) lines.push({ key: 'due', values: { amount: formatINR(dueP) } });
  return {
    lines,
    paymentId: p?.id ?? null,
    message: p ? receiptMessage(p, name, gym, dueP) : null,
  };
}
