/**
 * R-978 (admin onboarding v2, slice 1; the owner approved prototype v2 on 10 Dec 2026: "Yes, all 3"): the ONE member
 * form. Every place a new person is added opens it: Today's "Joined online" (a request from the app or the "Become a
 * member" page), Enquiries -> Add as member, Members -> + Add member, and "Add to list" for an app member. Person,
 * Plan, Payment, then More details. The Plan and Payment part is the same component as Sell membership.
 *
 * PURE rules the screen (ui/forms/MemberSheet.tsx) reads: its title, the main button's words, which UPI ID a payment
 * went to, and what to ask when the number is already on the list.
 */

import { t } from '../lang/lang';
import type { Member, PaymentMethod } from '../types';
import { validUpiId } from './upiPay';

/** request = sent from the app or the web page (Decline shows); enquiry = typed at the desk; add = Members. */
export type FormMode = 'request' | 'enquiry' | 'add';

/**
 * The form's title: a request names the person ("Riya’s membership request", R-995 nit: the 11 Dec board names
 * them); every other way in is "Add member" (the same form). No name yet: "Membership request". PURE.
 */
export function formTitle(mode: FormMode, name?: string | null): string {
  if (mode === 'request') {
    const first = String(name ?? '').replace(/\s+/g, ' ').trim().split(' ')[0];
    return first ? `${first}’s membership request` : 'Membership request'; // member-words
  }
  return 'Add member'; // member-words
}

/**
 * R-995 item 3 (11 Dec board, stepPay): the reference box's label names what to type for the way they paid. Cash
 * has no reference (null: no box, and nothing old is saved). PURE.
 */
export function referenceLabel(method: PaymentMethod | null | undefined): string | null {
  if (method === 'cash') return null;
  if (method === 'upi') return 'UPI ref no. (optional)'; // member-words
  if (method === 'card') return 'Card: last 4 digits (optional)'; // member-words
  return 'Payment number (optional)'; // member-words
}

/** What is saved from the reference box: nothing for cash, also when a number was typed before the desk picked cash. PURE. */
export function referenceToSave(method: PaymentMethod | null | undefined, typed: string): string | null {
  return referenceLabel(method) === null ? null : typed.trim() || null;
}

/**
 * R-995 item 10 (11 Dec board; R-894; R-978 section 11 row 16): "Change joining fee" is offered only on a member's
 * first plan. A renewal has no joining fee, so there is nothing to change. `plansBefore`: their plans so far. PURE.
 */
export function joiningFeeOffered(plansBefore: number): boolean {
  return plansBefore === 0;
}

/**
 * The main button. It says what happens: approve or add, and money left due ("Approve, ₹2,000 still due"). `dueP`:
 * money left to pay after what is received now (null or 0 = paid in full, or no plan sold); `takeP`: money received
 * now. `{due}` and `{amount}` are filled by the screen with formatINR. PURE.
 */
export function mainButton(o: { mode: FormMode; noPlan: boolean; dueP: number | null; takeP?: number | null }): { words: string; due: boolean } {
  const due = !o.noPlan && o.dueP !== null && o.dueP > 0;
  const take = !o.noPlan && !due && (o.takeP ?? 0) > 0;
  if (o.mode === 'request') return due ? { words: 'Approve, {due} still due', due } : { words: 'Approve and make member', due }; // member-words
  if (due) return { words: 'Add member, {due} still due', due }; // member-words
  return take ? { words: 'Add member and take {amount}', due } : { words: 'Add member', due }; // member-words
}

/** R-978: the one form's own words (prototype v2: J2, K1, SP1). */
export const ONE_FORM_WORDS = {
  person: 'Person', // member-words
  more: 'More details', // member-words
  moreHint: 'Date of birth, email, address, emergency contact, batch, photo, notes', // member-words
  noPlan: 'No plan now', // member-words
  noPlanLine: 'They join with no plan. You can sell one later from their page.', // member-words
  pickPlan: 'Pick a plan', // member-words
  checked: 'This number is verified with WhatsApp.', // member-words (R-1103: a member verifies, never "checked")
  onList: 'This number is already on your list', // member-words
  belongs: '{phone} belongs to {name}. Families often share one phone.', // member-words
  belongsArchived: '{phone} belongs to {name}, who is archived, so they are hidden from the list. Families often share one phone.', // member-words
  // R-995 item 2 (11 Dec board "dup"): the question names the person; Yes links the plan to them (lead's call 12 Dec:
  // the board's Yes opened their page; linking keeps the field-parity rule and saves the desk a step).
  samePerson: 'Is the person in front of you {name}?', // member-words
  yesSame: 'Yes, this is {name}', // member-words
  noOther: 'No, this is someone else', // member-words
  // R-995 owner decision 12 Dec ("Go with (a) but confirmation from admin user first"): Yes asks once more before the
  // plan goes on the existing member's account. Nothing is linked until the desk taps "Add plan to {name}".
  confirmTitle: 'Add a plan to {name}’s account?', // member-words
  confirmBody: 'The plan and payment you add next go on {name}’s account ({phone}). No new member is made.', // member-words
  confirmYes: 'Add plan to {name}', // member-words
  confirmBack: 'Go back', // member-words
  activeTill: 'Active till {day}', // member-words
  ownNumber: 'Ask them for their own mobile number and type it here. Two members cannot share one number yet.', // member-words
  linked: 'The plan goes on {name}’s page. No second member is made, and their name is not changed.', // member-words
  // R-1207 line 3: after "Bring them back", and when a detail of a person who was on the list could not be saved.
  broughtBack: '{name} is back on your Members list. What you typed is still here.', // member-words
  detailsNotSaved: '{name} is saved, but these details are not: {details}. Open {name}’s page, tap Edit, and add them there.', // member-words
  planNotSaved: '{name} is saved, but the plan was not. Check the plan and press the button again.', // member-words
  // The plan got no answer from the gym server: data/cloud.ts keeps it on this device and sends it (STUCK_WORDS).
  planWaits: '{name} is saved. The internet dropped while we saved the plan and the payment. They are kept on this device and sent when the internet is back. Do not take the money again. You can close this form.', // member-words
  requestWaits: '{name} is on the member list already. Keep this page open: their request closes by itself when the internet is back.', // member-words
  requestIntro: '{name} asked to become a member.', // member-words
  requestPaid: '{name} asked to become a member and paid online.', // member-words
  requestNotPaid: '{name} asked to become a member. They have not paid yet.', // member-words
  // R-1189: "Ask the desk to add me"; the second one when the app sent no name.
  deskAsk: '{name} asked your gym to add them as a member. Their number is verified with WhatsApp.', // member-words
  deskAskNoName: 'This person asked your gym to add them as a member. Their number is verified with WhatsApp.', // member-words
} as const;

/** R-1210: the details of a person, in the words of their boxes in the form. The order is the order of the line. */
export const DETAIL_LABEL: Readonly<Record<string, string>> = {
  email: 'Email', // member-words
  gender: 'Gender', // member-words
  dateOfBirth: 'Date of birth', // member-words
  guardian: 'Parent or guardian who agreed', // member-words
  address: 'Address', // member-words
  emergencyName: 'Emergency contact', // member-words
  emergencyPhone: 'Emergency number', // member-words
  batch: 'Batch', // member-words
  notes: 'Notes', // member-words
  joinedOn: 'Joining date', // member-words
  passCompany: 'Pass company', // member-words
  allBranches: 'Can train at every branch', // member-words
};

/** The words of these details in the panel's language, in the order of DETAIL_LABEL: "Address, Notes". */
export function detailNames(keys: readonly string[]): string {
  return Object.keys(DETAIL_LABEL)
    .filter((k) => keys.includes(k))
    .map((k) => t(DETAIL_LABEL[k]!))
    .join(', ');
}

/**
 * Which UPI ID the money went to (his decision 2, 10 Dec 2026: the desk sees it, the member's receipt does not).
 *  - Not UPI, or paid through a payment company (card, net banking, its own UPI): none.
 *  - Paid against a payment request that carried a UPI ID (the join page, a renewal): that ID, even when the gym
 *    changed its UPI ID since.
 *  - Paid at the desk by UPI: the gym's UPI ID shown on the form at that moment.
 * No valid ID anywhere: none (nothing is shown). PURE.
 */
export function upiToFor(o: {
  method: PaymentMethod | null | undefined;
  provider?: string | null;
  payUpiId?: string | null;
  gymUpiId?: string | null;
}): string | null {
  if (o.method !== 'upi') return null;
  if (o.provider) return null;
  return validUpiId(o.payUpiId) ?? validUpiId(o.gymUpiId) ?? null;
}

/** "Went to" on the desk's screens. Never on the printout, the WhatsApp receipt or the app. */
export const WENT_TO_WORDS = {
  label: 'Went to', // member-words
  private: 'Not shown to the member', // member-words
} as const;

const nameKey = (s: string | null | undefined): string => String(s ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * R-1189: did the person give a name? The server (0167) writes "App member" for someone whose app sent none, so the
 * desk is asked for the real one. PURE.
 */
export function hasRealName(name: string | null | undefined): boolean {
  const key = nameKey(name);
  return key !== '' && key !== 'app member';
}

/**
 * A request or a new person whose mobile number is already on the list (G2 round 1: today's Approve silently put the
 * plan on that member even when the names differ). same = the same written name: the form links them (no second
 * member). other = another name: the desk is asked "Is this the same person?". PURE.
 */
export function numberOnList(
  members: readonly Member[],
  phoneE164: string,
  name: string,
): { kind: 'none' } | { kind: 'same' | 'other'; member: Member } {
  const m = phoneE164 ? members.find((x) => x.phone === phoneE164) : undefined;
  if (!m) return { kind: 'none' };
  return { kind: nameKey(m.fullName) === nameKey(name) ? 'same' : 'other', member: m };
}
