/**
 * F56 MettleUp Plus (R-461): what the phone keeps about the member's plan, and the ONE place every screen asks
 * "may this member use that paid feature now?" (memberAccessNow / useMemberAccess / canUseNow). The rules are
 * packages/theme/src/memberPlan.ts; the blob and its checks are memberPlan.ts.
 *
 * While MEMBER_PLAN_GATE_ON is false (today) every answer is "everything open" and nothing here changes what a
 * member sees. Before the kept blob has loaded, the answer is the free month's day 1 (everything open): the app
 * never locks anyone by mistake.
 * Shared code: Android and iPhone alike.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { MEMBER_PAYMENTS_LIVE, MEMBER_PLAN_GATE_ON, canUse, planDay, planOnThisPhone, type MemberAccess, type PaidFeature, type PlusOption } from '@forgeai/theme';

import { todayISO } from '@/lib/date';
import { onIphone } from '@/lib/onIphone';
import type { MembershipAnswer } from '@/shop/membership';

import {
  accessOf,
  cleanPlan,
  EMPTY_PLAN,
  gymAfterAnswer,
  iphonePaymentsLiveHere,
  MEMBER_PLAN_STORAGE_KEY,
  planToday,
  qaPlanFrom,
  staffAfterAnswer,
  trialStartAfterServer,
  type PlanBlob,
} from './memberPlan';
import type { LifeAnswer } from './plusForLife';
import { setQaLife } from './plusForLifeQa';

interface PlanState extends PlanBlob {
  setBlob: (b: Partial<PlanBlob>) => void;
  /** R-1425: the member left the closed gift: not again until the next start of the app. Not saved. */
  lifeLater: boolean;
}

export const useMemberPlan = create<PlanState>()(
  persist(
    (set) => ({
      ...EMPTY_PLAN,
      setBlob: (b) => set(b),
      lifeLater: false,
    }),
    {
      name: MEMBER_PLAN_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s): PlanBlob => ({
        trialStartedOn: s.trialStartedOn,
        bought: s.bought,
        staff: s.staff,
        gym: s.gym,
        seenSoon: s.seenSoon,
        seenEnded: s.seenEnded,
        qaGateOn: s.qaGateOn,
        qaToday: s.qaToday,
        serverDay: s.serverDay,
        gift: s.gift,
        giftShow: s.giftShow,
        giftTold: s.giftTold,
        giftAsk: s.giftAsk,
        lifePromise: s.lifePromise,
        lifeFrom: s.lifeFrom,
        askedAt: s.askedAt,
      }),
      // R-633 (A15): a kept note from before R-633 gets today as its check day, so it is bounded from now on.
      merge: (persisted, current) => ({ ...current, ...cleanPlan(persisted, todayISO()) }),
    },
  ),
);

let qa = false;
/**
 * This build carries the 'memberPlan' stand-in (QA builds for the cloud phone test only). Set once by
 * planSync.startPlanSync from app.json, before the first screen draws; this file stays free of expo-constants
 * so the pure tests (and every store that asks canUseNow) load it under Node.
 */
export function isQaPlanBuild(): boolean {
  return qa;
}
export function setQaPlanBuild(on: boolean): void {
  qa = on;
}

let qaJoin = false;
/**
 * R-1059 (D1): a join always waits for the WhatsApp proof, so every phone test that joins needs the made-up answer
 * (mettleup://qa-plan?find=found|none). The 'joinProof' stand-in lets ONLY that answer in, without the plan pages
 * the 'memberPlan' stand-in opens (the iPhone runs, the journeys and the phone conditions). 'memberPlan' implies it.
 */
export function isQaJoinProofBuild(): boolean {
  return qa || qaJoin;
}
export function setQaJoinProofBuild(on: boolean): void {
  qaJoin = on;
}

function blob(): PlanBlob {
  return useMemberPlan.getState();
}

/**
 * R-899: does the Plus/Basic split apply on THIS phone (the one family check, planOnThisPhone)? Android: the plan
 * switch. iPhone: only with IPHONE_PAYMENTS_LIVE (or the simulator test build) on. Never throws.
 */
export function splitOnThisPhone(): boolean {
  try {
    return planOnThisPhone(onIphone() ? 'ios' : 'android', MEMBER_PLAN_GATE_ON || isQaPlanBuild(), MEMBER_PAYMENTS_LIVE, iphonePaymentsLiveHere(), false).split;
  } catch {
    return false;
  }
}

/**
 * Who gets what right now. Never throws (anything odd = everything open). R-715, R-899: iPhone counts no free
 * month while its switch is off, so the month starts the day IPHONE_PAYMENTS_LIVE first reaches the phone.
 */
export function memberAccessNow(): MemberAccess {
  try {
    return accessOf(blob(), todayISO(), isQaPlanBuild(), undefined, onIphone());
  } catch (e) {
    console.warn('[plan] access check failed; everything open', e);
    return { all: true, why: 'off' };
  }
}

/** The day the plan counts as today (a QA build's made-up day wins there). */
export function planTodayNow(): string {
  return planToday(blob(), todayISO(), isQaPlanBuild());
}

/** May the member use this paid feature now? Never throws (true on any doubt). */
export function canUseNow(feature: PaidFeature): boolean {
  return canUse(memberAccessNow(), feature);
}

/** The same answer for a screen, redrawn when the kept plan changes. */
export function useMemberAccess(): MemberAccess {
  // Each field the answer reads, picked one by one so an unrelated change redraws nothing.
  const s = useMemberPlan();
  return accessOf(s, todayISO(), isQaPlanBuild(), undefined, onIphone());
}

/** Start the free month on its first day with the plan switched on. Never throws. */
export function startTrialIfDue(): void {
  try {
    const a = memberAccessNow();
    if (a.why === 'off' || blob().trialStartedOn) return;
    useMemberPlan.getState().setBlob({ trialStartedOn: planTodayNow() });
  } catch (e) {
    console.warn('[plan] the free month could not be started', e);
  }
}

/** "My membership" answered for the joined gym (membershipKept.ts): keep what it says about a plan or pass. */
export function noteMembership(memberId: string, answer: MembershipAnswer): void {
  try {
    const prev = blob().gym;
    const lock = prev && prev.memberId === memberId ? prev.lockAfterEnd : null;
    // R-721 (G2 item 18): an answer that says nothing about the membership keeps the last facts.
    const gym = gymAfterAnswer(prev, memberId, answer, lock);
    if (JSON.stringify(gym) !== JSON.stringify(prev)) useMemberPlan.getState().setBlob({ gym });
  } catch (e) {
    console.warn('[plan] the gym plan could not be kept', e);
  }
}

/** The gym owner's switch (0070) as the gym's server said it, for this member's link. */
export function noteGymLock(memberId: string, lockAfterEnd: boolean | null): void {
  const g = blob().gym;
  if (!g || g.memberId !== memberId || g.lockAfterEnd === lockAfterEnd) return;
  useMemberPlan.getState().setBlob({ gym: { ...g, lockAfterEnd } });
}

/**
 * "Find my gym with my number" found this gym's plan for the proven number and the join linked it (0068): keep
 * the plan's end (null = a pass) for this link at once. Later "My membership" answers keep it up to date.
 */
export function noteFoundGym(memberId: string, gymName: string, endsOn: string | null): void {
  const prev = blob().gym;
  const lockAfterEnd = prev && prev.memberId === memberId ? prev.lockAfterEnd : null;
  useMemberPlan.getState().setBlob({ gym: { memberId, gymName: gymName.trim().slice(0, 80) || 'your gym', endsOn, lockAfterEnd } });
}

/** The phone left the gym (or joined another): the gym unlocks nothing any more. */
export function forgetGym(): void {
  if (blob().gym) useMemberPlan.getState().setBlob({ gym: null });
}

/**
 * Proved staff of this gym: `via` 'pin' = "Do you run a gym on MettleUp?" (the admin-app PIN); 'phone' = the
 * gym's list for this proven phone number, just now (a tap on a fresh match, or phone sign-in). R-633 (A3): the
 * proof day is kept, so the unlock counts STAFF_RECHECK_DAYS from it and a fresh answer renews or ends it.
 */
export function noteStaff(gymName: string, joinCode: string, via: 'pin' | 'phone' = 'pin'): void {
  const prev = blob().staff;
  // A PIN proof is never replaced by a phone-list one (the PIN is the stronger proof, and the list cannot end it).
  if (via === 'phone' && prev?.via === 'pin' && prev.joinCode === joinCode) return;
  useMemberPlan.getState().setBlob({
    staff: { gymName: gymName.trim().slice(0, 80) || 'your gym', joinCode, via, checkedOn: todayISO() },
  });
}

/**
 * R-633 (A3): a FRESH answer from the gym's list for this phone number (never a cached one). Renews a phone
 * staff unlock the list still shows, ends one it no longer shows, keeps a PIN one, and keeps staff of the joined
 * gym when nothing was kept. Never throws.
 */
export function noteStaffAnswer(
  staffGyms: readonly { gymName: string; joinCode: string }[],
  newHere: { gymName: string; joinCode: string } | null,
): void {
  try {
    const prev = blob().staff;
    const next = staffAfterAnswer(prev, staffGyms, newHere, todayISO());
    if (JSON.stringify(next) !== JSON.stringify(prev)) useMemberPlan.getState().setBlob({ staff: next });
  } catch (e) {
    console.warn('[plan] the staff answer could not be kept', e);
  }
}

/**
 * What Google Play, the App Store (iPhone, R-899), our server or the QA stand-in store says this account owns now; null = nothing.
 * R-633 (A4, A9, A2): every good check writes its day (that is what keeps the note counting); `info` carries
 * whether the plan type is known, the paid-up end (server only) and the account the server checked it for.
 */
export function noteBought(
  option: PlusOption | null,
  info?: { known?: boolean; until?: string | null; by?: string | null; store?: 'apple' | null },
): void {
  const bought = option
    ? {
        option,
        known: info?.known ?? true,
        until: planDay(info?.until ?? null),
        checkedOn: todayISO(),
        by: info?.by ?? null,
        ...(info?.store === 'apple' ? { store: 'apple' as const } : {}),
      }
    : null;
  if (JSON.stringify(bought) !== JSON.stringify(blob().bought)) useMemberPlan.getState().setBlob({ bought });
}

/** R-870 (iPhone): a purchase waits for a parent since now, or (false) it waits no more. */
export function noteAsked(waits: boolean): void {
  if (waits || blob().askedAt !== null) useMemberPlan.getState().setBlob({ askedAt: waits ? Date.now() : null });
}

/**
 * R-633 (A11): the server's India day from its last answer. The plan clock never runs more than a day behind the
 * newest one ever seen (an older answer never moves it back). Called only with a FRESH answer (plus-check,
 * member_plan_day).
 */
export function noteServerDay(day: string | null): void {
  const d = planDay(day);
  const prev = blob().serverDay;
  if (d && (!prev || d > prev)) useMemberPlan.getState().setBlob({ serverDay: d });
  // R-633 G5 (A1): a fresh server day also moves back a free-month start day that lies in the future (clock set
  // forward on day 1). The phone's own clock never moves it.
  // A QA build's made-up day keeps the start it set (the device UAT counts days from it).
  if (!d || (isQaPlanBuild() && blob().qaToday)) return;
  const start = blob().trialStartedOn;
  const next = trialStartAfterServer(start, prev && prev > d ? prev : d);
  if (next !== start) useMemberPlan.getState().setBlob({ trialStartedOn: next });
}

/** R-633: the account's free-month first day as the server keeps it (the earliest one; a reinstall cannot restart it). */
export function noteServerTrialStart(day: string | null): void {
  const d = planDay(day);
  const prev = blob().trialStartedOn;
  if (d && (!prev || d < prev)) useMemberPlan.getState().setBlob({ trialStartedOn: d });
}

/** The "ends soon" / "has ended" pop-up was shown for this free month. */
export function markSeen(kind: 'soon' | 'ended', lastDay: string): void {
  useMemberPlan.getState().setBlob(kind === 'soon' ? { seenSoon: lastDay } : { seenEnded: lastDay });
}

/**
 * Erase all data: the staff unlock, the gym unlock and what Google Play said go (Play is asked again; "I already
 * paid" brings a purchase back). The free month's first day and the server day stay: they are the plan's clock,
 * not the member's data, and an erase must not start a new free month. R-1405: the gift for life goes too (the next
 * sign-in brings it back); `lifeFrom` stays, so workouts from before a deleted account never give a second gift.
 */
export function forgetOnErase(): void {
  useMemberPlan.getState().setBlob({
    staff: null,
    gym: null,
    bought: null,
    qaGateOn: false,
    qaToday: null,
    gift: null,
    giftShow: false,
    giftTold: false,
    giftAsk: null,
    lifePromise: null,
  });
}

/**
 * R-1405: our server's answer about Plus for life for the account `by`. A gift is kept with no end; for a gift that is
 * already kept a second answer never shows the page again. No answer (null) changes nothing.
 */
export function noteLifeAnswer(answer: LifeAnswer | null, by: string): void {
  if (!answer || !by) return;
  const b = blob();
  if (answer.state === 'given') {
    const kept = b.gift?.by === by;
    if (!kept) useMemberPlan.setState({ lifeLater: false });
    useMemberPlan.getState().setBlob({
      gift: { by, givenOn: answer.givenOn },
      giftShow: answer.show && (!kept || b.giftShow),
      giftTold: !answer.show,
      giftAsk: null,
    });
    return;
  }
  useMemberPlan.getState().setBlob({
    giftAsk: { by, state: answer.state, promise: answer.promise, since: answer.since, at: Date.now() },
  });
}

/** R-1405: a quiet line is on the finish page: the promise is remembered for this account; "all places are taken" is told once. */
export function lifeLineDrawn(kind: 'promise' | 'taken', by: string): void {
  const p = blob().lifePromise;
  const mine = p?.by === by;
  if (kind === 'promise' && !mine) useMemberPlan.getState().setBlob({ lifePromise: { by, told: false } });
  if (kind === 'taken' && !(mine && p?.told)) useMemberPlan.getState().setBlob({ lifePromise: { by, told: true } });
}

/** R-1405: the gift is open, "MettleUp Plus is yours." is on the screen: never again on this phone. The server is told by planSync. */
export function lifeShown(): void {
  if (blob().giftShow) useMemberPlan.getState().setBlob({ giftShow: false });
}

/** R-1425: the page is gone. A gift that is still closed comes again at the next start of the app, not in this run. */
export function lifeLater(): void {
  useMemberPlan.setState({ lifeLater: true });
}

/** R-1405: is the page still to be shown, on a phone that says the word Plus? */
export function lifePageDue(): boolean {
  const b = blob();
  return b.gift !== null && b.giftShow && !useMemberPlan.getState().lifeLater && memberAccessNow().why !== 'off';
}

/**
 * R-1405: the account is being deleted. The workouts stay on the phone, so with a gift only workouts that start after
 * this moment count again: old ones never give a second gift. No gift: nothing is written.
 */
export function lifeGone(): void {
  if (blob().gift) useMemberPlan.getState().setBlob({ lifeFrom: Date.now() });
}

/** R-1405: does the delete question name Plus for life? With a gift, on a phone that says the word Plus. */
export function deleteTakesLife(): boolean {
  return blob().gift !== null && memberAccessNow().why !== 'off';
}

/**
 * R-1405: `by` is signed in now (null = nobody). The gift and the kept answer of another account go; undefined ("could
 * not tell", for example with no internet) changes nothing.
 */
export function dropGiftUnless(by: string | null | undefined): void {
  if (by === undefined) return;
  const b = blob();
  const next: Partial<PlanBlob> = {};
  if (b.gift && b.gift.by !== by) Object.assign(next, { gift: null, giftShow: false, giftTold: false });
  if (b.giftAsk && b.giftAsk.by !== by) next.giftAsk = null;
  if (Object.keys(next).length > 0) useMemberPlan.getState().setBlob(next);
}

/** QA builds only (mettleup://qa-plan): set the test switch, the day and the facts. Ignored elsewhere. */
export function applyQaPlan(params: Record<string, string | undefined>): boolean {
  if (!isQaPlanBuild()) return false;
  const next = qaPlanFrom(blob(), params, todayISO());
  // R-1405: the made-up server gives the same answer to each later ask (plusServer.askPlusLife).
  if (params.life !== undefined || params.reset === '1') setQaLife(params.life);
  useMemberPlan.getState().setBlob(next);
  return true;
}
