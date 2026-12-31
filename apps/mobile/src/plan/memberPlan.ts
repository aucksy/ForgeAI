/**
 * F56 MettleUp Plus (R-461) on the phone: the PURE half of what the phone keeps (the free month's first day,
 * what Google Play said, the staff and gym unlock) and how it turns into "who gets what". The rules themselves
 * are shared with the admin app: packages/theme/src/memberPlan.ts. memberPlanStore.ts keeps the blob.
 * Shared code: Android and iPhone alike.
 */
import { IPHONE_PAYMENTS_LIVE, MEMBER_PAYMENTS_LIVE, MEMBER_PLAN_GATE_ON, PLUS_OPTIONS, memberAccess, planOnThisPhone, planAddDays, planClockToday, planDay, type GymUnlockFacts, type MemberAccess, type PlusOption } from '@forgeai/theme';

import type { MembershipAnswer, MembershipProblem } from '@/shop/membership';

/** What the phone keeps (AsyncStorage 'mettleup-member-plan'). */
export interface PlanBlob {
  /** The free month's first day on this phone; null = not started. Erase all data keeps it (the plan's clock). */
  trialStartedOn: string | null;
  /**
   * What Google Play or our server (R-633) last said this account owns (or the QA stand-in store). `known` false =
   * the plan type was not recognised; `until` = the paid-up end (from the server); `checkedOn` = the last good
   * check; `by` = the MettleUp account the server checked it for (null = Google Play on this phone only, A2).
   */
  bought: PlanBought | null;
  /**
   * Owner, trainer or desk staff. `via` 'pin' = proved with the admin-app PIN on "Do you run a gym on MettleUp?";
   * 'phone' = the gym's list for this phone number (rechecked by every fresh answer, A3). `checkedOn` = last proof.
   */
  staff: PlanStaff | null;
  /** The joined gym's list showed a plan or pass for this member (memberId = the link it was read for). */
  gym: (GymUnlockFacts & { memberId: string }) | null;
  /** The free month whose "ends soon" / "has ended" pop-up was shown (its last day), so each shows once. */
  seenSoon: string | null;
  seenEnded: string | null;
  /** QA builds only (mettleup://qa-plan): the test switch and a made-up today. */
  qaGateOn: boolean;
  qaToday: string | null;
  /** R-633 (A11): the server's India day at the last answer; the plan clock never runs more than a day behind it. */
  serverDay: string | null;
  /** R-1405: MettleUp Plus for life. `by` = the account the server gave it to; it has no end and no re-check day. */
  gift: { by: string; givenOn: string } | null;
  /** The page "MettleUp Plus is yours." was not shown yet for this gift. */
  giftShow: boolean;
  /** The server knows that the page was shown. */
  giftTold: boolean;
  /** The server's newest answer while there is no gift. `since` = the first day whose workouts count; `at` = when it came (ms). */
  giftAsk: PlanGiftAsk | null;
  /** The member saw the promise line on the finish page; `told` = and then read that all places are taken. */
  lifePromise: { by: string; told: boolean } | null;
  /** The moment (ms) a gift member deleted the account: only workouts that start later count. An erase keeps it. */
  lifeFrom: number | null;
  /** R-870 (iPhone): the moment (ms) a purchase began to wait for a parent (Ask to Buy); null = none waits. */
  askedAt: number | null;
}

export interface PlanGiftAsk {
  by: string;
  state: 'open' | 'full' | 'off';
  promise: boolean;
  since: string;
  at: number;
}

export interface PlanBought {
  option: PlusOption;
  known: boolean;
  until: string | null;
  checkedOn: string | null;
  by: string | null;
  /** R-899: 'apple' when the paid-up end came from an iPhone check (no extra grace days); absent = Google or unknown. */
  store?: 'apple' | null;
}

export interface PlanStaff {
  gymName: string;
  joinCode: string;
  via: 'pin' | 'phone';
  checkedOn: string | null;
}

export const EMPTY_PLAN: PlanBlob = {
  trialStartedOn: null,
  bought: null,
  staff: null,
  gym: null,
  seenSoon: null,
  seenEnded: null,
  qaGateOn: false,
  qaToday: null,
  serverDay: null,
  gift: null,
  giftShow: false,
  giftTold: false,
  giftAsk: null,
  lifePromise: null,
  lifeFrom: null,
  askedAt: null,
};

export const MEMBER_PLAN_STORAGE_KEY = 'mettleup-member-plan';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max = 80): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const ms = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);

/** R-1405: the kept facts of Plus for life, checked field by field; anything odd is dropped. PURE. */
function cleanLife(raw: Record<string, unknown>): Pick<PlanBlob, 'gift' | 'giftShow' | 'giftTold' | 'giftAsk' | 'lifePromise' | 'lifeFrom'> {
  const g = isObj(raw.gift) ? raw.gift : null;
  const givenOn = planDay(g?.givenOn);
  const gift = g && text(g.by, 64) && givenOn ? { by: text(g.by, 64), givenOn } : null;
  const a = isObj(raw.giftAsk) ? raw.giftAsk : null;
  const since = planDay(a?.since);
  const at = ms(a?.at);
  const giftAsk: PlanGiftAsk | null =
    a && text(a.by, 64) && since && at !== null && (a.state === 'open' || a.state === 'full' || a.state === 'off')
      ? { by: text(a.by, 64), state: a.state, promise: a.promise === true, since, at }
      : null;
  const p = isObj(raw.lifePromise) ? raw.lifePromise : null;
  return {
    gift,
    giftShow: gift !== null && raw.giftShow === true,
    giftTold: gift !== null && raw.giftTold === true,
    giftAsk,
    lifePromise: p && text(p.by, 64) ? { by: text(p.by, 64), told: p.told === true } : null,
    lifeFrom: ms(raw.lifeFrom),
  };
}

/**
 * A saved blob, checked field by field (anything odd is dropped, never trusted). PURE.
 * R-633 (A15): `today` (the load day) fills a missing check day on a kept bought or staff note, so a note from
 * before R-633 is bounded from now on instead of counting forever.
 */
export function cleanPlan(raw: unknown, today?: string): PlanBlob {
  if (!isObj(raw)) return EMPTY_PLAN;
  const fill = planDay(today ?? null);
  let bought: PlanBought | null = null;
  if (isObj(raw.bought) && (PLUS_OPTIONS as readonly unknown[]).includes(raw.bought.option)) {
    bought = {
      option: raw.bought.option as PlusOption,
      known: raw.bought.known === true,
      until: planDay(raw.bought.until),
      checkedOn: planDay(raw.bought.checkedOn) ?? fill,
      by: typeof raw.bought.by === 'string' && raw.bought.by ? raw.bought.by.slice(0, 64) : null,
      ...(raw.bought.store === 'apple' ? { store: 'apple' as const } : {}),
    };
  }
  const staff: PlanStaff | null =
    isObj(raw.staff) && text(raw.staff.joinCode)
      ? {
          gymName: text(raw.staff.gymName) || 'your gym',
          joinCode: text(raw.staff.joinCode, 12),
          via: raw.staff.via === 'phone' ? 'phone' : 'pin',
          checkedOn: planDay(raw.staff.checkedOn) ?? fill,
        }
      : null;
  let gym: PlanBlob['gym'] = null;
  if (isObj(raw.gym) && text(raw.gym.memberId, 200)) {
    const endsOn = raw.gym.endsOn === null ? null : planDay(raw.gym.endsOn);
    if (endsOn !== null || raw.gym.endsOn === null) {
      gym = {
        memberId: text(raw.gym.memberId, 200),
        gymName: text(raw.gym.gymName) || 'your gym',
        endsOn,
        lockAfterEnd: typeof raw.gym.lockAfterEnd === 'boolean' ? raw.gym.lockAfterEnd : null,
      };
    }
  }
  return {
    trialStartedOn: planDay(raw.trialStartedOn),
    bought,
    staff,
    gym,
    seenSoon: planDay(raw.seenSoon),
    seenEnded: planDay(raw.seenEnded),
    qaGateOn: raw.qaGateOn === true,
    qaToday: planDay(raw.qaToday),
    serverDay: planDay(raw.serverDay),
    askedAt: ms(raw.askedAt),
    ...cleanLife(raw),
  };
}

/**
 * R-633 (A3): the staff unlock after a FRESH answer from the gym's list for this phone number (never a cached one).
 * `staffGyms` = every gym in the answer that names this person owner, trainer or desk staff; `newHere` = that kind
 * of match for the gym this phone is joined to (or null). A PIN unlock is never dropped by the list (the PIN proved
 * it; it ends STAFF_RECHECK_DAYS after the PIN). A phone unlock is renewed while the list still shows it, and gone
 * when it does not. With nothing kept, staff of the joined gym is kept. PURE.
 */
export function staffAfterAnswer(
  prev: PlanStaff | null,
  staffGyms: readonly { gymName: string; joinCode: string }[],
  newHere: { gymName: string; joinCode: string } | null,
  today: string,
): PlanStaff | null {
  if (prev?.via === 'pin') return prev;
  if (prev) {
    const still = staffGyms.find((g) => g.joinCode === prev.joinCode);
    if (still) return { ...prev, checkedOn: today };
  }
  if (newHere) return { gymName: newHere.gymName, joinCode: newHere.joinCode, via: 'phone', checkedOn: today };
  return null;
}

/**
 * The gym facts from a "My membership" answer: a pass (no end), the running plan (or the renewal after it), a
 * plan that starts later, or the plan that ended last. null = the gym's list shows no plan for this member (or
 * the member's number is not linked yet), so the gym unlocks nothing. `lockAfterEnd` is carried over. PURE.
 */
export function gymFactsFrom(memberId: string, a: MembershipAnswer, lockAfterEnd: boolean | null): PlanBlob['gym'] {
  if (!a.ok) return null;
  // A pass (FITPASS...; also the device UAT's pass stand-in) has no end.
  if (a.pass) return { memberId, gymName: a.gymName, endsOn: null, lockAfterEnd };
  const endsOn = a.next?.endsOn ?? a.current?.endsOn ?? a.lastEndedOn;
  if (!endsOn) return null;
  return { memberId, gymName: a.gymName, endsOn, lockAfterEnd };
}

/**
 * R-721 (G2 item 18): the gym facts after a "My membership" answer. An answer that says nothing about the
 * membership (the gym's server offline, a retyped name, a shared number) keeps the last facts for the same gym
 * link, so gym Plus never vanishes for an hour of downtime; the kept end date still runs out on its own. "Not on
 * the gym's list" and "no number linked" clear them, as before. A good answer is read as before. PURE.
 */
const KEEP_ON: readonly MembershipProblem[] = ['GYM_NOT_ONLINE', 'NAME_MISMATCH', 'SHARED_NUMBER'];
export function gymAfterAnswer(prev: PlanBlob['gym'], memberId: string, a: MembershipAnswer, lockAfterEnd: boolean | null): PlanBlob['gym'] {
  if (a.ok) return gymFactsFrom(memberId, a, lockAfterEnd);
  if (prev && prev.memberId === memberId && KEEP_ON.includes(a.problem)) return prev;
  return null;
}

/**
 * R-721 (G2 item 20): what to send the watch about the lock. A lock never arrives in the middle of an open
 * workout (it waits until the workout is finished or thrown away); an unlock goes at once; nothing is sent twice.
 * `last` = what was sent last (null = nothing yet). PURE.
 */
export function watchLockMove(locked: boolean, last: 'locked' | 'open' | null, workoutOpen: boolean): 'lock' | 'unlock' | null {
  if (locked) return last === 'locked' || workoutOpen ? null : 'lock';
  return last === 'open' ? null : 'unlock';
}

/** R-1059: may the made-up WhatsApp answer link be read ('joinProof' or 'memberPlan' stand-in)? PURE. */
export function hasQaJoinProofStandIn(extra: unknown): boolean {
  const list = extra && typeof extra === 'object' ? (extra as { qaStandIns?: unknown }).qaStandIns : undefined;
  return Array.isArray(list) && (list.includes('joinProof') || list.includes('memberPlan'));
}

/** Is the test switch allowed in this build (QA builds with the 'memberPlan' stand-in)? PURE. */
export function hasQaPlanStandIn(extra: unknown): boolean {
  const list = extra && typeof extra === 'object' ? (extra as { qaStandIns?: unknown }).qaStandIns : undefined;
  return Array.isArray(list) && list.includes('memberPlan');
}

/**
 * F217 (0.78.0 review, R-560): may the Plan page and the "Find my gym" page ("every feature free") open? Only
 * while the plan switch is on (on since R-721). Off, a link such as mettleup://plus or mettleup://find-gym leaves
 * at once: nothing there is true for a member while every feature is free for everyone.
 * QA builds with the 'memberPlan' stand-in keep both open, as their test switch already does (the cloud phone test
 * opens them with the switch off, then on). PURE.
 */
export function plusPagesOpen(qaBuild: boolean, gateOn: boolean = MEMBER_PLAN_GATE_ON): boolean {
  return gateOn || qaBuild;
}

/**
 * R-899: the iPhone switch as this build reads it. IPHONE_PAYMENTS_LIVE, or (iPhone simulator test runs only) the
 * build setting EXPO_PUBLIC_IPHONE_STOREKIT_TEST=1 that only the iPhone test workflow sets, never a store build.
 * Never read on Android. In that test build it is on only when the app was launched with the argument
 * forgeStoreKitTest (the Plus flows do; every other iPhone flow sees the app as before; run 47325152822).
 */
export function iphonePaymentsLiveHere(): boolean {
  return IPHONE_PAYMENTS_LIVE || (process.env.EXPO_PUBLIC_IPHONE_STOREKIT_TEST === '1' && storeKitTestLaunch());
}

let storeKitTestRun: boolean | null = null;
/** The launch argument, read once from the iPhone module (false when it is missing or anything breaks). */
function storeKitTestLaunch(): boolean {
  if (storeKitTestRun !== null) return storeKitTestRun;
  storeKitTestRun = false;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const core = require('expo-modules-core') as { requireOptionalNativeModule: (n: string) => unknown };
    const m = core.requireOptionalNativeModule('ForgeBilling') as { storeKitTestLaunch?: () => boolean } | null;
    storeKitTestRun = typeof m?.storeKitTestLaunch === 'function' && m.storeKitTestLaunch() === true;
  } catch {
    storeKitTestRun = false;
  }
  return storeKitTestRun;
}

/**
 * R-899: is this phone an iPhone whose split is still off (so every place answers as before R-899: everything
 * open, no Plan page, row, pill or card)? Reads planOnThisPhone, the one family check; the gate itself is checked
 * by each place's Android rule, so iPhone with its switch on answers exactly as Android. PURE.
 */
function iphoneSplitOff(iphone: boolean, iphonePaymentsLive: boolean): boolean {
  if (!iphone) return false;
  return !planOnThisPhone('ios', true, MEMBER_PAYMENTS_LIVE, iphonePaymentsLive, false).split;
}

/**
 * R-715, R-721, R-899: which Plus page may open (the Plan page, Find my gym). Android: as plusPagesOpen. iPhone:
 * never while IPHONE_PAYMENTS_LIVE is off (no App Store purchase, Apple 3.1.1); with it on, as Android. PURE.
 */
export function plusPageOpen(i: {
  page: 'plus' | 'find-gym';
  qaBuild: boolean;
  gateOn?: boolean;
  iphone: boolean;
  why: MemberAccess['why'];
  iphonePaymentsLive?: boolean;
}): boolean {
  if (iphoneSplitOff(i.iphone, i.iphonePaymentsLive ?? iphonePaymentsLiveHere())) return false;
  return plusPagesOpen(i.qaBuild, i.gateOn ?? MEMBER_PLAN_GATE_ON);
}

/** R-715, R-721, R-899: is Settings' "Plan" row shown? Whenever the plan switch is on (iPhone: only with its switch on). PURE. */
export function plusRowShown(why: MemberAccess['why'], iphone: boolean, iphonePaymentsLive: boolean = iphonePaymentsLiveHere()): boolean {
  if (iphoneSplitOff(iphone, iphonePaymentsLive)) return false;
  return why !== 'off';
}

/**
 * R-721: the PLUS pill in the Workout tab corner. Shown for Plus that is the member's own standing (a gym, its
 * grace week, a staff role, a purchase, or R-1405 the gift for life); never in the free month, so connecting a gym visibly changes the
 * corner. iPhone: only with its switch on (R-899). PURE.
 */
export function planLabelShown(a: MemberAccess, iphone: boolean, iphonePaymentsLive: boolean = iphonePaymentsLiveHere()): boolean {
  if (iphoneSplitOff(iphone, iphonePaymentsLive)) return false;
  return a.why === 'gym' || a.why === 'staff' || a.why === 'bought' || a.why === 'gift';
}

/** R-721: the "Connect your gym membership" card on the Gym tab: every plan except gym or staff Plus and Plus for life. iPhone: only with its switch on (R-899). PURE. */
export function connectCardShown(a: MemberAccess, iphone: boolean, iphonePaymentsLive: boolean = iphonePaymentsLiveHere()): boolean {
  if (iphoneSplitOff(iphone, iphonePaymentsLive)) return false;
  return a.why === 'trial' || a.why === 'free' || a.why === 'bought';
}

/** R-721: the Plan page's two cards and which one is marked Active (Plus in the free month, never Basic then). PURE. */
export function planCards(a: MemberAccess): { active: 'basic' | 'plus' } {
  return { active: a.why === 'free' ? 'basic' : 'plus' };
}

/**
 * Who gets what, for this blob on `realToday` (a QA build's made-up today wins there). PURE.
 * R-715, R-721: on iPhone every case answers 'off' (everything open, no count-down, no pop-up, no Plus words)
 * while IPHONE_PAYMENTS_LIVE is off (R-899): a lock that only a gym membership opens is an Apple 3.1.1 review risk.
 * With it on, Plus can be bought with Apple, so iPhone answers exactly as Android.
 */
export function accessOf(
  b: PlanBlob,
  realToday: string,
  qaBuild: boolean,
  gateOn: boolean = MEMBER_PLAN_GATE_ON,
  iphone: boolean = false,
  iphonePaymentsLive: boolean = iphonePaymentsLiveHere(),
): MemberAccess {
  if (iphoneSplitOff(iphone, iphonePaymentsLive)) return { all: true, why: 'off' };
  return accessOnAndroid(b, realToday, qaBuild, gateOn);
}

function accessOnAndroid(b: PlanBlob, realToday: string, qaBuild: boolean, gateOn: boolean): MemberAccess {
  const today = planToday(b, realToday, qaBuild);
  return memberAccess({
    today,
    gateOn: gateOn || (qaBuild && b.qaGateOn),
    trialStartedOn: b.trialStartedOn,
    bought: b.bought,
    staff: b.staff,
    gym: b.gym,
    gift: b.gift,
  });
}

/**
 * The day the app counts as today for this blob: a QA build's made-up day, else the phone day but never earlier
 * than the server's India day minus 1 (R-633, A11: a clock set back reopens nothing). PURE.
 */
export function planToday(b: PlanBlob, realToday: string, qaBuild: boolean): string {
  if (qaBuild && b.qaToday) return b.qaToday;
  return planClockToday(realToday, b.serverDay ?? null);
}

/**
 * R-633 G5 (A1, 3 Dec 2026): the free month's first day after a FRESH answer from our server (its India day,
 * `serverDay`). A kept start more than a day after the server's day cannot be real (the clock was set forward on
 * day 1): it moves back to the server's day, so the month never runs "30 days left" until that future day. One day
 * of slack keeps a phone in a time zone ahead of India. Only the server's day moves it, never the phone's own
 * clock (a clock reset to the past after a flat battery must not end a free month). PURE.
 */
export function trialStartAfterServer(prev: string | null, serverDay: string): string | null {
  const d = planDay(serverDay);
  if (!prev || !d) return prev;
  return prev > planAddDays(d, 1) ? d : prev;
}

/** Which one-time pop-up is due now, if any (each free month shows each once). PURE. */
export function duePopUp(a: MemberAccess, b: PlanBlob): { kind: 'soon'; lastDay: string; daysLeft: number } | { kind: 'ended'; lastDay: string } | null {
  if (a.why === 'trial' && a.daysLeft <= 5 && b.seenSoon !== a.lastDay) return { kind: 'soon', lastDay: a.lastDay, daysLeft: a.daysLeft };
  if (a.why === 'free' && a.trialEndedOn && !a.gymEnded && b.seenEnded !== a.trialEndedOn) return { kind: 'ended', lastDay: a.trialEndedOn };
  return null;
}

/** R-1405: the made-up account of the QA links, and the first day whose workouts count for it. */
export const QA_LIFE_BY = 'qa';
export const QA_LIFE_SINCE = '2020-01-01';

/** R-1405, QA builds only: what the kept record holds after `life=<v>`. "offline" is no answer, so it changes nothing. PURE. */
function qaLifeFacts(v: string, today: string, at: number): Partial<PlanBlob> {
  if (v === 'given') return { gift: { by: QA_LIFE_BY, givenOn: today }, giftShow: true, giftTold: false, giftAsk: null };
  if (v !== 'open' && v !== 'full' && v !== 'off') return {};
  return {
    gift: null,
    giftShow: false,
    giftTold: false,
    giftAsk: { by: QA_LIFE_BY, state: v, promise: v === 'open', since: QA_LIFE_SINCE, at },
  };
}

/**
 * QA builds only: mettleup://qa-plan?gate=1&day=26&bought=yearly&staff=Iron%20Temple&gym=Iron%20Temple&ends=2026-12-01
 * &lock=1&today=2026-12-15&reset=1 -> the blob it makes. `day` = which day of the free month today is (1-based;
 * 31 = ended). PURE.
 */
export function qaPlanFrom(b: PlanBlob, p: Record<string, string | undefined>, realToday: string): PlanBlob {
  let out: PlanBlob = p.reset === '1' ? { ...EMPTY_PLAN, trialStartedOn: null } : { ...b };
  if (p.gate === '1') out.qaGateOn = true;
  if (p.gate === '0') out.qaGateOn = false;
  if (p.today !== undefined) out.qaToday = planDay(p.today);
  const today = out.qaToday ?? realToday;
  const day = p.day ? Number(p.day) : NaN;
  if (Number.isInteger(day) && day >= 1 && day <= 400) {
    out.trialStartedOn = new Date(Date.parse(`${today}T00:00:00Z`) - (day - 1) * 86_400_000).toISOString().slice(0, 10);
    out.seenSoon = null;
    out.seenEnded = null;
  }
  if (p.bought !== undefined) {
    out.bought = (PLUS_OPTIONS as readonly string[]).includes(p.bought)
      ? { option: p.bought as PlusOption, known: true, until: null, checkedOn: null, by: null }
      : null;
  }
  if (p.staff !== undefined) out.staff = p.staff ? { gymName: p.staff.slice(0, 80), joinCode: 'QAGYM1', via: 'pin', checkedOn: null } : null;
  if (p.gym !== undefined) {
    out.gym = p.gym
      ? { memberId: 'qa', gymName: p.gym.slice(0, 80), endsOn: p.ends ? planDay(p.ends) : null, lockAfterEnd: p.lock === '1' ? true : p.lock === '0' ? false : null }
      : null;
  }
  // R-1405: life=open|given|full|off|offline is the made-up answer of our server, seen=1 = the promise line was seen before.
  if (p.life !== undefined) out = { ...out, ...qaLifeFacts(p.life, today, Date.now()) };
  if (p.seen === '1') out.lifePromise = { by: QA_LIFE_BY, told: false };
  out = cleanPlan(out);
  return out;
}
