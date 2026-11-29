/**
 * R-653 (A-02, Q2 = A; supabase 0123): an enquiry made by a web form ("Ask the gym" on the gym's web page, "Bring a
 * friend", the web page chat) carries a mobile number someone TYPED. Nobody checked it, so it may be someone else's.
 * The server marks such an enquiry `numberNotChecked` and never adds a web form to an enquiry the gym already has.
 * Join online never carries the mark (its number is checked by WhatsApp). PURE.
 */
import type { Enquiry } from '../types';

/**
 * Words (member-words, plus one fresh-reader check: "confirmed", not "checked", which clashes with "check in"; in
 * "Bring a friend" the member types the friend's number, so the line does not say "they typed it").
 */
export const NUMBER_NOT_CHECKED_WORDS = {
  label: 'Number not confirmed',
  /** Feel review 29 Nov: say where THIS number came from, not both places. */
  // Fresh reader 29 Nov: say who typed it, and what to do on the call (no "check": it clashes with check-in).
  lineFriend: 'The person typed this number on a “Bring a friend” invite, so it may be wrong. When you call, first make sure you are talking to the right person.',
  lineWeb: 'The person typed this number on your web page, so it may be wrong. When you call, first make sure you are talking to the right person.',
} as const;

/** The line under the label: a friend invite, or the gym's web page. PURE. */
export function numberNotCheckedLine(fromFriend: boolean): string {
  return fromFriend ? NUMBER_NOT_CHECKED_WORDS.lineFriend : NUMBER_NOT_CHECKED_WORDS.lineWeb;
}

/** Does this enquiry's row say "Number not checked"? Never on a Join online enquiry. PURE. */
export function numberNotChecked(e: Pick<Enquiry, 'numberNotChecked' | 'selfJoin'> | null | undefined): boolean {
  return e?.numberNotChecked === true && e.selfJoin == null;
}
