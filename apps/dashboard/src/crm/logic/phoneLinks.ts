/**
 * "Numbers to confirm" on Today (0048, security fix R-287) - the PURE half for the admin panel.
 *
 * A member who checks in with the gym's poster types the mobile number the gym has for them, once.
 * Since 0048 the server no longer trusts that number by itself (anyone with the poster could type a
 * member's number and see their plan): it keeps a request, and the desk says whether the number is
 * really that person's (owner_phone_links / owner_decide_phone_link). Yes links the app member to the
 * number and checks them in for today (R-687 round 5: that first trip to the desk is a visit too); their
 * next tap on Check in then finds today's visit. Owner and front desk alike.
 */

import type { Member } from '../types';
import { dateISOFromEpoch, type DateISO } from './dates';
import { formatPhone } from './members';

export type PhoneLinkStatus = 'pending' | 'approved' | 'declined';

export interface PhoneLinkRow {
  id: string;
  /** The member on the gym's list (crm member id) whose number was typed. */
  rosterId: string;
  /** "+919829048001". */
  phone: string;
  status: PhoneLinkStatus;
  /** The name on the gym's list ("A member" when the server has none). */
  memberName: string;
  /** The name the person gave in the member app ('' when none). */
  appName: string;
  createdAt: number;
  decidedAt: number | null;
  decidedBy: string | null;
}

/** What the card says when the server has no name for the member. */
const NO_NAME = 'A member'; // member-words

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const ms = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** One row of owner_phone_links; null when it is not one. PURE. */
export function phoneLinkRowFrom(v: unknown): PhoneLinkRow | null {
  if (!isObj(v)) return null;
  const id = str(v.id);
  const rosterId = str(v.rosterId);
  const phone = str(v.phone);
  const status = v.status === 'pending' || v.status === 'approved' || v.status === 'declined' ? v.status : null;
  if (!id || !rosterId || !phone || !status) return null;
  return {
    id,
    rosterId,
    phone,
    status,
    memberName: str(v.memberName) || NO_NAME,
    appName: str(v.appName),
    createdAt: ms(v.createdAt) ?? 0,
    decidedAt: ms(v.decidedAt),
    decidedBy: str(v.decidedBy) || null,
  };
}

/** owner_phone_links' answer: the rows it can read, in the server's order. PURE. */
export function phoneLinkRowsFrom(raw: unknown): PhoneLinkRow[] {
  if (!Array.isArray(raw)) return [];
  const out: PhoneLinkRow[] = [];
  for (const v of raw) {
    const r = phoneLinkRowFrom(v);
    if (r) out.push(r);
  }
  return out;
}

/** Only the ones still waiting for the desk, oldest first: the card shows nothing else. PURE. */
export function pendingLinks(rows: readonly PhoneLinkRow[]): PhoneLinkRow[] {
  return rows.filter((r) => r.status === 'pending').sort((a, b) => a.createdAt - b.createdAt);
}

export const PHONE_LINK_WORDS = {
  title: 'Numbers to confirm', // member-words
  // R-653 (Q3 = A): the desk confirms only with the person in front of them; the app shows them "First check-in: go
  // to the front desk and ask them to confirm your mobile number." (CheckInScreen). Fresh-reader check: the button
  // named, one meaning of "check" only, what to do when they are not there.
  why: 'Tap “Yes, it’s theirs” only when the member is at the desk with you. Ask them to open the MettleUp app: it says “go to the front desk and ask them to confirm your mobile number”. This stops people using someone else’s number. Not at the desk? Leave it for later.', // member-words
  // R-1259: the app user's first name is not the first name of anyone here with this number.
  otherName: 'The names are different. Before you tap “Yes, it’s theirs”, ask this person for their full name and their mobile number. If they are not the member on this line, tap “No”.', // member-words
  yes: 'Yes, it’s theirs', // member-words
  no: 'No', // member-words
  working: 'Saving…', // member-words
  failed: 'Could not save. Check the internet and try again.', // member-words
  // R-687 round 5 (review 2): the Yes is saved but today's visit is not; the row is gone, so this is a short notice.
  visitFailed: 'Number saved, but the visit was not. Check them in from their page.', // member-words
} as const;

/** The row's first line: "Asha Verma · +91 98290 48001". PURE. */
export function linkWho(r: Pick<PhoneLinkRow, 'memberName' | 'phone'>): string {
  return `${r.memberName} · ${formatPhone(r.phone)}`;
}

/** The row's question: who typed it, and is it theirs. PURE. */
export function linkQuestion(r: Pick<PhoneLinkRow, 'appName'>): string {
  return r.appName
    ? `The app user “${r.appName}” typed this number at check-in. Is it their number?` // member-words
    : 'Someone in the app typed this number at check-in. Is it their number?'; // member-words
}

/** Plain words for the server's refusal of a yes / no. PURE. */
export function linkErrorWords(err: unknown): string {
  const text = isObj(err) ? str(err.message) : err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  if (/\bALREADY_DECIDED\b/.test(text)) return 'Someone already answered this one. The list is up to date now.'; // member-words
  if (/\bGONE\b/.test(text)) return 'This one is no longer there. The list is up to date now.'; // member-words
  if (/\bSUSPENDED\b/.test(text)) return 'Your gym account is on hold, so this can’t be answered now.'; // member-words
  if (/\bBAD_KEY\b/.test(text)) return 'You have been signed out. Sign in again.'; // member-words
  return PHONE_LINK_WORDS.failed;
}

/** The server's first-name key (_first_name_key, 0023): the first word, letters only, lower case. PURE. */
function firstNameKey(name: string): string | null {
  const k = (name.trim().split(' ')[0] ?? '').toLowerCase().replace(/[^\p{L}\p{M}]/gu, '');
  return k || null;
}

/** The server's ten-digit number (_norm_phone, 0010); null when it is not an Indian mobile number. PURE. */
function phone10(raw: string): string | null {
  let d = raw.replace(/[^0-9]/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9][0-9]{9}$/.test(d) ? d : null;
}

/** Written with Latin letters only, or null when the name has no letters. PURE. */
function inLatin(name: string): boolean | null {
  const k = firstNameKey(name);
  return k === null ? null : /^\p{Script=Latin}+$/u.test(k.normalize('NFC'));
}

/**
 * True when the desk must look twice (R-1259): the app user's first name is not the first name of the member on the
 * request, nor of any other member here with this number (a family shares one). PURE.
 * False when there is nothing to compare: no name in the app, "A member", or one name in Hindi letters and the other in
 * English ones.
 */
export function linkOtherName(
  r: Pick<PhoneLinkRow, 'phone' | 'appName' | 'memberName'>,
  members: readonly Pick<Member, 'fullName' | 'phone' | 'archived'>[],
): boolean {
  const fk = firstNameKey(r.appName);
  if (!fk || r.memberName === NO_NAME) return false;
  const ph = phone10(r.phone);
  const names = [r.memberName, ...members.filter((m) => !m.archived && ph !== null && phone10(m.phone) === ph).map((m) => m.fullName)];
  const same = names.filter((n) => inLatin(n) === inLatin(r.appName));
  return same.length === names.length && same.every((n) => firstNameKey(n) !== fk);
}

/**
 * Who the desk's Yes checks in (R-687 round 5, review 1 and 3), or null for nobody. PURE.
 *  - The person the server links on that Yes (_sure_roster, 0105): of the gym's members (not archived) with this
 *    number, the ONE whose first name is the app user's, else the only one on the number, else nobody. A shared
 *    number never gives the visit to the wrong person (the request names the oldest one on it).
 *  - Only for a number typed today: the poster sends them to the desk at once, so an older one may be answered when
 *    they are not here (the card asks the desk to leave those for later).
 */
export function linkVisitor(
  r: Pick<PhoneLinkRow, 'phone' | 'appName' | 'createdAt'>,
  members: readonly Pick<Member, 'id' | 'fullName' | 'phone' | 'archived'>[],
  today: DateISO,
): string | null {
  if (dateISOFromEpoch(r.createdAt) !== today) return null;
  const ph = phone10(r.phone);
  if (!ph) return null;
  const on = members.filter((m) => !m.archived && phone10(m.phone) === ph);
  const fk = firstNameKey(r.appName);
  const named = fk ? on.filter((m) => firstNameKey(m.fullName) === fk) : [];
  if (named.length === 1) return named[0]!.id;
  if (on.length === 1) return on[0]!.id;
  return null;
}

/** What the desk's answer did: checked someone in, checked nobody in, or the check-in failed after the Yes. */
export type LinkAnswer = 'checked-in' | 'none' | 'check-in-failed';

/**
 * The desk answers one number (R-687 round 5, item 19f, 30 Nov 2026). The answer is stored first; a refusal
 * (someone already answered, signed out) reaches the card and checks nobody in. After a Yes, `visitor`
 * (linkVisitor) is checked in for today with the desk's own check-in (one visit per member per day, so a member
 * already in keeps one). A check-in that fails then leaves the Yes standing: it is logged and reported, so the
 * card can tell the desk to check them in from their page.
 */
export async function answerPhoneLink(
  r: Pick<PhoneLinkRow, 'id'>,
  decision: 'approved' | 'declined',
  deps: {
    decide: (id: string, d: 'approved' | 'declined') => Promise<unknown>;
    checkIn: (memberId: string) => Promise<void>;
    visitor: string | null;
  },
): Promise<LinkAnswer> {
  await deps.decide(r.id, decision);
  if (decision !== 'approved' || !deps.visitor) return 'none';
  try {
    await deps.checkIn(deps.visitor);
    return 'checked-in';
  } catch (e) {
    console.warn('[ForgeErr] numbers to confirm: check-in', e);
    return 'check-in-failed';
  }
}
