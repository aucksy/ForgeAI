/**
 * Member logic — PURE (no network, no storage, no React).
 *
 * The phone rules are ported from the mobile app's `src/onboarding/form.ts`, which
 * earned them the hard way: an adversarial review found that blindly stripping a
 * "duplicate" country code rejected real Indian mobiles in the `91xxxxxxxx` series,
 * locking those people out. Same candidate-ordering fix here. (One shared copy in
 * `packages/` is the right end state; the two apps are separate workspaces today.)
 *
 * Phone is the gym's real key for a human — it is how the owner finds someone, how
 * WhatsApp reaches them, and how a member's app account will later be matched to
 * their roster row. So it is required, normalised, and checked for duplicates.
 */

import { onlyDigits } from '@forgeai/theme';
import type { Member, MemberDraft } from '../types';
import { isValidDateISO, type DateISO } from './dates';
import { BATCH_MAX, batchKey, memberBatch, normalizeBatch } from './batches';
import { memberNumber } from './memberNumber';
import { ownChanges } from './ownChanges';
import { passCompanyOf } from './passMembers';

export const DEFAULT_DIAL_CODE = '+91';
const NAME_MAX = 80;

// ---------------------------------------------------------------- phone

export interface PhoneParts {
  dialCode: string;
  national: string;
  e164: string;
}

function isValidNational(dial: string, national: string): boolean {
  if (dial === '91') {
    // The one country whose rule we actually know: 10 digits, starting 6-9.
    return /^[6-9]\d{9}$/.test(national);
  }
  // Everywhere else: permissive E.164 length only. A guessed local rule would
  // reject real numbers the day the product sells outside India.
  return national.length >= 6 && national.length <= 14;
}

/**
 * Normalise a dial code + typed number to E.164, or null when it cannot be one.
 * Accepts spaces, dashes, brackets, a trunk `0`, and a country code re-typed
 * inside the number field.
 *
 * Candidate order matters: for +91, where the length rule is known, the number
 * AS TYPED wins so a genuine `91…` mobile survives; elsewhere the dial-stripped
 * reading wins, because a permissive length check cannot tell the two apart and a
 * re-typed country code is by far the likelier intent.
 */
export function normalizePhone(dialCodeRaw: string, phoneRaw: string): PhoneParts | null {
  const dial = dialCodeRaw.replace(/\D/g, '');
  if (dial.length < 1 || dial.length > 4) return null;

  // R-580: Hindi and other Indian keyboards' digits count (onlyDigits maps them to 0-9).
  const digits = onlyDigits(phoneRaw);
  if (digits.length === 0) return null;

  const asTyped = digits;
  const dialStripped =
    digits.length > dial.length && digits.startsWith(dial) ? digits.slice(dial.length) : null;
  const trunkStripped = digits.replace(/^0+/, '');

  const candidates =
    // R-580: for +91, also "0091 98765 43210". A stray extra digit is NOT cut here (the number box itself
    // keeps the last 10, where the person sees it; an import or the AI Assistant must not guess).
    dial === '91'
      ? [asTyped, dialStripped, trunkStripped, digits.length === 14 && digits.startsWith('0091') ? digits.slice(4) : null]
      : [dialStripped, asTyped, trunkStripped];

  for (const national of candidates) {
    if (national && isValidNational(dial, national)) {
      return { dialCode: `+${dial}`, national, e164: `+${dial}${national}` };
    }
  }
  return null;
}

/**
 * R-1207 line 12: an emergency number as it is saved. A landline with its area code stays as it was typed
 * ("011 2345 6789" is what a person dials); a mobile becomes E.164; anything else gives null. A 0 with 6, 7 or 8 after it
 * (080 Bengaluru, 079 Ahmedabad) can be a landline or a mobile, so the text stays too. PURE.
 */
export function emergencyNumber(raw: string): string | null {
  const typed = raw.trim().replace(/\s+/g, ' ');
  const d = onlyDigits(typed);
  if (/^0[1-8]\d{9}$/.test(d) || /^91[1-5]\d{9}$/.test(d)) return typed;
  return normalizePhone(DEFAULT_DIAL_CODE, typed)?.e164 ?? null;
}

/** Validate a number typed in full including the `+`. Returns cleaned E.164 or null. */
export function validateE164(raw: string): string | null {
  const trimmed = raw.trim().replace(/[\s()-]/g, '');
  if (!/^\+\d{7,15}$/.test(trimmed)) return null;
  if (trimmed.startsWith('+91') && !/^\+91[6-9]\d{9}$/.test(trimmed)) return null;
  return trimmed;
}

/** `+919876543210` -> `+91 98765 43210`, so a human can read it back over a phone call. */
export function formatPhone(e164: string): string {
  if (/^\+91[6-9]\d{9}$/.test(e164)) {
    return `+91 ${e164.slice(3, 8)} ${e164.slice(8)}`;
  }
  return e164;
}

/** Digits only — what a `wa.me` link and a `tel:` href both want. */
export function phoneDigits(e164: string): string {
  return e164.replace(/\D/g, '');
}

/**
 * A phone number for a spreadsheet cell: `91 98765 43210`, `971 501234567`.
 *
 * Two things have to be true at once and they pull in opposite directions.
 *
 * The leading `+` must go: a cell beginning with `+` is a formula to Excel, so the
 * CSV writer's injection guard prefixes it with an apostrophe — correctly, and
 * that guard must stay strict — and the accountant then reads `'+91 98765 43210`
 * in every row.
 *
 * But the result must not be a bare run of digits either, or Excel reads it as a
 * NUMBER and renders `+971501234567` as `9.71501E+11`. `formatPhone` only spaces
 * out Indian mobiles, so every foreign member exported as an unreadable float.
 * Splitting on the dial code guarantees a space in every case, whatever the
 * country, which is what makes the cell text.
 */
export function phoneForExport(e164: string): string {
  const pretty = formatPhone(e164);
  if (pretty !== e164) return pretty.replace(/^\+/, '');

  const { dialCode, national } = splitE164(e164);
  return `${dialCode.replace(/^\+/, '')} ${national}`;
}

// ---------------------------------------------------------------- names

/** Trim and collapse inner whitespace. */
export function normalizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

/**
 * Titles an old register puts before a name: "Mr. Ramesh Gupta", "Smt Sunita", "Dr.Anil". Not "Sri"
 * or "Shree": they also start real names ("Sri Lakshmi").
 */
const TITLE = /^(mr|mrs|ms|miss|mx|smt|shri|kumari|dr)(\.\s*|\s+)/i;

/**
 * R-67 research (22 Oct 2026): the name without a title in front ("Mr. Ramesh Gupta" -> "Ramesh
 * Gupta"). The member app checks the FIRST name when a member joins, so "Mr." stood in for "Ramesh"
 * and he was refused. A title alone stays (it may be the only name written). PURE.
 */
export function withoutTitle(name: string): string {
  const n = normalizeName(name);
  const cut = n.replace(TITLE, '');
  return cut.length > 0 && cut !== n ? cut : n;
}

/** Up to two initials for an avatar chip. */
export function initials(name: string): string {
  const parts = normalizeName(name).split(' ').filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

// ---------------------------------------------------------------- validation

/**
 * What the form actually edits. `archived` and `photoUri` are NOT here on purpose:
 * validation used to return `archived: false` unconditionally, so opening an
 * archived member to fix a typo silently put them back on the roster and into
 * every count. Lifecycle state is changed by its own action, never as a side
 * effect of saving a form.
 *
 * R-1244: `guardian` is a field name here (for the box's error), but `validateMember` never
 * judges it: it also runs for the Excel import, which must not stop on it (logic/guardian.ts).
 */
export type MemberFields = Omit<MemberDraft, 'archived' | 'photoUri'>;

export type MemberField = keyof MemberFields;

export type MemberValidation =
  | { ok: true; value: MemberFields }
  | { ok: false; field: MemberField; message: string; all?: MemberFieldError[] };

export type MemberFieldError = { field: MemberField; message: string };

/** Raw strings straight off the add/edit form. */
export interface MemberFormDraft {
  fullName: string;
  dialCode: string;
  phone: string;
  email: string;
  gender: string;
  dateOfBirth: string;
  address: string;
  emergencyName: string;
  emergencyPhone: string;
  joinedOn: string;
  notes: string;
  /** The batch as typed or picked; '' = no batch. */
  batch: string;
}

export function emptyMemberForm(today: DateISO): MemberFormDraft {
  return {
    fullName: '',
    dialCode: DEFAULT_DIAL_CODE,
    phone: '',
    email: '',
    gender: '',
    dateOfBirth: '',
    address: '',
    emergencyName: '',
    emergencyPhone: '',
    joinedOn: today,
    notes: '',
    batch: '',
  };
}

/**
 * Country codes offered in the form. India first — it is the market — with the
 * corridors an Indian gym plausibly sees (Gulf, SEA, the big diaspora markets).
 * `splitE164` can synthesise an entry for anything not listed, so this is a
 * convenience list, not a limit.
 */
export const DIAL_CODES = [
  '+91', '+971', '+966', '+974', '+973', '+968', '+965',
  '+1', '+44', '+61', '+64', '+65', '+60', '+49', '+33',
] as const;

/**
 * Split a stored E.164 number back into a dial code and a national part.
 *
 * Longest known prefix wins. When nothing matches we still split rather than give
 * up: the form previously assumed `+91` for every number, so opening a `+971`
 * member produced a form that refused to save until the number was retyped as
 * Indian — an edit dead end for anyone not on an Indian mobile.
 */
export function splitE164(e164: string): { dialCode: string; national: string } {
  const digits = e164.replace(/\D/g, '');
  const known = [...DIAL_CODES]
    .sort((a, b) => b.length - a.length)
    .find((code) => digits.startsWith(code.slice(1)) && digits.length > code.length - 1);
  if (known) return { dialCode: known, national: digits.slice(known.length - 1) };

  // Unknown code: assume a 10-digit subscriber number where that is possible, so
  // the pair always recombines into exactly what was stored.
  if (digits.length > 10) {
    return { dialCode: `+${digits.slice(0, digits.length - 10)}`, national: digits.slice(-10) };
  }
  return { dialCode: DEFAULT_DIAL_CODE, national: digits };
}

/** Pre-fill the form from an existing member, for the edit flow. */
export function memberToForm(m: Member): MemberFormDraft {
  const { dialCode, national } = splitE164(m.phone);
  return {
    fullName: m.fullName,
    dialCode,
    phone: national,
    email: m.email ?? '',
    gender: m.gender ?? '',
    dateOfBirth: m.dateOfBirth ?? '',
    address: m.address ?? '',
    emergencyName: m.emergencyName ?? '',
    emergencyPhone: m.emergencyPhone ?? '',
    joinedOn: m.joinedOn,
    notes: m.notes ?? '',
    batch: memberBatch(m) ?? '',
  };
}

/** The boxes of "Edit member", each tidied as validateMember saves it. A number that is not whole stays as typed. PURE. */
function tidyMemberForm(f: MemberFormDraft) {
  return {
    fullName: normalizeName(f.fullName),
    phone: normalizePhone(f.dialCode, f.phone)?.e164 ?? `${f.dialCode} ${f.phone}`,
    email: f.email.trim() || null,
    gender: f.gender === 'male' || f.gender === 'female' || f.gender === 'other' ? f.gender : null,
    dateOfBirth: f.dateOfBirth.trim() || null,
    address: f.address.trim() || null,
    emergencyName: normalizeName(f.emergencyName) || null,
    emergencyPhone: f.emergencyPhone.trim() ? (emergencyNumber(f.emergencyPhone) ?? f.emergencyPhone) : null,
    joinedOn: f.joinedOn,
    notes: f.notes.trim() || null,
    batch: normalizeBatch(f.batch),
  } satisfies Partial<MemberDraft>;
}

/**
 * member-edit-own-fields: what "Edit member" saves: only the details this person changed since the form opened
 * (ownChanges.ts). `opened` is the member at that moment, `value` what validateMember made of the boxes now. A detail that
 * is the same after tidying (an extra space) is not in the answer. A box emptied on purpose is there as null.
 * `allBranches`: only when this person may set it. `tried`: the details an earlier tap on "Save changes" sent from this
 * open form; they are sent again, as the form shows them. PURE.
 */
export function memberEditPatch(
  opened: Member,
  value: MemberFields,
  now: { allBranches?: boolean; passCompany: string | null },
  tried: readonly (keyof MemberDraft)[] = [],
): Partial<MemberDraft> {
  const was: Partial<MemberDraft> = {
    ...tidyMemberForm(memberToForm(opened)),
    allBranches: opened.allBranches === true,
    passCompany: passCompanyOf(opened),
  };
  // The form saves the gym's own spelling of a batch: the same batch spelled another way was not changed here.
  if (batchKey(was.batch) === batchKey(value.batch)) was.batch = value.batch;
  const shown: Partial<MemberDraft> = { ...value, ...now };
  const out = ownChanges(was, shown);
  for (const k of tried) if (k in shown) Object.assign(out, { [k]: shown[k] });
  return out;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Validate a form draft into a persistable `MemberDraft`, or name the one field at
 * fault. Only name, phone and join date are required — a front desk signing someone
 * up mid-rush must not be blocked on an email address nobody has.
 */
export function validateMember(form: MemberFormDraft, today: DateISO): MemberValidation {
  // UAT A-28 (30 Oct 2026): the desk saw one wrong box per press. Every wrong box is now named at
  // once (`all`); `field`/`message` stay the first one, so older callers behave as before.
  const errs: MemberFieldError[] = [];
  const fullName = normalizeName(form.fullName);
  if (fullName.length < 2) {
    errs.push({ field: 'fullName', message: 'Type the member’s name.' });
  } else if (fullName.length > NAME_MAX) {
    errs.push({ field: 'fullName', message: `The name can be at most ${NAME_MAX} letters.` });
  }

  const phone = normalizePhone(form.dialCode, form.phone);
  if (!phone) {
    // UAT A-25: an empty box is not a "wrong" number.
    errs.push({
      field: 'phone',
      message: form.phone.trim() ? 'This mobile number looks wrong. Check it and type it again.' : 'Type their mobile number.',
    });
  }

  const emailRaw = form.email.trim();
  if (emailRaw && !EMAIL_RE.test(emailRaw)) {
    errs.push({ field: 'email', message: 'That email address doesn’t look right.' });
  }

  const dobRaw = form.dateOfBirth.trim();
  if (dobRaw && !isValidDateISO(dobRaw)) {
    errs.push({ field: 'dateOfBirth', message: 'Date of birth must be a real date.' });
  } else if (dobRaw && dobRaw > today) {
    errs.push({ field: 'dateOfBirth', message: 'Date of birth can’t be in the future.' });
  }

  if (!isValidDateISO(form.joinedOn)) {
    errs.push({ field: 'joinedOn', message: 'Joining date must be a real date.' });
  }

  const emergencyRaw = form.emergencyPhone.trim();
  let emergencyPhone: string | null = null;
  if (emergencyRaw) {
    emergencyPhone = emergencyNumber(emergencyRaw);
    if (emergencyPhone === null) {
      errs.push({
        field: 'emergencyPhone',
        message: 'This emergency number looks wrong. Type a 10-digit mobile number, or a landline with its area code, like 011 2345 6789.', // member-words
      });
    }
  }

  const batch = normalizeBatch(form.batch);
  if (batch !== null && batch.length > BATCH_MAX) {
    errs.push({ field: 'batch', message: `The batch name can be at most ${BATCH_MAX} letters.` });
  }

  if (errs.length > 0 || !phone) {
    const first = errs[0];
    return { ok: false, field: first.field, message: first.message, all: errs };
  }

  const gender = form.gender === 'male' || form.gender === 'female' || form.gender === 'other'
    ? form.gender
    : null;

  return {
    ok: true,
    value: {
      fullName,
      phone: phone.e164,
      email: emailRaw || null,
      gender,
      dateOfBirth: dobRaw || null,
      address: form.address.trim() || null,
      emergencyName: normalizeName(form.emergencyName) || null,
      emergencyPhone,
      joinedOn: form.joinedOn,
      notes: form.notes.trim() || null,
      batch,
    },
  };
}

/**
 * Find an existing member with this phone number, excluding `selfId` when editing.
 * Two rows for one person split their payment history in half and are the single
 * most common way a gym roster rots, so the caller blocks the save on a hit.
 */
export function findDuplicatePhone(
  members: readonly Member[],
  phoneE164: string,
  selfId?: string,
): Member | null {
  return members.find((m) => m.phone === phoneE164 && m.id !== selfId) ?? null;
}

// ---------------------------------------------------------------- search

/**
 * Is what the desk typed part of this stored number? One rule for every page that finds a person by number
 * (desk-day-fixes, 24 Dec 2026: "098765 43210" pasted from a phone found nobody). Fewer than 3 digits never match.
 * A 0, +91 or 0091 in front does not matter. "0123" and "0987" look for these 4 digits only: receipt numbers end like this, and "123"
 * would find people who have nothing to do with it. PURE.
 */
export function numberHit(stored: string, query: string): boolean {
  const d = onlyDigits(query);
  if (d.length < 3) return false;
  const has = onlyDigits(stored);
  const tries = [d];
  if (/^0[6-9]\d{4,}$/.test(d)) tries.push(d.slice(1));
  if (d.length >= 12 && d.startsWith('00')) tries.push(d.slice(2));
  if (d.length >= 11) tries.push(d.slice(-10));
  return tries.some((x) => has.includes(x));
}

/**
 * Does this member match what the owner typed? Matches on name (any word prefix)
 * and on phone digits, so both "riya" and the last four digits of a number find
 * the same person — the two things a front desk actually searches by.
 */
export function matchesQuery(member: Member, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  if (numberHit(member.phone, q)) return true;
  // R-1398 (D-26): the member card says "show it at the desk"; its whole number ("4821 0937") finds the member.
  if (!/\p{L}|@/u.test(q) && onlyDigits(q).length === 8 && memberNumber(member.id).replace(' ', '') === onlyDigits(q)) return true;

  const name = member.fullName.toLowerCase();
  if (name.includes(q)) return true;
  if (member.email && member.email.toLowerCase().includes(q)) return true;
  return false;
}

/**
 * What an empty Members list says (R-540, 14 Nov 2026). Before, only a search or a batch counted as "narrowed": an
 * empty chip list (Expiring, Has dues, a home tile's list) said "No members yet" in a gym full of members.
 *  - 'search'      a search found nobody
 *  - 'batch'       a batch holds nobody (with or without a chip)
 *  - 'filter'      a chip or a home tile's list holds nobody
 *  - 'no-members'  nothing is picked and the list is empty: the gym really has no members yet
 * Every case but the last offers "Show all members", which clears the search, the batch and the chip. PURE.
 */
export type EmptyMembersCase = 'search' | 'batch' | 'filter' | 'no-members';

export function emptyMembersCase(o: { query: string; batchPicked: boolean; filterPicked: boolean }): EmptyMembersCase {
  if (o.query.trim()) return 'search';
  if (o.batchPicked) return 'batch';
  if (o.filterPicked) return 'filter';
  return 'no-members';
}
