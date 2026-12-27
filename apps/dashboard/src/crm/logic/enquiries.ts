/**
 * Enquiries — people who asked about joining (a walk-in, a phone call) and have not joined yet
 * (Gym Panel step 5, 15 Oct 2026). Owners chase them by a follow-up date, the way GoGym4U and
 * GymBook do it: whoever is due today or overdue is the list they open every morning.
 *
 * PURE (no screen code, no storage): which bucket an enquiry sits in, the counts on the chips and
 * the home tile, the add-form checks, and the follow-up WhatsApp message.
 */

import { firstName } from '../shop/invite';
import { addDays, isValidDateISO, type DateISO } from './dates';
import { DEFAULT_DIAL_CODE, normalizeName, normalizePhone, numberHit } from './members';
import type { Enquiry, EnquiryDraft, EnquiryLostReason, EnquirySource } from '../types';
import { declinedOf } from './decline';

// ---------------------------------------------------------------- where they heard, why lost

/** Launch audit 3 Nov 2026 (owner side #8): where the person heard about the gym. */
export const ENQUIRY_SOURCES: readonly { value: EnquirySource; label: string }[] = [
  { value: 'walk-in', label: 'Walk-in' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'friend', label: 'Friend' },
  { value: 'google', label: 'Google' },
  { value: 'justdial', label: 'Justdial' },
  { value: 'other', label: 'Other' },
];

/** Why someone did not join. */
export const LOST_REASONS: readonly { value: EnquiryLostReason; label: string }[] = [
  { value: 'price', label: 'Price too high' },
  { value: 'distance', label: 'Too far' },
  { value: 'timings', label: 'Timings do not suit' },
  { value: 'other-gym', label: 'Joined another gym' },
  { value: 'just-asking', label: 'Was only asking' },
  { value: 'other', label: 'Other' },
];

export function sourceLabel(s: EnquirySource | null | undefined): string | null {
  return ENQUIRY_SOURCES.find((x) => x.value === s)?.label ?? null;
}

export function lostReasonLabel(r: EnquiryLostReason | null | undefined): string | null {
  return LOST_REASONS.find((x) => x.value === r)?.label ?? null;
}

/** A typed or picked source, or null for "not asked" / anything unknown. PURE. */
export function asSource(v: string | null | undefined): EnquirySource | null {
  return ENQUIRY_SOURCES.some((x) => x.value === v) ? (v as EnquirySource) : null;
}

export function asLostReason(v: string | null | undefined): EnquiryLostReason | null {
  return LOST_REASONS.some((x) => x.value === v) ? (v as EnquiryLostReason) : null;
}

export interface SourceRow {
  source: EnquirySource;
  label: string;
  total: number;
  joined: number;
}

/**
 * How many enquiries came from each source and how many of them joined, biggest source first.
 * Only enquiries with a source count; sources nobody named are left out. PURE.
 */
export function joinedBySource(list: readonly Enquiry[]): SourceRow[] {
  const rows: SourceRow[] = [];
  for (const s of ENQUIRY_SOURCES) {
    const mine = list.filter((e) => e.source === s.value);
    if (mine.length) rows.push({ source: s.value, label: s.label, total: mine.length, joined: mine.filter((e) => e.status === 'joined').length });
  }
  return rows.sort((a, b) => b.total - a.total || b.joined - a.joined);
}

/** "Instagram: 2 of 5 joined (40%)". PURE. */
export function sourceRowWords(r: SourceRow): string {
  return `${r.label}: ${r.joined} of ${r.total} joined (${Math.round((r.joined / r.total) * 100)}%)`;
}

// ---------------------------------------------------------------- buckets

export type EnquiryBucket = 'overdue' | 'today' | 'later' | 'joined' | 'lost';

/**
 * Where an enquiry sits today. Open ones go by their follow-up date: before today is overdue,
 * today is today, later (or no date at all) is later. Closed ones go by how they closed.
 */
export function enquiryBucket(e: Pick<Enquiry, 'status' | 'followUpOn'>, today: DateISO): EnquiryBucket {
  if (e.status === 'joined') return 'joined';
  if (e.status === 'lost') return 'lost';
  if (!e.followUpOn) return 'later';
  if (e.followUpOn < today) return 'overdue';
  if (e.followUpOn === today) return 'today';
  return 'later';
}

export type BucketCounts = Record<EnquiryBucket, number>;

export function bucketCounts(list: readonly Enquiry[], today: DateISO): BucketCounts {
  const counts: BucketCounts = { overdue: 0, today: 0, later: 0, joined: 0, lost: 0 };
  for (const e of list) counts[enquiryBucket(e, today)] += 1;
  return counts;
}

/** The number on the home tile and the default chip: overdue + due today. */
export function dueCount(list: readonly Enquiry[], today: DateISO): number {
  const c = bucketCounts(list, today);
  return c.overdue + c.today;
}

// ---------------------------------------------------------------- the chips

/**
 * R-995 item 6 (10 Dec prototype): a declined membership request has its own "Declined" chip; "Not interested" (lost)
 * keeps the people who said no themselves. A chip only: both stay in the one "lost" bucket, so the bell and Home
 * counts do not move.
 */
export type EnquiryFilter = 'due' | 'later' | 'joined' | 'lost' | 'declined' | 'all';

export const ENQUIRY_FILTERS: readonly EnquiryFilter[] = ['due', 'later', 'joined', 'lost', 'declined', 'all'];

/**
 * R-687 (code review 30 Nov): the chip an address asks for (/enquiries/<chip>); anything else is no chip, and the
 * page starts on "Follow up today". PURE.
 */
export function enquiryFilterFrom(seg: string | undefined): EnquiryFilter | undefined {
  return ENQUIRY_FILTERS.find((f) => f === seg);
}

/** R-687: the Enquiries address whose first chip shows an enquiry in this bucket. PURE. */
export function enquiriesPath(b: EnquiryBucket | 'all'): string {
  if (b === 'overdue' || b === 'today') return '/enquiries';
  return `/enquiries/${b}`;
}

/**
 * R-687 G5 (30 Nov 2026): the Enquiries address that opens on All with this name in the search box (a bell card,
 * the Assistant's "Enquiry saved"). A chip goes stale: tomorrow a "Later" enquiry is in "Follow up today". PURE.
 */
export function enquiriesFindPath(name: string): string {
  return `/enquiries/find/${encodeURIComponent(name.trim())}`;
}

/** R-687 G5: the search box on Enquiries: part of the name, any case, or 3+ digits of the mobile number. PURE. */
export function matchesEnquiry(e: Pick<Enquiry, 'name' | 'phone'>, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (numberHit(e.phone, q)) return true;
  return e.name.toLowerCase().includes(q);
}

/**
 * R-687 code review 2 (30 Nov 2026): what an empty search says. A card opened for a person who is not on the list any
 * more (the enquiry was deleted) must say so plainly, in their name, not show an empty page. PURE.
 */
export function enquirySearchEmpty(query: string, fromCard = false): string {
  const q = query.trim();
  if (!q || !fromCard) return `No enquiry matches ${q ? `“${q}”` : 'this search'}. Try part of a name, or the last four digits of their mobile number.`;
  // Code review 4 (30 Nov 2026): the bell says "The enquiry was deleted." for this card, so this page says the same,
  // and still says where to look (most often the person became a member).
  return `${q}'s enquiry is no longer in Enquiries: it was deleted, or the name on it was changed. To see whether ${q} is a member, look in Members.`;
}

/** R-687 G5 round 4: the button under that line, which opens Members with the name searched. PURE. */
export function enquiryGoneButton(query: string): string {
  return `Look for ${query.trim()} in Members`;
}

const FILTER_BUCKETS: Record<EnquiryFilter, readonly EnquiryBucket[]> = {
  due: ['overdue', 'today'],
  later: ['later'],
  joined: ['joined'],
  lost: ['lost'],
  declined: ['lost'],
  all: ['overdue', 'today', 'later', 'joined', 'lost'],
};

/** R-995 item 6: a lost enquiry is on "Declined" when the desk declined it as a request, else on "Not interested". */
function inFilter(e: Pick<Enquiry, 'status' | 'followUpOn' | 'declined'>, filter: EnquiryFilter, today: DateISO): boolean {
  if (!FILTER_BUCKETS[filter].includes(enquiryBucket(e, today))) return false;
  if (filter === 'lost') return !declinedOf(e);
  if (filter === 'declined') return !!declinedOf(e);
  return true;
}

export function filterCounts(list: readonly Enquiry[], today: DateISO): Record<EnquiryFilter, number> {
  const c = bucketCounts(list, today);
  const declined = list.filter((e) => inFilter(e, 'declined', today)).length;
  return {
    due: c.overdue + c.today,
    later: c.later,
    joined: c.joined,
    lost: c.lost - declined,
    declined,
    all: list.length,
  };
}

const BUCKET_ORDER: Record<EnquiryBucket, number> = { overdue: 0, today: 1, later: 2, joined: 3, lost: 4 };

/**
 * The enquiries a chip shows, in calling order: open ones by follow-up date (the longest overdue
 * first, no date last), closed ones newest first. Ties go to whoever asked first.
 */
export function filterEnquiries(list: readonly Enquiry[], filter: EnquiryFilter, today: DateISO): Enquiry[] {
  return list
    .filter((e) => inFilter(e, filter, today))
    .sort((a, b) => {
      const ba = enquiryBucket(a, today);
      const bb = enquiryBucket(b, today);
      if (ba !== bb) return BUCKET_ORDER[ba] - BUCKET_ORDER[bb];
      if (ba === 'joined' || ba === 'lost') return b.updatedAt - a.updatedAt || b.createdAt - a.createdAt;
      if (a.followUpOn !== b.followUpOn) {
        if (!a.followUpOn) return 1;
        if (!b.followUpOn) return -1;
        return a.followUpOn < b.followUpOn ? -1 : 1;
      }
      return a.createdAt - b.createdAt;
    });
}

// ---------------------------------------------------------------- follow-up date

export interface FollowUpPick {
  label: string;
  date: DateISO;
}

/** The quick picks on "Dobara call kab": tomorrow, 3 days, a week. */
export function followUpPicks(today: DateISO): FollowUpPick[] {
  return [
    { label: 'Tomorrow', date: addDays(today, 1) },
    { label: 'In 3 days', date: addDays(today, 3) },
    { label: 'In a week', date: addDays(today, 7) },
  ];
}

// ---------------------------------------------------------------- the add form

export interface EnquiryFormDraft {
  name: string;
  dialCode: string;
  phone: string;
  interest: string;
  followUpOn: string;
}

export type EnquiryField = keyof EnquiryFormDraft;

export type EnquiryValidation =
  | { ok: true; value: EnquiryDraft }
  | { ok: false; field: EnquiryField; message: string };

const NAME_MAX = 80;
const INTEREST_MAX = 200;

/** A blank add form: +91, follow-up tomorrow. */
export function emptyEnquiryForm(today: DateISO): EnquiryFormDraft {
  return { name: '', dialCode: DEFAULT_DIAL_CODE, phone: '', interest: '', followUpOn: addDays(today, 1) };
}

/** Check the add form; name the one field at fault. */
export function validateEnquiry(form: EnquiryFormDraft, today: DateISO): EnquiryValidation {
  const name = normalizeName(form.name);
  if (name.length < 2) {
    return { ok: false, field: 'name', message: 'Type their name.' };
  }
  if (name.length > NAME_MAX) {
    return {
      ok: false,
      field: 'name',
      message: `The name can be at most ${NAME_MAX} letters.`,
    };
  }

  const phone = normalizePhone(form.dialCode, form.phone);
  if (!phone) {
    // UAT A-25 (30 Oct 2026): an empty box is not a "wrong" number.
    const message = form.phone.trim() ? 'This mobile number looks wrong. Check it and type it again.' : 'Type their mobile number.';
    return { ok: false, field: 'phone', message };
  }

  const interest = form.interest.trim().replace(/\s+/g, ' ');
  if (interest.length > INTEREST_MAX) {
    return {
      ok: false,
      field: 'interest',
      message: `Use at most ${INTEREST_MAX} letters.`,
    };
  }

  const followRaw = form.followUpOn.trim();
  if (followRaw && !isValidDateISO(followRaw)) {
    return { ok: false, field: 'followUpOn', message: 'Pick a real date.' };
  }
  if (followRaw && followRaw < today) {
    return {
      ok: false,
      field: 'followUpOn',
      message: 'The follow-up date can’t be in the past.',
    };
  }

  return {
    ok: true,
    value: { name, phone: phone.e164, interest: interest || null, followUpOn: followRaw || null },
  };
}

/**
 * An OPEN enquiry already on this number, so the add form can warn ("already asked on…").
 * A warning, not a block: the same person can ask twice, or share a number with family.
 */
export function findOpenDuplicate(list: readonly Enquiry[], phoneE164: string, selfId?: string): Enquiry | null {
  return list.find((e) => e.status === 'open' && e.phone === phoneE164 && e.id !== selfId) ?? null;
}

// ---------------------------------------------------------------- the WhatsApp message

/** The server keeps this many letters of a note about a web question (0123). */
const PAGE_NOTE_MAX = 200;
const QUOTE_MAX = 160;

/** A long question goes back as its first words and "…", never cut inside a word. PURE. */
function shortQuote(question: string): string {
  const q = question.replace(/\s+/g, ' ').trim();
  if (q.length <= QUOTE_MAX && !q.endsWith('…')) return q;
  const cut = q.slice(0, QUOTE_MAX);
  const space = cut.lastIndexOf(' ');
  return `${(space > 0 ? cut.slice(0, space) : cut.replace(/…$/, '')).replace(/[\s,;:.]+$/, '')}…`;
}

/**
 * What the person asked, in words for that person. The server writes its own notes for the desk in `interest`
 * ("Joined online: Monthly, starts 20 Oct. Pays at the desk.", 0080, 0081, 0089, 0094, 0123, 0167): they never go out
 * to the person (C-37). A question on the web page is their own words, so it is said back to them.
 */
function askedWords(e: Pick<Enquiry, 'interest' | 'pageAsk'>, gymName: string): string {
  const note = e.interest?.trim();
  if (!note) return `you asked about ${gymName}.`;
  // The note keeps only the first letters of a long question; the whole one stands beside it.
  const inNote = /^(?:Asked|Chat) on your web page: ([\s\S]+)$/.exec(note)?.[1]?.trim();
  const whole = typeof e.pageAsk?.question === 'string' ? e.pageAsk.question.trim() : '';
  const question = inNote ? shortQuote(whole || (note.length >= PAGE_NOTE_MAX ? `${inNote}…` : inNote)) : '';
  if (question) return `you asked us on our web page: “${question}”`;
  if (note.startsWith('Joined online: ')) return `you asked to join ${gymName}.`;
  if (note.startsWith('Free trial online: ')) return `you asked for a free trial at ${gymName}.`;
  if (/^(?:Chatted on your web page|Best time to train: |Says they are a member\.)/.test(note)) return `you asked about ${gymName}.`;
  return `you asked about ${gymName} (${note}).`;
}

/**
 * The follow-up message, polite and short, signed by the gym. The owner
 * can edit it in WhatsApp before sending.
 */
export function followUpMessage(e: Pick<Enquiry, 'name' | 'interest' | 'pageAsk'>, gym: { name: string }): string {
  const n = firstName(e.name);
  const gymName = gym.name.trim() || 'our gym';
  const hello = n ? `Hi ${n},` : 'Hi,';
  return [
    `${hello} ${askedWords(e, gymName)}`,
    // Somebody who says that they are a member already does not "start this week".
    e.interest?.trim().startsWith('Says they are a member.')
      ? 'How can we help you? Reply here, or come to the gym.'
      : 'Would you like to start this week? Reply here if you have any questions, or come to the gym.',
    `– ${gym.name.trim() || 'Your gym'}`,
  ].join('\n');
}
