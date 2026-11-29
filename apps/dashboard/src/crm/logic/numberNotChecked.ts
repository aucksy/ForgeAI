/**
 * R-653 (A-02, Q2 = A; supabase 0123): an enquiry made by a web form ("Ask the gym" on the gym's web page, "Bring a
 * friend", the web page chat) carries a mobile number someone TYPED. Nobody checked it, so it may be someone else's.
 * The server marks such an enquiry `numberNotChecked` and never adds a web form to an enquiry the gym already has.
 * Join online never carries the mark (its number is checked by WhatsApp). PURE.
 */
import type { Enquiry } from '../types';

/**
 * Words (member-words, plus one fresh-reader check: "confirmed", not "checked", which clashes with "check in").
 * In "Bring a friend" the FRIEND types their own number on the invite page (deploy/panel/friend.js), and on the web
 * page the person types it too, so the line names the enquiry's own person as the one who typed it.
 */
export const NUMBER_NOT_CHECKED_WORDS = {
  label: 'Number not confirmed',
  /** Feel review 29 Nov: say where THIS number came from, not both places. */
  // Fresh reader 29 Nov: say who typed it, and what to do on the call (no "check": it clashes with check-in).
  // Desk feel review 29 Nov: "The person" left two readers asking WHICH person, so the line names them.
  lineFriend: '{who} typed this number on a “Bring a friend” invite, so it may be wrong. When you call, first make sure you are talking to {them}.',
  lineWeb: '{who} typed this number on your web page, so it may be wrong. When you call, first make sure you are talking to {them}.',
  /** No name on the enquiry: the words before the desk review. */
  whoUnknown: 'The person',
  themUnknown: 'the right person',
} as const;

/** The line's English words (the key `t()` looks up) and the values for {who} and {them}. PURE. */
export function numberNotCheckedWords(fromFriend: boolean, name?: string | null): { line: string; vars: { who: string; them: string } } {
  const n = (name ?? '').trim();
  return {
    line: fromFriend ? NUMBER_NOT_CHECKED_WORDS.lineFriend : NUMBER_NOT_CHECKED_WORDS.lineWeb,
    vars: { who: n || NUMBER_NOT_CHECKED_WORDS.whoUnknown, them: n || NUMBER_NOT_CHECKED_WORDS.themUnknown },
  };
}

/** The line under the label, filled in English: a friend invite, or the gym's web page, naming the person. PURE. */
export function numberNotCheckedLine(fromFriend: boolean, name?: string | null): string {
  const { line, vars } = numberNotCheckedWords(fromFriend, name);
  return line.replace('{who}', vars.who).replace('{them}', vars.them);
}

/** Does this enquiry's row say "Number not checked"? Never on a Join online enquiry. PURE. */
export function numberNotChecked(e: Pick<Enquiry, 'numberNotChecked' | 'selfJoin'> | null | undefined): boolean {
  return e?.numberNotChecked === true && e.selfJoin == null;
}
