/**
 * Numbers for the gym owner (backlog "Numbers for the gym owner (analytics)", R-150 / R-168). PURE.
 *
 * Five tiles on Today, each with a small trend line, each opening the list behind it:
 *  - Renewals due    members whose plan runs out inside the window and is not renewed back-to-back
 *  - Fees due        what members still owe the gym (OWNER ONLY: a money total, permissions.ts)
 *  - Stopped coming  members with a running plan who stopped visiting (the Visits "Losing the habit" rule)
 *  - New members     members who joined inside the range
 *  - Busy hours      check-ins by hour of the day (attendance.hourHistogram, so a register row imported
 *                    with no real time never votes for 5 am)
 *
 * Every number reuses the rule the rest of the panel already uses, so a tile can never disagree with
 * the screen it sits beside: the dues ledger (collections.ts), the at-risk list (attendance.ts), the
 * coverage chain (membership.ts) and gym terms only (pt.ts: a PT pack never decides gym status).
 * Nothing here writes anything or needs a server change: it reads the rows the panel already holds.
 *
 * THE RANGE. One picker for the whole section: 7, 30 or 90 days, or two dates. The look-back tiles
 * (owed, stopped coming, new, busy) read the days up to today. Renewals are about what is COMING, so a
 * preset looks AHEAD the same number of days (today to today + n, the same 0..7 days the "Ending in"
 * tiles use for a week). Two picked dates are read exactly as picked, by every tile.
 *
 * THE TREND LINE. Up to 31 days: one point a day. Longer: a point a week (a month over half a year),
 * so a 90-day line stays a line and not a comb. For a count of things that HAPPENED (new members,
 * renewals falling due) a point is the count in its days; for a figure that STANDS on a day (money
 * owed, members away) a point is that figure on the last day of its days, read from the records as
 * they are today (a payment taken late is counted on the day it was dated).
 */

import type { Member, Membership, MemberState, Payment, Visit } from '../types';
import { atRiskList, hourHistogram, isRegisterInUse, type AtRiskRow } from './attendance';
import { lateMembers, type MemberDueRow } from './collections';
import { addDays, dateISOFromEpoch, diffDays, formatDay, formatDayShort, isValidDateISO, type DateISO } from './dates';
import { formatINR, sumPaise, type Paise } from './money';
import { isPassMember } from './passMembers';
import { isBooked, unpaidForMembership } from './membership';
import { gymTerms, isPtMembership } from './pt';

// ---------------------------------------------------------------- the tiles

export type NumberId = 'renewals' | 'owed' | 'stopped' | 'new' | 'busy';

/** Their order on the screen: money back first (renewals, owed), then the people, then the hours. */
export const NUMBER_IDS: readonly NumberId[] = ['renewals', 'owed', 'stopped', 'new', 'busy'];

export function isNumberId(v: string | undefined): v is NumberId {
  return v !== undefined && (NUMBER_IDS as readonly string[]).includes(v);
}

/** Money totals are the owner's (permissions.ts `seeTotals`): the front desk never sees this tile. */
export function isMoneyNumber(id: NumberId): boolean {
  return id === 'owed';
}

/** The tiles this person may see, in screen order. */
export function numbersFor(seeTotals: boolean): NumberId[] {
  return NUMBER_IDS.filter((id) => seeTotals || !isMoneyNumber(id));
}

export function numberLabel(id: NumberId): string {
  switch (id) {
    case 'renewals':
      return 'Renewals due';
    case 'owed':
      // UAT 5 Nov 2026: the same money is "Fees due" in the Today tile above; one name for one number.
      return 'Fees due';
    case 'stopped':
      return 'Stopped coming';
    case 'new':
      return 'New members';
    case 'busy':
      return 'Busy hours';
  }
}

// ---------------------------------------------------------------- the range

export type RangePreset = '7' | '30' | '90';
export const RANGE_PRESET_IDS: readonly RangePreset[] = ['7', '30', '90'];

/** The picker's value: a preset length, or two dates read exactly as picked. */
export type NumbersRange = { kind: RangePreset } | { kind: 'custom'; from: DateISO; to: DateISO };

export interface DayWindow {
  from: DateISO;
  to: DateISO;
}

export const DEFAULT_RANGE: NumbersRange = { kind: '30' };

/** The longest two-date range read (a year and a day): beyond it the lines would be all weeks of nothing. */
export const MAX_RANGE_DAYS = 366;

/**
 * A range as one address segment (`30`, or `2026-10-01_2026-10-29`), so the list a tile opens can be
 * bookmarked and the back button returns to the same range.
 */
export function rangeParam(range: NumbersRange): string {
  return range.kind === 'custom' ? `${range.from}_${range.to}` : range.kind;
}

/**
 * Read a segment back. Anything unreadable is the default (30 days), never an error page. Dates the
 * wrong way round are turned round; a span longer than a year keeps its last year.
 */
export function parseRange(param: string | undefined | null): NumbersRange {
  if (param === '7' || param === '30' || param === '90') return { kind: param };
  const m = /^(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})$/.exec(param ?? '');
  if (!m || !isValidDateISO(m[1]) || !isValidDateISO(m[2])) return DEFAULT_RANGE;
  return customRange(m[1], m[2]);
}

/** Two picked dates as a range: put the right way round, and at most `MAX_RANGE_DAYS` long. */
export function customRange(a: DateISO, b: DateISO): NumbersRange {
  const from = a <= b ? a : b;
  const to = a <= b ? b : a;
  const capped = diffDays(from, to) >= MAX_RANGE_DAYS ? addDays(to, -(MAX_RANGE_DAYS - 1)) : from;
  return { kind: 'custom', from: capped, to };
}

/** The days the look-back tiles read: the last n days up to today, or the two picked dates. */
export function backWindow(range: NumbersRange, today: DateISO): DayWindow {
  if (range.kind === 'custom') return { from: range.from, to: range.to };
  return { from: addDays(today, -(Number(range.kind) - 1)), to: today };
}

/**
 * The days Renewals reads: today and the next n days (a week is 0..7 days away, like the "Ending in"
 * tiles), or the two picked dates.
 */
export function aheadWindow(range: NumbersRange, today: DateISO): DayWindow {
  if (range.kind === 'custom') return { from: range.from, to: range.to };
  return { from: today, to: addDays(today, Number(range.kind)) };
}

export function windowFor(id: NumberId, range: NumbersRange, today: DateISO): DayWindow {
  return id === 'renewals' ? aheadWindow(range, today) : backWindow(range, today);
}

/** The picker's chip words. */
export function rangeChipLabel(kind: NumbersRange['kind']): string {
  return kind === 'custom' ? 'Pick dates' : `${kind} days`;
}

/** The days a tile covers, in words: "Last 30 days", "Next 7 days", or "1 Oct – 29 Oct". */
export function windowWords(id: NumberId, range: NumbersRange, today: DateISO): string {
  if (range.kind !== 'custom') return id === 'renewals' ? `Next ${range.kind} days` : `Last ${range.kind} days`;
  const w = windowFor(id, range, today);
  if (w.from === w.to) return formatDay(w.from);
  const sameYear = w.from.slice(0, 4) === w.to.slice(0, 4);
  return `${sameYear ? formatDayShort(w.from) : formatDay(w.from)} – ${formatDay(w.to)}`;
}

// ---------------------------------------------------------------- the trend line

export interface TrendPoint {
  /** The days this point stands for, both ends included. */
  from: DateISO;
  to: DateISO;
  value: number;
}

/** How many days one point of the line covers for a window this long. */
export function stepDays(days: number): number {
  if (days <= 31) return 1;
  if (days <= 186) return 7;
  return 30;
}

/**
 * The window cut into the points' day spans, oldest first. Cut from the END, so the newest point is
 * always a whole span and a short one (if any) is the oldest, where it matters least.
 */
export function trendSpans(w: DayWindow): DayWindow[] {
  const days = diffDays(w.from, w.to) + 1;
  if (days <= 0) return [];
  const step = stepDays(days);
  const out: DayWindow[] = [];
  let to = w.to;
  while (to >= w.from) {
    const from = maxDay(w.from, addDays(to, -(step - 1)));
    out.push({ from, to });
    to = addDays(from, -1);
  }
  return out.reverse();
}

function maxDay(a: DateISO, b: DateISO): DateISO {
  return a > b ? a : b;
}

/** A count of things that happened: the days each one fell on, totalled per point. */
export function countTrend(days: readonly DateISO[], w: DayWindow): TrendPoint[] {
  return trendSpans(w).map((s) => ({ ...s, value: days.filter((d) => d >= s.from && d <= s.to).length }));
}

/** A figure that stands on a day: read on the last day of each point. */
export function standingTrend(w: DayWindow, valueOn: (day: DateISO) => number): TrendPoint[] {
  return trendSpans(w).map((s) => ({ ...s, value: valueOn(s.to) }));
}

// ---------------------------------------------------------------- renewals due

export interface RenewalRow {
  member: Member;
  /** The last day their plan covers (the end of the run of back-to-back terms). */
  endsOn: DateISO;
  planName: string;
  /** Days from today to `endsOn`: 0 = today is the last day, negative = already ended. */
  daysLeft: number;
}

/**
 * Members whose plan runs out inside the window without a renewal starting the next day. A member who
 * already renewed early is not "due" (the coverage-chain rule of membership.ts): calling someone who
 * has paid is the most annoying thing a gym can do. One row per member: if their plan ran out twice in
 * a long window, the later time is the one that counts. Archived members are left out, like the
 * roster. Soonest first. R-1186 (owner, R-852 Q3): a later plan that is booked is a renewal too, after any gap; a
 * member who came back after a gap in the past stays in a list of past days.
 */
export function renewalsDue(
  members: readonly Member[],
  memberships: readonly Membership[],
  w: DayWindow,
  today: DateISO,
): RenewalRow[] {
  const byMember = groupBy(memberships, (m) => m.memberId);
  const rows: RenewalRow[] = [];
  for (const member of members) {
    if (member.archived) continue;
    // F123: a pass member (FITPASS, cultpass...) is never due a renewal, even with an old plan ending.
    if (isPassMember(member)) continue;
    const live = gymTerms(byMember.get(member.id) ?? []).filter((m) => !m.cancelled);
    let pick: Membership | null = null;
    for (const t of live) {
      if (t.endsOn < w.from || t.endsOn > w.to) continue;
      const next = addDays(t.endsOn, 1);
      const renewed = live.some((o) => o !== t && (o.startsOn <= next || o.startsOn > today) && o.endsOn > t.endsOn);
      if (renewed) continue;
      if (pick === null || t.endsOn > pick.endsOn) pick = t;
    }
    if (pick) rows.push({ member, endsOn: pick.endsOn, planName: pick.planName, daysLeft: diffDays(today, pick.endsOn) });
  }
  return rows.sort((a, b) => (a.endsOn < b.endsOn ? -1 : a.endsOn > b.endsOn ? 1 : a.member.fullName.localeCompare(b.member.fullName)));
}

// ---------------------------------------------------------------- money owed

/**
 * The day a term was first in the records: its start, or the day it was written down if that came first. R-1186
 * (owner, R-852 Q2): a plan written down before it starts is owed from its first day, not from the day it was written
 * down (`owedSince` in membership.ts), so its money joins the line on the day it is due.
 */
function owedFrom(m: Membership): DateISO {
  const recorded = m.createdAt > 0 ? dateISOFromEpoch(m.createdAt) : m.startsOn;
  return recorded < m.startsOn ? recorded : m.startsOn;
}

/**
 * Who owed the gym at the end of `day`, oldest debt first: the Money -> Dues list (duesLedger, one row
 * per member, archived members included: archiving someone does not cancel what they owe), read with
 * only the terms that existed by then and the receipts dated on or before it. On today it IS the dues
 * list (what is due now, without the plans that have not started), so every "Fees due" always agrees.
 * R-1390 (R-852 Q4): a plan that was cancelled later was still owed on that day, so the line keeps its past.
 */
export function owedListOn(
  members: readonly Member[],
  memberships: readonly Membership[],
  payments: readonly Payment[],
  day: DateISO,
): MemberDueRow[] {
  return lateMembers(
    members,
    memberships.filter((m) => owedFrom(m) <= day).map((m) => (stillOwedOn(m, day, memberships, payments) ? { ...m, cancelled: false } : m)),
    payments.filter((p) => p.paidOn <= day),
    day,
  );
}

/**
 * R-1390: the day the gym gave up the unpaid money of this plan (it was cancelled), or null when the cancel was only a
 * correction: the plan was written down on that same day, one of its receipts was cancelled too (the money went back), or
 * the member got another plan for the same days instead, from the day before the cancel to the day after it (a personal
 * training pack can be sold before the wrong one is cancelled; a plan sold weeks later is a new sale). A receipt that was
 * cancelled and written again is not money that went back. A plan with no day of the cancel was cancelled before R-1390. PURE.
 */
function givenUpOn(m: Membership, memberships: readonly Membership[], payments: readonly Payment[]): DateISO | null {
  if (!m.cancelled || typeof m.cancelledAt !== 'number') return null;
  const day = dateISOFromEpoch(m.cancelledAt);
  if (m.createdAt > 0 && dateISOFromEpoch(m.createdAt) >= day) return null;
  const receipts = payments.filter((p) => p.membershipId === m.id);
  if (receipts.some((p) => p.voided && !receipts.some((again) => !again.voided && again.createdAt > p.createdAt))) return null;
  const replaced = memberships.some(
    (o) =>
      o.id !== m.id &&
      o.memberId === m.memberId &&
      !o.cancelled &&
      isPtMembership(o) === isPtMembership(m) &&
      o.createdAt > 0 &&
      dateISOFromEpoch(o.createdAt) >= addDays(day, -1) &&
      dateISOFromEpoch(o.createdAt) <= addDays(day, 1) &&
      o.startsOn <= m.endsOn &&
      o.endsOn >= m.startsOn,
  );
  return replaced ? null : day;
}

/** Was the money of this cancelled plan still owed at the end of `day`? PURE. */
function stillOwedOn(m: Membership, day: DateISO, memberships: readonly Membership[], payments: readonly Payment[]): boolean {
  const gone = givenUpOn(m, memberships, payments);
  return gone !== null && gone > day;
}

/** One cancelled plan whose unpaid money the gym gave up, for the lines under "How it changed". */
export interface WrittenOffPlan {
  membershipId: string;
  memberId: string;
  planName: string;
  day: DateISO;
  unpaidP: Paise;
}

/**
 * R-1390 (R-852 Q4): the money that left "Fees due" because a plan was cancelled inside `w`, newest first. Only a plan
 * that was owed at the end of the day before, so a plan that had not started is not one. PURE.
 */
export function writtenOffPlans(memberships: readonly Membership[], payments: readonly Payment[], w: DayWindow): WrittenOffPlan[] {
  const out: WrittenOffPlan[] = [];
  for (const m of memberships) {
    const day = givenUpOn(m, memberships, payments);
    if (day === null || day < w.from || day > w.to) continue;
    const before = addDays(day, -1);
    if (owedFrom(m) > before || isBooked(m, before)) continue;
    const unpaidP = unpaidForMembership(m, payments);
    if (unpaidP > 0) out.push({ membershipId: m.id, memberId: m.memberId, planName: m.planName, day, unpaidP });
  }
  return out.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : 0));
}

/** The total of `writtenOffPlans`, for the tile. PURE. */
export function writtenOffIn(memberships: readonly Membership[], payments: readonly Payment[], w: DayWindow): { totalP: Paise; plans: number } {
  const plans = writtenOffPlans(memberships, payments, w);
  return { totalP: sumPaise(plans.map((p) => p.unpaidP)), plans: plans.length };
}

/** "₹2,000 written off (plan cancelled)", or "" when nothing was (R-852 Q4). PURE. */
export function writtenOffWords(w: { totalP: Paise; plans: number }): string {
  if (w.totalP <= 0) return '';
  return `${formatINR(w.totalP)} written off (${w.plans === 1 ? 'plan cancelled' : `${w.plans} plans cancelled`})`;
}

/** What members owed the gym at the end of `day` (the total of `owedListOn`). */
export function owedOn(
  members: readonly Member[],
  memberships: readonly Membership[],
  payments: readonly Payment[],
  day: DateISO,
): Paise {
  return sumPaise(owedListOn(members, memberships, payments, day).map((r) => r.totalP));
}

// ---------------------------------------------------------------- stopped coming

/**
 * Members with a running plan who have stopped coming, as of `day`: the same rule and the same list
 * as Visits -> Losing the habit (atRiskList), read with only the check-ins up to that day.
 */
export function stoppedComingOn(
  members: readonly Member[],
  memberships: readonly Membership[],
  visits: readonly Visit[],
  day: DateISO,
): AtRiskRow[] {
  return atRiskList(members, memberships, visits.filter((v) => v.visitedOn <= day), day);
}

// ---------------------------------------------------------------- new members

/** Members who joined inside the window (archived ones left out, like the roster), newest first. */
export function newMembers(members: readonly Member[], w: DayWindow): Member[] {
  return members
    .filter((m) => !m.archived && m.joinedOn >= w.from && m.joinedOn <= w.to)
    .sort((a, b) => (a.joinedOn > b.joinedOn ? -1 : a.joinedOn < b.joinedOn ? 1 : a.fullName.localeCompare(b.fullName)));
}

/** The same number of days just before the window, for "3 more than the 30 days before". */
export function previousWindow(w: DayWindow): DayWindow {
  const days = diffDays(w.from, w.to) + 1;
  return { from: addDays(w.from, -days), to: addDays(w.from, -1) };
}

// ---------------------------------------------------------------- busy hours

export interface HourRow {
  hour: number;
  visitsN: number;
  /** Check-ins in this hour on an average day of the window (days with no check-ins included). */
  perDay: number;
}

export interface BusyHours {
  /** All 24 hours, in order. */
  hours: HourRow[];
  /** The hour with the most check-ins (ties: the earlier one), or null when no check-in has a real time. */
  busiest: number | null;
  /** Check-ins with a time that can be believed (an imported paper-register row has none). */
  timedN: number;
}

export function busyHours(visits: readonly Visit[], w: DayWindow): BusyHours {
  const days = Math.max(1, diffDays(w.from, w.to) + 1);
  const hist = hourHistogram(visits.filter((v) => v.visitedOn >= w.from && v.visitedOn <= w.to));
  let busiest: number | null = null;
  for (const h of hist) if (h.countN > 0 && (busiest === null || h.countN > hist[busiest].countN)) busiest = h.hour;
  return {
    hours: hist.map((h) => ({ hour: h.hour, visitsN: h.countN, perDay: h.countN / days })),
    busiest,
    timedN: hist.reduce((n, h) => n + h.countN, 0),
  };
}

/**
 * The hours worth drawing: from the first hour anyone came to the last, at least 6am-10pm so a quiet
 * week still reads as a day. Never wraps past midnight.
 */
export function drawnHours(b: BusyHours): HourRow[] {
  const used = b.hours.filter((h) => h.visitsN > 0).map((h) => h.hour);
  const first = Math.min(6, ...used);
  const last = Math.max(21, ...used);
  return b.hours.filter((h) => h.hour >= first && h.hour <= last);
}

// ---------------------------------------------------------------- everything for the home tiles

export interface NumbersSnapshot {
  members: readonly Member[];
  memberships: readonly Membership[];
  payments: readonly Payment[];
  visits: readonly Visit[];
}

export interface TileFigures {
  renewals: { count: number; trend: TrendPoint[] };
  /** Standing on the window's last day (today for a preset); `people` = members owing then. */
  owed: { totalP: Paise; people: number; trend: TrendPoint[]; beforeP: Paise; writtenOff: { totalP: Paise; plans: number } };
  stopped: { count: number; trend: TrendPoint[]; before: number; registerUsed: boolean };
  newcomers: { count: number; trend: TrendPoint[]; before: number };
  busy: BusyHours;
}

/**
 * Every tile's figure and line in one pass. `seeTotals` false skips the money maths entirely (the
 * front desk's screen never draws it). Standing figures (owed, stopped coming) are read on the
 * window's last day, which is today for a preset, so the headline is the newest point of its own
 * line. The "before" figures are each tile's own number on the day before the window (standing
 * figures) or over the same number of days just before it (counts).
 */
export function tileFigures(s: NumbersSnapshot, range: NumbersRange, today: DateISO, seeTotals: boolean): TileFigures {
  const back = backWindow(range, today);
  const ahead = aheadWindow(range, today);
  const dayBefore = addDays(back.from, -1);

  const due = renewalsDue(s.members, s.memberships, ahead, today);
  const joined = newMembers(s.members, back);

  let owed: TileFigures['owed'] = { totalP: 0, people: 0, trend: [], beforeP: 0, writtenOff: { totalP: 0, plans: 0 } };
  if (seeTotals) {
    const trend = standingTrend(back, (d) => owedOn(s.members, s.memberships, s.payments, d));
    const owing = owedListOn(s.members, s.memberships, s.payments, back.to);
    owed = {
      totalP: sumPaise(owing.map((r) => r.totalP)),
      people: owing.length,
      trend,
      beforeP: owedOn(s.members, s.memberships, s.payments, dayBefore),
      writtenOff: writtenOffIn(s.memberships, s.payments, back),
    };
  }

  const stoppedTrend = standingTrend(back, (d) => stoppedComingOn(s.members, s.memberships, s.visits, d).length);
  return {
    renewals: { count: due.length, trend: countTrend(due.map((r) => r.endsOn), ahead) },
    owed,
    stopped: {
      count: stoppedTrend.length > 0 ? stoppedTrend[stoppedTrend.length - 1].value : 0,
      trend: stoppedTrend,
      before: stoppedComingOn(s.members, s.memberships, s.visits, dayBefore).length,
      registerUsed: isRegisterInUse(s.visits.filter((v) => v.visitedOn <= back.to), back.to),
    },
    newcomers: {
      count: joined.length,
      trend: countTrend(joined.map((m) => m.joinedOn), back),
      before: newMembers(s.members, previousWindow(back)).length,
    },
    busy: busyHours(s.visits, back),
  };
}

// ---------------------------------------------------------------- words

/** "6–7 pm" style, from attendance.hourLabel's rule but shorter: "6 pm" when the tile is narrow. */
export function hourShort(hour: number): string {
  const suffix = hour < 12 ? 'am' : 'pm';
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve} ${suffix}`;
}

/** "about 9 a day", "about 1 a day", "less than 1 a day". */
export function perDayWords(perDay: number): string {
  if (perDay <= 0) return 'none';
  if (perDay < 1) return 'less than 1 a day';
  return `about ${Math.round(perDay)} a day`;
}

/**
 * How a count moved, in words: "3 more than the 30 days before", "2 fewer than ...", "Same as ...".
 * `since` names the comparison ("the 30 days before", "on 29 Sep").
 */
export function countChangeWords(now: number, before: number, since: string): string {
  if (now === before) return `Same as ${since}`;
  const d = Math.abs(now - before);
  return `${d} ${now > before ? 'more' : 'fewer'} than ${since}`;
}

/** The state shown beside a new member: their plan today, in the roster's words. */
export function newMemberPlanWords(state: MemberState | undefined, planName: string | null): string {
  if (!state || state === 'never') return 'No plan yet';
  if (state === 'pass') return 'Pass member';
  if (state === 'upcoming') return planName ? `${planName} · starts soon` : 'Plan starts soon';
  if (state === 'expired') return planName ? `${planName} · ended` : 'Plan ended';
  if (state === 'cancelled') return 'Plan cancelled';
  return planName ?? 'Plan running';
}

/**
 * R-1210: where each point of a small chart stands (`y`, from the top) and if the space under the line is filled. All
 * zero lies on the floor with no fill; the same sum each day stands in the middle; else between the lowest and the
 * highest value (`fromZero`: the lowest is 0). PURE.
 */
export function trendShape(values: readonly number[], height: number, fromZero: boolean): { y: number[]; fill: boolean } {
  const pad = 3;
  if (values.every((v) => v === 0)) return { y: values.map(() => height - pad), fill: false };
  const max = Math.max(...values);
  const min = fromZero ? Math.min(...values, 0) : Math.min(...values);
  if (max === min) return { y: values.map(() => height / 2), fill: true };
  return { y: values.map((v) => pad + (1 - (v - min) / (max - min)) * (height - pad * 2)), fill: true };
}

// ---------------------------------------------------------------- helpers

function groupBy<T>(rows: readonly T[], key: (row: T) => string): Map<string, T[]> {
  const map = new Map<string, T[]>();
  for (const row of rows) {
    const k = key(row);
    const list = map.get(k);
    if (list) list.push(row);
    else map.set(k, [row]);
  }
  return map;
}
