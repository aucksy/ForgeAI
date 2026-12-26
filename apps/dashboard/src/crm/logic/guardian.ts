/**
 * R-1244 (24 Dec 2026): a member under 18 at the desk. PURE (no network, no storage, no React).
 *
 * A gym may have members under 18 on its own list, with a parent's or guardian's yes. When the desk types a birth date
 * under 18, "Add member" asks for the NAME of the parent or guardian who agreed; the day and who at the desk asked are
 * kept with it (`Member.guardian`, inside the member record).
 *
 * Not in `validateMember` and not in the store: both also run for the Excel import and for every edit, and a stop there
 * would stop a whole import.
 */
import type { Guardian } from '../types';
import { isValidDateISO, partsOf, toISO, type DateISO } from './dates';

/** The most letters the box takes. */
export const GUARDIAN_NAME_MAX = 80;

/** The words of the box and of the member's page (English; the Hinglish is in lang/hinglish.ts). */
export const GUARDIAN_WORDS = {
  label: 'Parent or guardian who agreed', // member-words
  hintNew: 'This member is under 18. Ask a parent or guardian, then type their name.', // member-words
  hintOld: 'This member is under 18. Type the name when a parent or guardian agrees.', // member-words
  error: 'Type the name of the parent or guardian who agreed. No parent here? Add this member when a parent or guardian agrees.', // member-words
  errorEdit: 'Type the name of the parent or guardian who agreed. No parent here? Leave the date of birth as it was for now.', // member-words
  pageLabel: 'Parent or guardian', // member-words
  pageYes: '{name} agreed on {day}', // member-words
  pageEmpty: 'Not asked yet. Add the name with "Edit".', // member-words
} as const;

/** The 18th birthday. Born on 29 February: 1 March (18 years later is never a leap year). */
function eighteenthBirthday(dob: DateISO): DateISO {
  const { year, month, day } = partsOf(dob);
  return month === 2 && day === 29 ? toISO(year + 18, 3, 1) : toISO(year + 18, month, day);
}

/** Under 18 on `today`: true up to the day before the 18th birthday. An empty, wrong or future date: false. */
export function isUnder18(dob: string | null | undefined, today: DateISO): boolean {
  if (!isValidDateISO(dob) || dob > today) return false;
  return today < eighteenthBirthday(dob);
}

const oneSpace = (raw: string | null | undefined) => (raw ?? '').trim().replace(/\s+/g, ' ');

/** The name as it is kept, or '' when it is no name (fewer than two letters, in any script). */
export function guardianName(raw: string | null | undefined): string {
  const name = oneSpace(raw).slice(0, GUARDIAN_NAME_MAX).trim();
  return (name.match(/\p{L}/gu) ?? []).length >= 2 ? name : '';
}

export interface GuardianBefore {
  /** The birth date and the yes in the member record when the form opened. */
  dob: string | null;
  guardian: Guardian | null;
}

export interface GuardianState {
  /** The box is on the form. */
  show: boolean;
  /** The name must be typed before the save. */
  required: boolean;
  /** What the record keeps after a save. */
  value: Guardian | null;
  /** The save stops: the name is missing where it is required, or what was typed is no name ("."). */
  wrong: boolean;
}

/**
 * "Same person": the desk typed a birth date for a member who is on the list already, and the form has no box for the
 * yes of a parent there. True: that date is under 18 and the record has no yes, so it is not saved; the desk is told
 * to add both on the member's page, where the form asks for the name. PURE.
 */
export function birthDateNeedsYes(saved: { guardian?: Guardian | null }, typed: string | null | undefined, today: DateISO): boolean {
  return isUnder18(typed, today) && !saved.guardian;
}

/** The box and what a save keeps. `old` = null for a new member. The table is in the design of R-1244 (A1). */
export function guardianState(o: {
  dob: string;
  old: GuardianBefore | null;
  /** The box as typed. */
  name: string;
  today: DateISO;
  /** Who at the desk is signed in. */
  by: string | null;
}): GuardianState {
  const { old, today } = o;
  const dob = o.dob.trim();
  const kept = old?.guardian ?? null;

  if (!isUnder18(dob, today)) {
    const hidden = (value: Guardian | null): GuardianState => ({ show: false, required: false, value, wrong: false });
    // No yes before, the same date (now 18 by age), or an emptied date: the old yes stays, the proof for the time before.
    if (!kept || !old || !dob || dob === old.dob) return hidden(kept);
    // Another date: the yes still stands when they were under 18 on the day of it; else the old date was a mistake.
    return hidden(isUnder18(dob, kept.on) ? kept : null);
  }

  const name = guardianName(o.name);
  const required = !old || !isUnder18(old.dob, today);
  const value = !name ? null : kept && name === guardianName(kept.name) ? kept : { name, on: today, by: o.by };
  return { show: true, required, value, wrong: !name && (required || oneSpace(o.name) !== '') };
}

/**
 * The part of an edit's save. Nothing changed in the name or the birth date since the form opened: NO `guardian` key, so
 * a second desk with an old open form, or a late offline edit, never wipes a yes.
 */
export function guardianPatch(
  opened: { dob: string; name: string; guardian: Guardian | null },
  now: { dob: string; name: string; value: Guardian | null },
): { guardian?: Guardian | null } {
  // The kept yes is the one this form opened with: nothing to send, whatever date changed (an old open form saw none).
  if (now.value === opened.guardian) return {};
  if (opened.dob.trim() === now.dob.trim() && oneSpace(opened.name) === oneSpace(now.name)) return {};
  return { guardian: now.value };
}
