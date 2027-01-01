/**
 * F56 (R-242, R-461, R-721): MettleUp Plus, the member app's full plan. ONE file shared by the member app
 * (apps/mobile) and the admin app (apps/dashboard), so both read the same switches, prices and rules. PURE: no
 * storage, no network, no clock (every function takes "today").
 *
 * R-721 (owner, 30 Nov 2026): Plus comes ONLY from a MettleUp gym (members and staff). Nothing is sold and no
 * price is shown while MEMBER_PAYMENTS_LIVE is false (plusBuyShown). Everyone else gets the free month, then Basic.
 *
 * WHAT BASIC HAS, FOREVER: logging workouts, history, up to 4 routines of your own (routines from your gym and
 * your trainer never count), the rest timer on the phone, backup and export, and charts of the last 3 months.
 * WHAT PLUS ADDS: as many routines as you like, the watch app, charts older than 3 months, weight suggestions
 * (the Target), the calculators (1-rep max, plates), and more than 7 exercises of your own.
 *
 * WHO GETS EVERY FEATURE (checked in this order):
 *   1. everyone, while MEMBER_PLAN_GATE_ON is false;
 *   2. owners and desk staff of a MettleUp gym (proved with their admin-app PIN, R-458's door);
 *   3. members of a MettleUp gym whose plan (or pass) the gym's list shows, until 7 days after it ends; after
 *      that the GYM OWNER's switch decides (lock the extras, or keep them open; default below);
 *   4. people who bought MettleUp Plus (only once payments are live; nobody can today);
 *   5. the first 200 members who finished 4 workouts (R-1405): free for life, kept by the server for the account;
 *   6. new people, for 30 days from the first day this phone runs the plan, with no card.
 * Everyone else has Basic. NOTHING is ever deleted or hidden from the member's own data (history, routines,
 * records): only the extras close, and a Basic member over 4 routines keeps them all but cannot add more.
 * iPhone: the member app answers "everything open" in every case while IPHONE_PAYMENTS_LIVE is off (R-899);
 * with it on, iPhone answers exactly as Android and Plus is sold with Apple's in-app purchase.
 */

/**
 * THE SWITCH. On since R-721 (owner's decision, 30 Nov 2026: "connect your gym membership to unlock all
 * features"): Plus comes from a gym, so a lock always has a way out that costs the member nothing in the app.
 * Buying stays off (MEMBER_PAYMENTS_LIVE). While false, every feature is open for everyone.
 */
export const MEMBER_PLAN_GATE_ON = true;

/**
 * TEST MODE. While false the app never starts a real Google Play purchase: QA builds use a stand-in store that
 * says on screen that no money is taken. Set to true only on the owner's "payments live" (R-461).
 */
export const MEMBER_PAYMENTS_LIVE = false;

/**
 * R-899: THE iPHONE SWITCH. The only thing that turns the Plus/Basic split (and Apple's in-app purchase) on for
 * iPhone. MEMBER_PAYMENTS_LIVE is never read on iPhone, and this one is never read on Android, so neither phone's
 * go-live changes the other. While false an iPhone member sees exactly what they saw before R-899: everything open,
 * no Plan page, no prices. The owner turns it on at go-live (after the App Store Server API key exists).
 */
export const IPHONE_PAYMENTS_LIVE = false;

/** R-899: the App Store products (App Store Connect; ids are permanent). One subscription group "MettleUp Plus". */
export const APPLE_PLUS_PRODUCTS: Readonly<Record<'monthly' | 'yearly' | 'lifetime', string>> = {
  monthly: 'mettleup_plus_monthly',
  yearly: 'mettleup_plus_yearly',
  lifetime: 'mettleup_plus_lifetime',
};

/**
 * R-899: THE family check. Does the Plus/Basic split apply on this phone, and may buy buttons show? Every place
 * that used to say "if (iphone)" reads this instead. PURE.
 *  - Android: split = gateOn; buyShown = gateOn && paymentsLive. The iPhone switch and Apple prices are never read.
 *  - iPhone:  split = gateOn && iphonePaymentsLive; buyShown = split && applePricesLoaded (never our own price).
 *    MEMBER_PAYMENTS_LIVE (paymentsLive) is never read.
 */
export function planOnThisPhone(
  platform: string,
  gateOn: boolean,
  paymentsLive: boolean,
  iphonePaymentsLive: boolean,
  applePricesLoaded: boolean,
): { split: boolean; buyShown: boolean } {
  if (platform === 'ios') {
    const split = gateOn && iphonePaymentsLive;
    return { split, buyShown: split && applePricesLoaded };
  }
  return { split: gateOn, buyShown: gateOn && paymentsLive };
}

/** The free month: every feature, no card, counted by the app itself from its first day with the plan. */
export const MEMBER_TRIAL_DAYS = 30;
/** Days before the free month ends when the app says once what stays free and what is paid ("around day 25"). */
export const MEMBER_TRIAL_WARN_DAYS = 5;
/** Charts on the free part show this many months back. */
export const FREE_CHART_MONTHS = 3;
/** Exercises of your own on the free part (Hevy's free plan has the same 7). */
export const FREE_OWN_EXERCISES = 7;
/**
 * Routines of your own on Basic (R-721; Hevy's free plan has the same 4). Routines in a folder that came from the
 * gym (its plans, the trainer's, the workout of the day) never count.
 */
export const FREE_OWN_ROUTINES = 4;
/** After a gym plan ends, the extras stay open this many more days whatever the gym's switch says. */
export const GYM_UNLOCK_GRACE_DAYS = 7;

/**
 * DECIDED by the owner (12 Nov 2026, R-461, his reply "A"): the gym-owner switch "Lock MettleUp Plus when a
 * member's plan ends" starts ON for every gym. true = a former member's paid extras lock 7 days after their plan
 * ends (their own data never locks); the owner can switch it off for his gym. The admin app's switch and the
 * member app both read this ONE constant; the server's column default (0070) must match it (a test checks).
 */
export const GYM_LOCK_AFTER_END_DEFAULT = true;

/** The Plus extras. Everything else in the member app is on Basic and never asks. */
export type PaidFeature = 'watch' | 'olderCharts' | 'weightSuggestions' | 'calculators' | 'ownExercises' | 'ownRoutines';
export const PAID_FEATURES: readonly PaidFeature[] = ['watch', 'olderCharts', 'weightSuggestions', 'calculators', 'ownExercises', 'ownRoutines'];

/** May the app show buying (prices, buy buttons, "I already paid")? Only once payments are live, in every build. PURE. */
export function plusBuyShown(paymentsLive: boolean): boolean {
  return paymentsLive;
}

/** The three ways to buy. */
export type PlusOption = 'monthly' | 'yearly' | 'lifetime';
export const PLUS_OPTIONS: readonly PlusOption[] = ['monthly', 'yearly', 'lifetime'];

/**
 * The approved prices (owner's words, 31 Dec 2026, F56; 149 and 999 before that), in whole rupees. Google Play shows and charges its own
 * price for each product (set in Play Console to these numbers); this list is only shown while Play has not
 * answered. Google keeps 15%.
 */
export const PLUS_PRICES: Readonly<Record<PlusOption, number>> = { monthly: 99, yearly: 599, lifetime: 2_499 };

/**
 * The Google Play products (made in Play Console on 31 Dec 2026, India only, as drafts):
 *  - subscription `mettleup_plus` with two auto-renewing base plans: `monthly` (1 month, Rs 99) and
 *    `yearly` (1 year, Rs 599); no free trial offer in Play (the app's own free month needs no card);
 *  - one-time product `mettleup_plus_lifetime` (Rs 2,499), not consumable.
 */
export const PLAY_PLUS_SUBSCRIPTION = 'mettleup_plus';
export const PLAY_PLUS_BASE_PLANS: Readonly<Record<'monthly' | 'yearly', string>> = { monthly: 'monthly', yearly: 'yearly' };
export const PLAY_PLUS_LIFETIME = 'mettleup_plus_lifetime';

// ------------------------------------------------------------------ days (India calendar days, 'YYYY-MM-DD')

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 24 * 60 * 60 * 1000;

/** A day string, or null when it is not one. PURE. */
export function planDay(v: unknown): string | null {
  if (typeof v !== 'string' || !ISO.test(v)) return null;
  const t = Date.parse(`${v}T00:00:00Z`);
  // Date.parse rolls 2026-11-31 over to 1 December: only a day that reads back the same is a real day.
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === v ? v : null;
}

/** `day` moved by `n` days. PURE. */
export function planAddDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `a` to `b` (b - a). PURE. */
export function planDaysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
}

// ------------------------------------------------------------------ the facts and the answer

/** What the phone knows about the member's gym (from "My membership", the gym's own list). */
export interface GymUnlockFacts {
  gymName: string;
  /**
   * The last day of the plan the gym's list shows (the running plan, or the renewal after it, or the plan that
   * ended last); null = the member comes on a pass (FITPASS...), which has no end.
   */
  endsOn: string | null;
  /** The gym owner's switch (0070); null = not known yet: GYM_LOCK_AFTER_END_DEFAULT. */
  lockAfterEnd: boolean | null;
}

export interface MemberPlanFacts {
  /** Today, India calendar day. */
  today: string;
  /** MEMBER_PLAN_GATE_ON, or a QA build's test switch. */
  gateOn: boolean;
  /** The first day of the free month on this phone; null = not started (it starts the first day the gate is on). */
  trialStartedOn: string | null;
  /**
   * What Google Play (or our server, R-633) last said this account owns; null = nothing. `known` false = the plan
   * type was not recognised (the words then leave out month/year). `until` = the paid-up end; `checkedOn` = the
   * last good check. Both bound how long the kept note counts without a new check ([boughtOpen]).
   */
  bought: { option: PlusOption; known?: boolean; until?: string | null; checkedOn?: string | null; store?: 'apple' | null } | null;
  /**
   * Owner or desk staff of a MettleUp gym (proved with the admin-app PIN, or by the gym's list for this phone
   * number); null = no. `checkedOn` = the day it was last proved: it counts for STAFF_RECHECK_DAYS ([staffOpen]).
   */
  staff: { gymName: string; checkedOn?: string | null } | null;
  /** The gym the app is joined to, when its list showed a plan or pass for this member; null = none. */
  gym: GymUnlockFacts | null;
  /** R-1405: MettleUp Plus for life (first 200 members with 4 workouts), as the server gave it. It has no end; missing or null = none. */
  gift?: { givenOn: string } | null;
}

export type MemberAccess =
  | { all: true; why: 'off' }
  | { all: true; why: 'staff'; gymName: string }
  /** `graceEndsOn`: set while the plan has ended and the 7 extra days run (or after them with the switch off). */
  | { all: true; why: 'gym'; gymName: string; endedOn: string | null; graceEndsOn: string | null }
  /** `known` is set (false) only when the plan type was not recognised: the words then leave out month/year. */
  | { all: true; why: 'bought'; option: PlusOption; known?: boolean }
  /** R-1405: MettleUp Plus for life, given for 4 workouts. */
  | { all: true; why: 'gift' }
  | { all: true; why: 'trial'; daysLeft: number; lastDay: string }
  /** `gymEnded`: the gym's plan ended and its owner locks the extras (so "Renew at <gym>" helps). */
  | { all: false; why: 'free'; trialEndedOn: string | null; gymEnded: { gymName: string; endedOn: string } | null };

/** The free month's last day (day 1 = the start day). PURE. */
export function trialLastDay(startedOn: string): string {
  return planAddDays(startedOn, MEMBER_TRIAL_DAYS - 1);
}

/** Does the gym still give this member every feature today? With the reason. PURE. */
export function gymUnlock(gym: GymUnlockFacts, today: string): { open: boolean; endedOn: string | null; graceEndsOn: string | null } {
  if (gym.endsOn == null) return { open: true, endedOn: null, graceEndsOn: null }; // a pass: no end
  if (today <= gym.endsOn) return { open: true, endedOn: null, graceEndsOn: null };
  const graceEndsOn = planAddDays(gym.endsOn, GYM_UNLOCK_GRACE_DAYS);
  if (today <= graceEndsOn) return { open: true, endedOn: gym.endsOn, graceEndsOn };
  const lock = gym.lockAfterEnd ?? GYM_LOCK_AFTER_END_DEFAULT;
  return { open: !lock, endedOn: gym.endsOn, graceEndsOn: lock ? null : graceEndsOn };
}

// ------------------------------------------------------------------ R-633: kept notes are bounded in time

/**
 * R-633 (A3): a staff unlock counts this many days from the day it was last proved (the PIN, or a fresh answer
 * from the gym's list that still shows the person as owner, trainer or desk staff). Day 1 = the proof day.
 */
export const STAFF_RECHECK_DAYS = 30;
/** R-633 (A4): a subscription stays open this many days after its paid-up end (Google's own renewal can be late). */
export const BOUGHT_PAID_UP_GRACE_DAYS = 3;
/** R-633 (A4): with no paid-up end known (Google Play on the phone only), a subscription counts this long from the last good check. */
export const SUBSCRIPTION_RECHECK_DAYS = 35;
/** R-633 (A4): a lifetime purchase counts this long from the last good check (a refund closes it at the next check). */
export const LIFETIME_RECHECK_DAYS = 180;

/**
 * R-633 (A11, A12): the day the plan rules use. The phone's own day, but never earlier than the server's India day
 * minus 1 (one day of slack for a phone in another time zone), so a clock set back cannot reopen a trial, a gym
 * plan or a bought plan. `serverDay` null (never asked, offline) = the phone day. PURE.
 */
export function planClockToday(phoneDay: string, serverDay: string | null): string {
  const s = planDay(serverDay);
  if (!s) return phoneDay;
  const floor = planAddDays(s, -1);
  return phoneDay < floor ? floor : phoneDay;
}

/**
 * R-633 (A4, A9): does the kept "bought" note still give every feature today? With a paid-up end: until that end
 * + BOUGHT_PAID_UP_GRACE_DAYS. Without one: SUBSCRIPTION_RECHECK_DAYS (or LIFETIME_RECHECK_DAYS) from the last good
 * check. No check day (a note from before R-633, filled in on load) = open. Each good check moves it on. PURE.
 * Restore rule: nothing here deletes the note; an ended note simply stops counting until a new check renews it.
 */
export function boughtOpen(
  b: { option: PlusOption; until?: string | null; checkedOn?: string | null; store?: 'apple' | null },
  today: string,
): boolean {
  const until = planDay(b.until ?? null);
  // R-899: an Apple paid-up end already holds Apple's own billing grace, so no extra days of ours (Google keeps 3).
  if (until) return today <= planAddDays(until, b.store === 'apple' ? 0 : BOUGHT_PAID_UP_GRACE_DAYS);
  const checked = planDay(b.checkedOn ?? null);
  if (!checked) return true;
  return today <= planAddDays(checked, b.option === 'lifetime' ? LIFETIME_RECHECK_DAYS : SUBSCRIPTION_RECHECK_DAYS);
}

/** R-633 (A3): does the kept staff unlock still count today? STAFF_RECHECK_DAYS from its proof day. PURE. */
export function staffOpen(s: { gymName: string; checkedOn?: string | null }, today: string): boolean {
  const checked = planDay(s.checkedOn ?? null);
  if (!checked) return true;
  return today < planAddDays(checked, STAFF_RECHECK_DAYS);
}

/** Who gets what today. PURE. */
export function memberAccess(f: MemberPlanFacts): MemberAccess {
  if (!f.gateOn) return { all: true, why: 'off' };
  if (f.staff && staffOpen(f.staff, f.today)) return { all: true, why: 'staff', gymName: f.staff.gymName };
  let gymEnded: { gymName: string; endedOn: string } | null = null;
  if (f.gym) {
    const g = gymUnlock(f.gym, f.today);
    if (g.open) return { all: true, why: 'gym', gymName: f.gym.gymName, endedOn: g.endedOn, graceEndsOn: g.graceEndsOn };
    if (g.endedOn) gymEnded = { gymName: f.gym.gymName, endedOn: g.endedOn };
  }
  if (f.bought && boughtOpen(f.bought, f.today)) {
    return f.bought.known === false
      ? { all: true, why: 'bought', option: f.bought.option, known: false }
      : { all: true, why: 'bought', option: f.bought.option };
  }
  if (f.gift) return { all: true, why: 'gift' };
  // No start day yet means today is day 1 (the store writes it the first time it looks).
  const start = f.trialStartedOn ?? f.today;
  const lastDay = trialLastDay(start);
  // A phone clock set back before the start day still reads as the start day (never more than 30 days).
  const today = f.today < start ? start : f.today;
  if (today <= lastDay) return { all: true, why: 'trial', daysLeft: planDaysBetween(today, lastDay) + 1, lastDay };
  return { all: false, why: 'free', trialEndedOn: lastDay, gymEnded };
}

/** May the member use this paid feature now? Every paid feature opens and closes together. PURE. */
export function canUse(a: MemberAccess, _feature: PaidFeature): boolean {
  return a.all;
}

/** May a chart show `months` back (null = all time)? The free part shows FREE_CHART_MONTHS. PURE. */
export function chartMonthsAllowed(a: MemberAccess, months: number | null): boolean {
  if (a.all) return true;
  return months != null && months <= FREE_CHART_MONTHS;
}

/** Would one more exercise of the member's own go over the free part? `have` = how many they made. PURE. */
export function ownExerciseLimitReached(a: MemberAccess, have: number): boolean {
  return !a.all && have >= FREE_OWN_EXERCISES;
}

/**
 * Would adding `adding` routines of the member's own go over Basic? `have` = routines of their own now (gym
 * folders never count). A member already over keeps every routine; only adding is refused. PURE.
 */
export function ownRoutinesWouldGoOver(a: MemberAccess, have: number, adding: number): boolean {
  return !a.all && adding > 0 && have + adding > FREE_OWN_ROUTINES;
}

/** Should the app say once that the free month ends soon? Only in its last MEMBER_TRIAL_WARN_DAYS days. PURE. */
export function trialEndsSoon(a: MemberAccess): boolean {
  return a.why === 'trial' && a.daysLeft <= MEMBER_TRIAL_WARN_DAYS;
}
