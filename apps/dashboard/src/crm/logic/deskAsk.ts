/**
 * R-1082 (change 1b, desk-adds-missing-member; design E14): a member whose verified number is not on the gym's list
 * taps "Ask the desk to add me" in the app. The gym server (member_ask_desk) keeps it as an ordinary enquiry with a
 * `deskAsk` block, and Today lists it under "Members not on your list" (ui/DeskAskCard.tsx) until the desk:
 *  - "Add as member": the usual Add member form, filled in, the number marked verified, then the plan;
 *  - "Open record": the number is on an old list record (a plan that ended too long ago): sell a plan there;
 *  - "Update number on this record" (OWNER only): a list member with the same name and another number, which the
 *    claim rule (supabase 0133 `_claim_recent_ok`, copied below) would link; never when an app member uses it;
 *  - "Close as not a member": the usual decline (logic/decline.ts), so the member is told in the app.
 * Owner and staff see the card, the same as "Add member" (build answer A1, 18 Dec 2026). A request that also has a
 * `selfJoin` block stays in "Joined online" (build answer B).
 *
 * PURE (no screen code, no storage): reading the block defensively, the waiting list, the same-name search, the claim
 * rule, what each row shows by role and state (the "render tests" of task 3.2 test this view-model, build answer D),
 * and the two saves written against the store's own save functions.
 */

import type { DateISO, Enquiry, EnquiryDeskAsk, EnquiryPatch, Member, MemberDraft, Membership } from '../types';
import { declinePatch, firstName, isAlreadyDone } from './decline';
import { addMonths } from './dates';
import { currentMembership } from './membership';
import { hasRealName } from './oneForm';
import { hasSelfJoinBlock } from './selfJoin';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);

/** The enquiry's desk request, or null for one the desk typed (or a damaged block: no time it was asked). PURE. */
export function deskAskOf(e: Pick<Enquiry, 'deskAsk'> | null | undefined): EnquiryDeskAsk | null {
  const x = e?.deskAsk as unknown;
  if (!isObj(x)) return null;
  const at = x.at;
  if (typeof at !== 'number' || !Number.isFinite(at) || at <= 0) return null;
  return {
    at,
    appMember: text(x.appMember),
    name: typeof x.name === 'string' && x.name.trim() ? x.name.replace(/\s+/g, ' ').trim().slice(0, 80) : null,
    oldRecord: text(x.oldRecord),
  };
}

export interface DeskAskWaiting {
  enquiry: Enquiry;
  ask: EnquiryDeskAsk;
}

/** Today's "Members not on your list": still open, with the block, not a "Become a member" request; newest first. PURE. */
export function waitingDeskAsks(enquiries: readonly Enquiry[] | null | undefined): DeskAskWaiting[] {
  const out: DeskAskWaiting[] = [];
  for (const enquiry of enquiries ?? []) {
    if (enquiry.status !== 'open') continue;
    // Build answer B: the join request wins; it stays in "Joined online".
    // One rule with "Needs you" and the bell (review fix): the block is an object, even a damaged one.
    if (hasSelfJoinBlock(enquiry)) continue;
    const ask = deskAskOf(enquiry);
    if (ask) out.push({ enquiry, ask });
  }
  return out.sort((a, b) => b.ask.at - a.ask.at || a.enquiry.id.localeCompare(b.enquiry.id));
}

/** The last 10 digits of a number ("+91 98765 43210" -> "9876543210"); '' for none. PURE. */
export function phoneKey(phone: string | null | undefined): string {
  return String(phone ?? '').replace(/\D/g, '').slice(-10);
}

/** First and last name, lower case, single spaces ("  sita  SHARMA " -> "sita|sharma"); null for no name. PURE. */
export function nameKey(name: string | null | undefined): string | null {
  const parts = String(name ?? '').toLowerCase().replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (parts.length === 0) return null;
  return `${parts[0]}|${parts[parts.length - 1]}`;
}

/** At most this many "You already have" lines per request. */
export const SAME_NAME_MAX = 3;

/**
 * List members with the same first and last name as the request (case and extra spaces ignored), not archived, with
 * ANOTHER number; at most 3, in list order. PURE.
 */
export function sameNameOthers(members: readonly Member[], enquiry: Pick<Enquiry, 'name' | 'phone'>): Member[] {
  const key = nameKey(enquiry.name);
  if (!key) return [];
  const phone = phoneKey(enquiry.phone);
  return members.filter((m) => !m.archived && nameKey(m.fullName) === key && phoneKey(m.phone) !== phone).slice(0, SAME_NAME_MAX);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The panel's copy of supabase 0133 `_claim_recent_ok` (review A4): may a verified number link this list member?
 * A pass member; or a plan (not cancelled) that ends on or after the day 12 months ago (India date); or no plan at all
 * and added to the list within the last 90 days. PURE.
 */
export function claimRecentOk(
  member: Pick<Member, 'id' | 'passCompany' | 'createdAt'>,
  memberships: readonly Pick<Membership, 'memberId' | 'endsOn' | 'cancelled'>[],
  today: DateISO,
  nowMs: number,
): boolean {
  if (String(member.passCompany ?? '').replace(/\s+/g, ' ').trim()) return true;
  const plans = memberships.filter((m) => m.memberId === member.id && !m.cancelled);
  if (plans.length > 0) {
    const lastEnd = plans.reduce((best, m) => (m.endsOn > best ? m.endsOn : best), plans[0]!.endsOn);
    return lastEnd >= addMonths(today, -12);
  }
  return typeof member.createdAt === 'number' && member.createdAt >= nowMs - 90 * DAY_MS;
}

/** An app member as the panel reads it (shop AppMember): only what the in-use rule needs. */
export interface AppMemberLite {
  memberId: string;
  phone: string | null;
  rosterId: string | null;
}

/** A number typed at the check-in poster (PhoneLinksCard's rows): only what the in-use rule needs. */
export interface PhoneLinkLite {
  rosterId: string;
  phone: string;
  status: string;
}

/**
 * Review S2: is this list record already used in the app on another phone? Linked to an app account, or an app member
 * matched to it or holding its number, or a poster number for it that was not declined. The asking member herself
 * never counts. PURE.
 */
export function recordInUse(
  member: Pick<Member, 'id' | 'phone' | 'appUserId'>,
  appMembers: readonly AppMemberLite[] | null | undefined,
  linkRows: readonly PhoneLinkLite[] | null | undefined,
  askingMember: string | null = null,
): boolean {
  if (text(member.appUserId)) return true;
  const phone = phoneKey(member.phone);
  const app = (appMembers ?? []).some(
    (a) => a.memberId !== askingMember && (a.rosterId === member.id || (phone !== '' && phoneKey(a.phone) === phone)),
  );
  if (app) return true;
  return (linkRows ?? []).some((l) => l.status !== 'declined' && (l.rosterId === member.id || (phone !== '' && phoneKey(l.phone) === phone)));
}

/** A list member's plan for the row's lines: none, running (or starting later), or ended. PURE. */
export type PlanLine = { kind: 'none' } | { kind: 'on' | 'ended'; planName: string; endsOn: DateISO };

export function planLineOf(memberId: string, memberships: readonly Membership[], today: DateISO): PlanLine {
  const current = currentMembership(memberships.filter((m) => m.memberId === memberId), today);
  if (!current) return { kind: 'none' };
  return { kind: current.endsOn >= today ? 'on' : 'ended', planName: current.planName, endsOn: current.endsOn };
}

/** What the same-name line offers: the owner's number change, the record's page, or nothing. */
export type SameNameAction = 'update' | 'open' | null;

export interface SameNameView {
  member: Member;
  plan: PlanLine;
  /** "This record is used in the app on another phone." (and never "Update number on this record"). */
  inUse: boolean;
  action: SameNameAction;
}

export interface DeskAskRowView {
  enquiry: Enquiry;
  ask: EnquiryDeskAsk;
  /** The list record that already has this number (design E1 `oldRecord`), when the panel has it. */
  oldRecord: Member | null;
  oldRecordPlan: PlanLine | null;
  /** "Add as member": only without an old record (review A4). */
  showAdd: boolean;
  sameName: SameNameView[];
  /** Offline: every button off, with the offline line (review A7). */
  buttonsOff: boolean;
}

/**
 * One row of the card, by role and state (design E14). Owner and staff see the same row; only the owner gets
 * "Update number on this record", and only under the claim rule and when no app member uses the record; the owner
 * gets "Open record" instead when the claim rule refuses it. PURE.
 */
export function deskAskRow(i: {
  row: DeskAskWaiting;
  members: readonly Member[];
  memberships: readonly Membership[];
  today: DateISO;
  nowMs: number;
  role: 'owner' | 'staff';
  offline: boolean;
  appMembers?: readonly AppMemberLite[] | null;
  linkRows?: readonly PhoneLinkLite[] | null;
}): DeskAskRowView {
  const { enquiry, ask } = i.row;
  const oldRecord = ask.oldRecord ? (i.members.find((m) => m.id === ask.oldRecord) ?? null) : null;
  const sameName = sameNameOthers(i.members, enquiry).map((member): SameNameView => {
    const inUse = recordInUse(member, i.appMembers, i.linkRows, ask.appMember);
    let action: SameNameAction = null;
    // Review fix: an app-member list that is still loading, failed to read or is off (null/undefined) is UNKNOWN, not
    // "nobody uses it": no "Update number on this record" then (an [] list is a real "none").
    const appMembersKnown = Array.isArray(i.appMembers);
    if (i.role === 'owner' && !inUse && appMembersKnown) action = claimRecentOk(member, i.memberships, i.today, i.nowMs) ? 'update' : 'open';
    return { member, plan: planLineOf(member.id, i.memberships, i.today), inUse, action };
  });
  return {
    enquiry,
    ask,
    oldRecord,
    oldRecordPlan: oldRecord ? planLineOf(oldRecord.id, i.memberships, i.today) : null,
    showAdd: oldRecord === null,
    sameName,
    buttonsOff: i.offline,
  };
}

/** The store's saves the card uses (store.tsx useCrm). */
export interface DeskAskSaves {
  updateEnquiry: (id: string, patch: EnquiryPatch) => Promise<unknown>;
  updateMember: (id: string, patch: Partial<MemberDraft>) => Promise<unknown>;
}

/**
 * The number-change line kept in the member's notes: always the spec's English words, whatever the desk's language
 * (review fix: notes are a shared record, read later by any desk). `oldPhone` and `date` come already formatted. PURE.
 */
export function numberChangeNote(oldPhone: string, date: string): string {
  return `Number changed from ${oldPhone} on ${date} after a request from the member app.`;
}

/** The member's notes with the number-change line added on its own line at the end. PURE. */
export function notesWithLine(notes: string | null | undefined, line: string): string {
  const before = String(notes ?? '').trim();
  return before ? `${before}\n${line}` : line;
}

/** An earlier change went through first, so the one of now was stopped: look at the screen before you tap again. */
export const LATE_SAVE_WORDS =
  'Your last change was saved just now (the internet came back). Check the screen before doing it again.';

/** R-1367 (A-34): how the refusal starts when a plan's last day is not the one the person saw. The new last day follows. */
export const PLAN_CHANGED_START = 'This plan was changed a moment ago.';
export const isPlanChanged = (e: unknown): boolean => e instanceof Error && e.message.startsWith(PLAN_CHANGED_START);

/** What the request card says when a save failed. Only "look at the screen first" is said as it is: "try again" would be wrong there. PURE. */
export function askSaveError(e: unknown): string {
  return e instanceof Error && e.message === LATE_SAVE_WORDS ? LATE_SAVE_WORDS : 'We could not save your change. Please try again.';
}

/**
 * "Update number on this record" -> "Change number": refused first (ALREADY_DONE, nothing saved) when another desk
 * already handled the request; then the record's number and its note line; then the request joined to that record.
 * The last step may find the request already closed by the gym server itself (the number change lets her in, which
 * closes her request, design E3): that is done, not a failure. `noteLine`: numberChangeNote (English).
 */
export async function changeNumberOnRecord(
  saves: DeskAskSaves,
  o: { enquiry: Pick<Enquiry, 'id' | 'phone'>; record: Pick<Member, 'id' | 'notes'>; noteLine: string },
): Promise<void> {
  await saves.updateEnquiry(o.enquiry.id, { onlyIfOpen: true });
  await saves.updateMember(o.record.id, { phone: o.enquiry.phone, notes: notesWithLine(o.record.notes, o.noteLine) });
  try {
    await saves.updateEnquiry(o.enquiry.id, { status: 'joined', memberId: o.record.id, onlyIfOpen: true });
  } catch (e) {
    if (!isAlreadyDone(e)) throw e;
  }
}

/**
 * Review fix (two desks, "Add as member"): the member form's `beforeSave` for a desk request, the same check the
 * "Joined online" form runs: refused (ALREADY_DONE, nothing saved) when another desk already handled the request.
 * Undefined for an enquiry without a desk request (the form saves as before).
 */
export function deskAskBeforeSave(
  saves: Pick<DeskAskSaves, 'updateEnquiry'>,
  enquiry: Pick<Enquiry, 'id' | 'deskAsk'>,
): (() => Promise<void>) | undefined {
  if (deskAskOf(enquiry) === null) return undefined;
  return async () => {
    await saves.updateEnquiry(enquiry.id, { onlyIfOpen: true });
  };
}

/**
 * After "Add as member" saved the member: the request joined to that member. For a desk request only while still
 * open; the gym server may already have closed it itself when her number reached the list (design E3), which is done,
 * not a failure. Any other enquiry: joined as before (no open check).
 */
export async function markEnquiryJoined(
  saves: Pick<DeskAskSaves, 'updateEnquiry'>,
  enquiry: Pick<Enquiry, 'id' | 'deskAsk'>,
  memberId: string,
): Promise<void> {
  if (deskAskOf(enquiry) === null) {
    await saves.updateEnquiry(enquiry.id, { status: 'joined', memberId });
    return;
  }
  try {
    await saves.updateEnquiry(enquiry.id, { status: 'joined', memberId, onlyIfOpen: true });
  } catch (e) {
    if (!isAlreadyDone(e)) throw e;
  }
}

/**
 * The internet is off when a saved person's request is to be marked joined (their plan waits on this device): tried again
 * every 10 seconds, for one hour, while the panel is open. Any other answer ends it. True = marked.
 */
export async function markJoinedLater(
  mark: () => Promise<void>,
  isOffline: (e: unknown) => boolean,
  wait: (ms: number) => Promise<unknown> = (ms) => new Promise((r) => setTimeout(r, ms)),
): Promise<boolean> {
  for (let i = 0; i < 360; i += 1) {
    await wait(10_000);
    try {
      await mark();
      return true;
    } catch (e) {
      if (isOffline(e)) continue;
      console.warn('[ForgeErr] request not marked joined after the internet came back', e);
      return false;
    }
  }
  return false;
}

/** "Close as not a member" -> "Close request": the usual decline, no reason, no note (refused when already handled). */
export async function closeAsNotMember(
  saves: Pick<DeskAskSaves, 'updateEnquiry'>,
  o: { enquiry: Pick<Enquiry, 'id'>; nowMs: number; byName: string | null },
): Promise<void> {
  await saves.updateEnquiry(o.enquiry.id, declinePatch({ reason: null, note: null, at: o.nowMs, byName: o.byName }));
}

/** R-1189 (design D7): what the card says after the desk's own answer was saved (English; drawn through t()). */
export const DESK_RESULT_WORDS = {
  changed: '{first} can now use the app as your member. We changed the number on the record.', // member-words
  closed: "You closed {first}'s request. They see it in their MettleUp app.", // member-words
  closedNoName: 'You closed this request. They see it in their MettleUp app.', // member-words
} as const;

/** The result line for this person; a request with no name ("App member") is closed without one. PURE. */
export function askResult(what: 'changed' | 'closed', name: string): { words: string; values: { first: string } } {
  const words = what === 'closed' && !hasRealName(name) ? DESK_RESULT_WORDS.closedNoName : DESK_RESULT_WORDS[what];
  return { words, values: { first: firstName(name) } };
}
