/**
 * R-893 (owner, 4 Dec 2026): the day the rest of a fee is paid ("pay-by day", `dueOn` on the membership), and the
 * staff "Due amount reminders" card. Design: docs/designs/R-893.md sections 4 and 6. PURE.
 *
 *  - dueState: one rule for every reader. With a pay-by day: before it "coming", on it "today", after it "late" (the
 *    day wins over "not started": the member promised a day). Without one (old sales, imports, approvals): the old
 *    rule, late from the plan's start.
 *  - The card is built LIVE from the gym's records each time it opens (never from the alert's stored words): one row
 *    per member with an unpaid, not cancelled plan due that day, who has not left, and whose reminder is not snoozed
 *    past today. The gym_alerts row (kind fee_due, 9:30 am India time, supabase 0126) is only the trigger.
 *  - "Remind me later" snoozes one plan for the whole gym: dueSnoozeUntil (+ who and when) on the membership record.
 *    The day is tomorrow at the earliest, at most 15 days ahead, never after the plan's last day.
 *  - The browser push is ALWAYS a count, even for one member (it can show on a locked screen).
 */
import type { DateISO, Member, Membership, Paise, Payment } from '../types';
import { addDays, diffDays, isValidDateISO, partsOf } from './dates';
import { unpaidForMembership } from './membership';

export type DueStateKind = 'paid' | 'coming' | 'today' | 'late' | 'not_started';

export interface DueState {
  unpaidP: Paise;
  dueOn: DateISO | null;
  state: DueStateKind;
  lateDays: number;
  lateFrom: DateISO | null;
}

/** The R-893 fields on a membership record (all optional: older sales have none). */
export interface DueFields {
  discountReason?: string | null;
  dueOn?: DateISO | null;
  dueSetBy?: string | null;
  dueSetByName?: string | null;
  dueSetAt?: number | null;
  dueMoves?: number | null;
  dueSnoozeUntil?: DateISO | null;
  dueSnoozedBy?: string | null;
  dueSnoozedByName?: string | null;
  dueSnoozedAt?: number | null;
}

const fields = (m: Membership): DueFields => m as Membership & DueFields;

/** The pay-by day of a plan, or null (none, or not a real day). */
export function dueOnOf(m: Membership): DateISO | null {
  const d = fields(m).dueOn;
  return typeof d === 'string' && isValidDateISO(d) ? d : null;
}

/** One plan's due state. PURE. */
export function dueState(m: Membership, payments: readonly Payment[], today: DateISO): DueState {
  const unpaidP = unpaidForMembership(m, payments);
  const dueOn = dueOnOf(m);
  if (unpaidP <= 0) return { unpaidP: 0, dueOn, state: 'paid', lateDays: 0, lateFrom: null };
  if (dueOn) {
    if (today < dueOn) return { unpaidP, dueOn, state: 'coming', lateDays: 0, lateFrom: null };
    if (today === dueOn) return { unpaidP, dueOn, state: 'today', lateDays: 0, lateFrom: null };
    return { unpaidP, dueOn, state: 'late', lateDays: diffDays(dueOn, today), lateFrom: dueOn };
  }
  if (today < m.startsOn) return { unpaidP, dueOn: null, state: 'not_started', lateDays: 0, lateFrom: null };
  return { unpaidP, dueOn: null, state: 'late', lateDays: diffDays(m.startsOn, today), lateFrom: m.startsOn };
}

/** Is this plan's reminder snoozed on `today`? (Snoozed until a day: hidden before it, back on it.) PURE. */
export function snoozedOn(m: Membership, today: DateISO): boolean {
  const s = fields(m).dueSnoozeUntil;
  return typeof s === 'string' && isValidDateISO(s) && s > today;
}

export interface FeeDueRow {
  memberId: string;
  /** The first due plan (the row's key). */
  membershipId: string;
  /** R-893 G5 B3: EVERY plan of this member that puts them on the card today; "Remind me later" moves them all. */
  membershipIds: string[];
  name: string;
  phone: string | null;
  /** The earliest last day of those plans: the snooze calendar never goes past it. */
  endsOn: DateISO;
}

export interface FeeDueList {
  day: DateISO;
  rows: FeeDueRow[];
  /** Every member due that day (for "See all N in Dues"). */
  total: number;
}

/** The most rows the card shows; the rest are in Money -> Dues. */
export const FEE_DUE_MAX_ROWS = 10;

/**
 * The card's rows for `today`: plans due today (pay-by day = today), or whose snooze ends today on a plan that is
 * due or late; unpaid, not cancelled, member not left; one row per member; sorted by name. PURE.
 */
export function feeDueRows(o: {
  members: readonly Member[];
  memberships: readonly Membership[];
  payments: readonly Payment[];
  today: DateISO;
  max?: number;
}): FeeDueList {
  const byId = new Map(o.members.map((m) => [m.id, m]));
  const seen = new Map<string, FeeDueRow>();
  for (const ms of o.memberships) {
    if (ms.cancelled) continue;
    const who = byId.get(ms.memberId);
    if (!who || who.archived) continue;
    const st = dueState(ms, o.payments, o.today);
    if (!st.dueOn) continue;
    const snooze = fields(ms).dueSnoozeUntil;
    const backToday = typeof snooze === 'string' && snooze === o.today && (st.state === 'today' || st.state === 'late');
    if (!(st.state === 'today' || backToday)) continue;
    if (snoozedOn(ms, o.today)) continue;
    const had = seen.get(who.id);
    if (had) {
      had.membershipIds.push(ms.id);
      if (ms.endsOn < had.endsOn) had.endsOn = ms.endsOn;
      continue;
    }
    const phone = typeof who.phone === 'string' && who.phone.trim() ? who.phone.trim() : null;
    seen.set(who.id, { memberId: who.id, membershipId: ms.id, membershipIds: [ms.id], name: who.fullName, phone, endsOn: ms.endsOn });
  }
  const all = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name) || a.memberId.localeCompare(b.memberId));
  return { day: o.today, rows: all.slice(0, o.max ?? FEE_DUE_MAX_ROWS), total: all.length };
}

/** The furthest a reminder may be moved, in days. */
export const SNOOZE_MAX_DAYS = 15;

/** The days "Remind me later" may pick: tomorrow .. 15 days, never after the plan's last day; null when none. PURE. */
export function snoozeRange(today: DateISO, endsOn: DateISO): { from: DateISO; to: DateISO } | null {
  const from = addDays(today, 1);
  const cap = addDays(today, SNOOZE_MAX_DAYS);
  const to = endsOn < cap ? endsOn : cap;
  return to >= from ? { from, to } : null;
}

/** May this day be picked? PURE. */
export function snoozeAllowed(day: DateISO, today: DateISO, endsOn: DateISO): boolean {
  const r = snoozeRange(today, endsOn);
  return !!r && isValidDateISO(day) && day >= r.from && day <= r.to;
}

/**
 * The plan with its reminder moved to `day`, and who did it. Kept as written only in a browser-only gym; online, the
 * server stamps who and when from the signed-in person and ignores these values (0127, R-893 G5 B1). PURE.
 */
export function applySnooze(m: Membership, day: DateISO, who: { id: string | null; name: string | null }, now: number): Membership {
  return { ...m, dueSnoozeUntil: day, dueSnoozedBy: who.id, dueSnoozedByName: who.name, dueSnoozedAt: now, updatedAt: now } as Membership;
}

/** A new pay-by day (a part payment, "Change pay-by day") clears any snooze, so the new day rings again. PURE. */
export function withNewDueOn(m: Membership, dueOn: DateISO | null, now: number): Membership {
  const next = { ...m, dueOn, updatedAt: now } as Membership & DueFields;
  next.dueSnoozeUntil = null;
  next.dueSnoozedBy = null;
  next.dueSnoozedByName = null;
  next.dueSnoozedAt = null;
  return next;
}

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

/** "Fri, 11 Dec". PURE. */
export function weekdayDay(d: DateISO): string {
  if (!isValidDateISO(d)) return '—';
  const { year, month, day } = partsOf(d);
  const wd = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return `${DAY_SHORT[wd]}, ${day} ${MONTHS[month - 1]}`;
}

/** The browser push: a count only, for one member too. PURE. */
export function feeDuePushWords(n: number): string {
  return n === 1 ? '1 member has a fee due today.' : `${n} members have fees due today.`;
}

/** The card's title names the day, so a card read later is not stale. PURE. */
export function feeDueTitle(day: DateISO): string {
  return `Due amount reminders - due on ${weekdayDay(day)}`;
}

export const FEE_DUE_WORDS = {
  remindLater: 'Remind me later',
  noNumber: 'No number saved',
  pickDay: 'Remind me again on',
  undo: 'Undo',
  moved: 'Reminder for {name} moved to {day}.',
  seeAll: 'See all {n} in Dues',
  empty: 'Everyone due today has paid or been moved to another day.',
  prevMonth: 'Previous month',
  nextMonth: 'Next month',
  close: 'Close',
  badDay: 'Pick a day from tomorrow, within 15 days and before the plan ends.',
  failed: 'Could not move the reminder. Check the internet and try again.',
} as const;
