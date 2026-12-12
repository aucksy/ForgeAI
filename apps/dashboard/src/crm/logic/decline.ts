/**
 * R-978 (admin onboarding v2, slice 1; the owner approved prototype v2 on 10 Dec 2026: "Yes, all 3"): Decline on a
 * membership request sent from the MettleUp app or the gym's "Become a member" page.
 *  - Decline sits on the left of the request form, away from Approve, and always asks first (DeclineSheet).
 *  - The desk may pick one reason and type a note. Both stay with the gym's records and are never shown to the
 *    person: the person gets one kind standard line (his decision 3), today by WhatsApp from the desk, later in the app.
 *  - Money already paid online is not given back by Decline: the desk must tick that it gave the money back first.
 *  - `onlyIfOpen`: the shared save code refuses when another desk approved or declined the request meanwhile.
 * PURE (no screen code, no storage).
 */

import type { Enquiry, EnquiryDeclined, EnquirySelfJoin } from '../types';
import { isRealMoney, type JoinPayState } from './joinPay';

/** The three reasons on the decline check (prototype F1). Kept for the gym only. */
export const DECLINE_REASONS = [
  'Already a member here', // member-words
  'Changed their mind or chose another gym', // member-words
  'Not a real request', // member-words
] as const;
export type DeclineReason = (typeof DECLINE_REASONS)[number];

/** The note box's longest note (a short desk note, never a story). */
export const DECLINE_NOTE_MAX = 300;

/** The enquiry change a Decline saves. `onlyIfOpen`: refused by the store when the request is no longer open. PURE. */
export function declinePatch(o: {
  reason: string | null | undefined;
  note: string | null | undefined;
  at: number;
  byName: string | null | undefined;
  /** Feel review 11 Dec: the money the desk ticked it gave back, kept so the next desk can see it. */
  gaveBackP?: number | null;
}): { status: 'lost'; lostReason: null; declined: EnquiryDeclined; onlyIfOpen: true } {
  const reason = DECLINE_REASONS.find((r) => r === o.reason) ?? null;
  const note = String(o.note ?? '').replace(/\s+/g, ' ').trim().slice(0, DECLINE_NOTE_MAX) || null;
  return {
    status: 'lost',
    lostReason: null,
    declined: {
      reason,
      note,
      at: o.at,
      byName: (o.byName ?? '').trim() || null,
      gaveBackP: typeof o.gaveBackP === 'number' && o.gaveBackP > 0 ? Math.round(o.gaveBackP) : null,
    },
    onlyIfOpen: true,
  };
}

/** Reopen (Enquiries -> Lost -> Reopen) also clears a decline, so the person is never told "declined" again. PURE. */
export function reopenPatch(): { status: 'open'; lostReason: null; declined: null } {
  return { status: 'open', lostReason: null, declined: null };
}

/** The decline read defensively from a record (older panels never wrote one). PURE. */
export function declinedOf(e: Pick<Enquiry, 'declined'> | null | undefined): EnquiryDeclined | null {
  const d = e?.declined as unknown;
  if (typeof d !== 'object' || d === null || Array.isArray(d)) return null;
  const x = d as Record<string, unknown>;
  return {
    reason: DECLINE_REASONS.find((r) => r === x.reason) ?? null,
    note: typeof x.note === 'string' && x.note.trim() ? x.note.trim().slice(0, DECLINE_NOTE_MAX) : null,
    at: typeof x.at === 'number' ? x.at : 0,
    byName: typeof x.byName === 'string' && x.byName.trim() ? x.byName.trim() : null,
    gaveBackP: typeof x.gaveBackP === 'number' && x.gaveBackP > 0 ? x.gaveBackP : null,
  };
}

/**
 * Money the person already sent for this request, which Decline does NOT give back. null = nothing to give back
 * (pays at the desk, a failed or unfinished try, or a test-mode payment that brought no real money). PURE.
 */
export function moneyToGiveBack(join: Pick<EnquirySelfJoin, 'paid' | 'totalP'>, s: JoinPayState): { amountP: number; said: boolean } | null {
  if (s.kind === 'paid') return isRealMoney(s.pay) ? { amountP: s.pay.paidP || s.pay.amountP, said: false } : null;
  if (s.kind === 'said') return { amountP: join.totalP, said: true };
  if (join.paid) return { amountP: join.totalP, said: false };
  return null;
}

/**
 * The one kind standard line the person gets (his decision, 10 Dec 2026: the reason is never told; prototype v2 F1
 * words). In the language they used on the page (`lang`), Hindi in Devanagari like the join page. It never carries
 * the reason or the note. PURE.
 */
export function declineMessage(gymName: string, lang: 'en' | 'hi' = 'en'): string {
  const gym = gymName.replace(/\s+/g, ' ').trim() || 'The gym';
  if (lang === 'hi') {
    return `${gym} आपका अनुरोध स्वीकार नहीं कर सका। अगर यह गलती है, तो फ्रंट डेस्क से बात करें।`; // member-words
  }
  return `${gym} could not accept your request. Talk to the front desk if this is a mistake.`; // member-words
}

/** The decline check's words (prototype v2 F1 and X-Decline). `{name}`: the person's first name. */
export const DECLINE_WORDS = {
  button: 'Decline', // member-words
  title: 'Decline {name}’s request?', // member-words
  // R-995 item 4 (11 Dec board): the line, Reason, the note, then the money tick last; "Yes, decline".
  body: '{name} gets a kind message. Your reason and note stay inside your team.', // member-words
  reason: 'Reason', // member-words
  note: 'Note for your team (optional)', // member-words
  notePlaceholder: 'Anything to remember about this request', // member-words
  money: '{name} has paid {amount}. Declining does not give the money back. Give it back from your payment app first.', // member-words
  tick: 'I gave {amount} back to {name}', // member-words
  keep: 'Keep request', // member-words
  decline: 'Yes, decline', // member-words
  // R-995 item 5 (11 Dec board "declinedScreen"): the screen after a Decline.
  doneTitle: '{name}’s request is declined', // member-words
  gaveBackPill: '{amount} given back', // member-words
  seesOnly: '{name} sees only this:', // member-words
  whatsApp: 'Tell {name} on WhatsApp', // member-words
  backToRequests: 'Back to requests', // member-words
  already: 'Another desk already approved or declined this request.', // member-words
  declinedElsewhere: 'This request was declined at another desk.', // member-words
  paidJustNow: '{name} has just paid online. Check the payment before you decline.', // member-words
  pill: 'Declined', // member-words
  gaveBack: '{amount} given back before declining', // member-words
} as const;

/** A request's first name for the decline words ("Riya" from "Riya Sharma"). PURE. */
export function firstName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().split(' ')[0] || name;
}

/** The store refused the change because the request is no longer open (local.ts updateEnquiry onlyIfOpen). PURE. */
export function isAlreadyDone(e: unknown): boolean {
  return e instanceof Error && e.message.startsWith('ALREADY_DONE');
}

/** Enquiries -> Lost: the row's line for a declined request (the desk's own reason, never shown to the person). PURE. */
export function declinedLine(e: Pick<Enquiry, 'declined'>): string | null {
  const d = declinedOf(e);
  if (!d) return null;
  return d.reason ? `Declined: ${d.reason}` : 'Declined';
}
