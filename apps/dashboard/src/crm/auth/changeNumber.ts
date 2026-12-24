/**
 * R-653 (A-02 part 2, supabase 0122): "Change number" on Staff & sign-in. PURE (no React, no network).
 *
 * Only an owner sees it, on a front-desk person's row and on his own row; never on another owner's row (that owner
 * changes his own). A desk person's number changes at once: they are signed out and their PIN stops working. The
 * owner's own new number WAITS next to the old one until he confirms it with "Forgot your PIN?" (WhatsApp checks the
 * number), within 7 days; until then the old number still signs in, so a typo never locks him out.
 */

import type { PersonRow } from './signin';

/** Words (member-words, plus one fresh-reader check: "save" is not a second "Change number", the 7 days say what happens after, a wait has its own Cancel). `{name}` / `{phone}` / `{day}` are filled in. */
export const CHANGE_NUMBER_WORDS = {
  button: 'Change number',
  titleOther: 'Change {name}’s number',
  titleMe: 'Change your number',
  label: 'New mobile number',
  /** R-1188: a login with no PIN gets in again with a sign-in code first. */
  lineOther:
    'When you save, {name} is signed out on every phone and computer, and their PIN stops working. To let them in again, tap “Make sign-in code” and give them the code. Then they choose a new PIN.',
  lineMe:
    'Keep using your current number until you confirm the new one. To confirm it, sign out on this same phone or computer, tap “Forgot your PIN?” on the sign-in page, and type the new number. You verify the number on WhatsApp and set a new PIN. If you do not confirm it within 7 days, the new number is cancelled and your current number keeps working.',
  next: 'Next',
  /** Feel review 29 Nov: the confirm step names whose number it is and says what saving does. */
  confirmTitleOther: 'Is this {name}’s new number?',
  confirmTitleMe: 'Is this your new number?',
  confirmLineOther: 'When you save, {name} is signed out on every phone and computer.',
  /** Fresh reader 29 Nov: "until you confirm" read as if "Yes, save it" were the confirming. */
  confirmLineMe: 'Saving does not switch it yet. Your current number keeps working until you verify the new one on WhatsApp.',
  back: 'Back',
  save: 'Yes, save it',
  doneOther: '{name}’s number is changed. {name} is now signed out. Tap “Make sign-in code” to let them in again.',
  /** Feel review 29 Nov: the same day as the line on the row, not "within 7 days". */
  doneMe: 'Saved, but not active yet. To make it active, sign out on this same phone or computer, tap “Forgot your PIN?” on the sign-in page and type the new number by {day}.',
  waiting:
    'Your new number +91 {phone} is not active yet. To make it active, sign out on this same phone or computer, tap “Forgot your PIN?” on the sign-in page and type the new number by {day}. Until then, sign in with your current number.',
  cancel: 'Cancel new number',
  cancelled: 'The new number is cancelled. You keep your current number.',
  taken: '{name} already uses this number.',
  same: 'This is already {name}’s number.',
  sameMe: 'This is already your number.',
} as const;

/** Fill `{name}`-style blanks. PURE. */
export function fill(words: string, values: Record<string, string>): string {
  return words.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? values[k]! : m));
}

/**
 * Does this row get "Change number"? A desk row always; his own row only while "Forgot your PIN?" by WhatsApp works
 * here (else the new number could never be confirmed); another owner's row never. PURE.
 */
export function canChangeNumber(p: Pick<PersonRow, 'role' | 'me' | 'phoneWaiting'>, whatsAppOn: boolean): boolean {
  if (p.role !== 'owner') return true;
  // Feel review 29 Nov: while my own new number waits, the row offers "Cancel new number" only (two numbers
  // waiting at once would confuse which one "Forgot your PIN?" confirms).
  return p.me && whatsAppOn && !p.phoneWaiting;
}

/** The answer of owner_change_person_phone. PURE. */
export interface PhoneChange {
  /** True: his own new number waits for "Forgot your PIN?". False: changed now, or a wait was cancelled. */
  waiting: boolean;
  /** Epoch ms the wait ends, or null. */
  until: number | null;
}

export function phoneChangeFrom(raw: unknown): PhoneChange {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const until = typeof r.until === 'string' ? Date.parse(r.until) : typeof r.until === 'number' ? r.until : NaN;
  return { waiting: r.waiting === true, until: Number.isFinite(until) ? until : null };
}

/** The day the wait ends: the server's, else 7 days from now. PURE. */
export function waitEnds(change: PhoneChange, now: number): string {
  return waitDay(change.until ?? now + 7 * 86_400_000);
}

/** "6 Dec" in India time. PURE. */
export function waitDay(ms: number): string {
  const ist = new Date(ms + 330 * 60_000);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return `${ist.getUTCDate()} ${months[ist.getUTCMonth()]}`;
}

/**
 * The panel's own check before it asks the server, with the person's name (the server only says PHONE_TAKEN /
 * SAME_PHONE). null = nothing wrong that the panel can see. PURE.
 */
export function numberProblem(
  ten: string,
  person: Pick<PersonRow, 'staffId' | 'name' | 'phone' | 'me'>,
  people: readonly Pick<PersonRow, 'staffId' | 'name' | 'phone'>[],
): string | null {
  if (ten === person.phone) {
    return person.me ? CHANGE_NUMBER_WORDS.sameMe : fill(CHANGE_NUMBER_WORDS.same, { name: person.name });
  }
  const other = people.find((p) => p.staffId !== person.staffId && p.phone === ten);
  return other ? fill(CHANGE_NUMBER_WORDS.taken, { name: other.name }) : null;
}
