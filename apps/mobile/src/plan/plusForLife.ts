/**
 * R-1405 (F617): MettleUp Plus free for life for the first 200 members who finish 4 workouts in the app. The PURE half:
 * which workouts count, what is sent to the server, when the phone asks, the quiet line on the finish page and when the
 * page "MettleUp Plus is yours." may open. No React Native, no database. The server gives the place
 * (member_plus_life_ask); memberPlanStore.ts keeps its answer; planSync.ts asks.
 */
import { addDaysISO, planDay, type MemberAccess } from '@forgeai/theme';

import type { PlanGiftAsk } from './memberPlan';
import { LIFE_TAKEN, lifeLine } from './planWords';

/** Finished workouts that give the gift. */
export const LIFE_WORKOUTS = 4;
/** The most workouts sent in one ask (the server refuses more). */
export const LIFE_ROWS_MAX = 10;
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** One workout of the phone, as the count needs it. */
export interface LifeRow {
  id: string;
  source: string;
  dateISO: string;
  startedAt: number;
  endedAt: number | null;
  /** Saved sets that are not warm-ups. */
  workingSets: number;
}

/**
 * Does this workout count? Only one done live in the app (sets logged on the watch are part of it), not more than a day
 * before `since` (an India day, while `dateISO` is the phone's own day; the server allows the same day), and after `lifeFrom` (a deleted account's old workouts never count again). An imported workout starts on a whole second
 * and a typed-in one 1 ms after a whole minute; a live start does neither (activeWorkoutStore.liveStart). PURE.
 */
export function countsForLife(row: LifeRow, since: string, lifeFrom: number | null): boolean {
  if (row.source !== 'manual' || row.endedAt == null || row.workingSets < 1) return false;
  if (row.dateISO < addDaysISO(since, -1)) return false;
  if (lifeFrom != null && row.startedAt <= lifeFrom) return false;
  return row.startedAt % 1000 !== 0 && row.startedAt % 60_000 !== 1;
}

/** Oldest first, without a repeated start and without an end before its start: one bad row never blocks the gift. PURE. */
function clean(rows: readonly LifeRow[]): LifeRow[] {
  const seen = new Set<number>();
  return [...rows]
    .sort((a, b) => a.startedAt - b.startedAt || (a.id < b.id ? -1 : 1))
    .filter((r) => {
      if (r.endedAt == null || r.endedAt < r.startedAt || seen.has(r.startedAt)) return false;
      seen.add(r.startedAt);
      return true;
    });
}

/** The member's workouts that count, oldest first. PURE. */
export function lifeCounted(rows: readonly LifeRow[], since: string, lifeFrom: number | null): LifeRow[] {
  return clean(rows.filter((r) => countsForLife(r, since, lifeFrom)));
}

/** What goes to the server: the oldest 10 of the workouts that count. PURE. */
export function lifeAskRows(rows: readonly LifeRow[]): { i: string; s: number; e: number }[] {
  return clean(rows)
    .slice(0, LIFE_ROWS_MAX)
    .map((r) => ({ i: r.id, s: r.startedAt, e: r.endedAt as number }));
}

export type LifeAnswer =
  | { state: 'given'; givenOn: string; show: boolean }
  | { state: 'open' | 'full' | 'off'; since: string; promise: boolean };

/** member_plus_life_ask's answer, checked; anything odd = null (no answer). PURE. */
export function readLifeAnswer(raw: unknown): LifeAnswer | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const v = raw as { ok?: unknown; state?: unknown; givenOn?: unknown; show?: unknown; since?: unknown; promise?: unknown };
  if (v.ok !== true) return null;
  if (v.state === 'given') {
    const givenOn = planDay(v.givenOn);
    return givenOn ? { state: 'given', givenOn, show: v.show === true } : null;
  }
  if (v.state !== 'open' && v.state !== 'full' && v.state !== 'off') return null;
  const since = planDay(v.since);
  return since ? { state: v.state, since, promise: v.promise === true } : null;
}

export interface LifeLine {
  kind: 'promise' | 'taken';
  text: string;
}

/**
 * The quiet line on the finish page, or null. The promise: after workout 1, 2 or 3 that counts, while the server said
 * "open" less than 24 hours ago. "All 200 places are taken": one time, to a member who saw the promise. PURE.
 */
export function lifeLineFor(i: {
  /** How many workouts count, this one included. */
  counted: number;
  thisCounts: boolean;
  ask: PlanGiftAsk | null;
  promise: { by: string; told: boolean } | null;
  /** The account that is signed in; null = nobody. */
  by: string | null;
  now: number;
  access: MemberAccess;
  giftKept: boolean;
  /** iPhone while Plus is not there: never a word about it. */
  iphoneOff: boolean;
}): LifeLine | null {
  if (i.iphoneOff || i.giftKept || !i.thisCounts || !i.by || !i.ask || i.ask.by !== i.by) return null;
  if (i.ask.state === 'full') {
    return i.promise?.by === i.by && !i.promise.told ? { kind: 'taken', text: LIFE_TAKEN } : null;
  }
  if (i.ask.state !== 'open' || !i.ask.promise) return null;
  if (i.access.why === 'bought' && i.access.option === 'lifetime') return null;
  const age = i.now - i.ask.at;
  if (age < 0 || age >= DAY_MS || i.counted < 1 || i.counted >= LIFE_WORKOUTS) return null;
  return { kind: 'promise', text: lifeLine(LIFE_WORKOUTS - i.counted) };
}

export type LifeAskReason = 'start' | 'front' | 'finish' | 'signin' | 'broughtBack';

/** Should the phone ask the server now? The table of design D10, its first row that fits. PURE. */
export function lifeAskDue(i: {
  reason: LifeAskReason;
  now: number;
  /** When the phone asked before (ms); null = never. */
  askedAt: number | null;
  counted: number;
  /** The kept answer for this account; null = none. */
  state: PlanGiftAsk['state'] | null;
  giftKept: boolean;
  giftShow: boolean;
  giftTold: boolean;
}): boolean {
  if (i.giftKept) return !i.giftShow && !i.giftTold;
  // A clock that was set back never makes the phone wait: a time in the future counts as long ago.
  const age = i.askedAt == null || i.askedAt > i.now ? Number.POSITIVE_INFINITY : i.now - i.askedAt;
  if (i.state === 'full') return age >= DAY_MS;
  if (i.reason !== 'front') return true;
  return age >= (i.counted >= LIFE_WORKOUTS ? 60_000 : HOUR_MS);
}

/** The answer gave an earlier first day: 4 or more count now and fewer than 4 were sent. PURE. */
export function lifeAskAgain(i: { sent: number; countedNow: number }): boolean {
  return i.countedNow >= LIFE_WORKOUTS && i.sent < LIFE_WORKOUTS;
}

/** May the page open over the tabs now (design D13)? Anything open, or the app not set up yet: it waits. PURE. */
export function plusLifeMayShow(i: {
  /** The page is still to be shown (memberPlanStore.lifePageDue). */
  due: boolean;
  /** The app is set up: never on the welcome or the error screen. */
  setUp: boolean;
  /** The short start step after the splash screen is finished. */
  started: boolean;
  /** One of the tabs is in front. */
  tabInFront: boolean;
  workout: boolean;
  termsPage: boolean;
  gymOpening: boolean;
  confirmBox: boolean;
  verifyAsk: boolean;
  restoreChoice: boolean;
  gymLogoOffer: boolean;
  update: boolean;
  watchUpdate: boolean;
}): boolean {
  if (!i.due || !i.setUp || !i.started || !i.tabInFront) return false;
  return !(
    i.workout ||
    i.termsPage ||
    i.gymOpening ||
    i.confirmBox ||
    i.verifyAsk ||
    i.restoreChoice ||
    i.gymLogoOffer ||
    i.update ||
    i.watchUpdate
  );
}
