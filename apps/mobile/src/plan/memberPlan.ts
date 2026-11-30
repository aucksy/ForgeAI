/**
 * F56 MettleUp Plus (R-461) on the phone: the PURE half of what the phone keeps (the free month's first day,
 * what Google Play said, the staff and gym unlock) and how it turns into "who gets what". The rules themselves
 * are shared with the admin app: packages/theme/src/memberPlan.ts. memberPlanStore.ts keeps the blob.
 * Shared code: Android and iPhone alike.
 */
import { MEMBER_PLAN_GATE_ON, PLUS_OPTIONS, memberAccess, planClockToday, planDay, type GymUnlockFacts, type MemberAccess, type PlusOption } from '@forgeai/theme';

import type { MembershipAnswer } from '@/shop/membership';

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
}

export interface PlanBought {
  option: PlusOption;
  known: boolean;
  until: string | null;
  checkedOn: string | null;
  by: string | null;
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
};

export const MEMBER_PLAN_STORAGE_KEY = 'mettleup-member-plan';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max = 80): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');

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

/** Is the test switch allowed in this build (QA builds with the 'memberPlan' stand-in)? PURE. */
export function hasQaPlanStandIn(extra: unknown): boolean {
  const list = extra && typeof extra === 'object' ? (extra as { qaStandIns?: unknown }).qaStandIns : undefined;
  return Array.isArray(list) && list.includes('memberPlan');
}

/**
 * F217 (0.78.0 review, R-560): may the MettleUp Plus page (prices, Buy) and the "Find my gym" page ("every feature
 * free") open? Only while the plan switch is on. Off (store builds today), a link such as mettleup://plus or
 * mettleup://find-gym leaves at once: nothing there is true for a member while every feature is free for everyone.
 * QA builds with the 'memberPlan' stand-in keep both open, as their test switch already does (the cloud phone test
 * opens them with the switch off, then on). PURE.
 */
export function plusPagesOpen(qaBuild: boolean, gateOn: boolean = MEMBER_PLAN_GATE_ON): boolean {
  return gateOn || qaBuild;
}

/**
 * R-715 (30 Nov 2026): which Plus page may open. Android: as plusPagesOpen. iPhone has no App Store purchase
 * yet, so the buy page and "Find my gym" (which leads to it) never open there; the Plus page opens only to show
 * Plus that a gym or a staff role already gives (no price, no Buy). PURE.
 */
export function plusPageOpen(i: {
  page: 'plus' | 'find-gym';
  qaBuild: boolean;
  gateOn?: boolean;
  iphone: boolean;
  why: MemberAccess['why'];
}): boolean {
  if (i.iphone) return i.page === 'plus' && (i.why === 'gym' || i.why === 'staff');
  return plusPagesOpen(i.qaBuild, i.gateOn ?? MEMBER_PLAN_GATE_ON);
}

/** R-715: is Settings' "MettleUp Plus" row shown? Android: whenever Plus is on. iPhone: only gym or staff Plus. PURE. */
export function plusRowShown(why: MemberAccess['why'], iphone: boolean): boolean {
  if (iphone) return why === 'gym' || why === 'staff';
  return why !== 'off';
}

/**
 * Who gets what, for this blob on `realToday` (a QA build's made-up today wins there). PURE.
 * R-715: on iPhone the free month and the free part answer 'off' (everything open, no count-down, no pop-up),
 * because nothing can be bought there yet. Gym, staff and an earlier purchase answer as on Android.
 * R-716: a gym plan that ended at a gym that locks the extras ('free' with gymEnded) stays locked on iPhone too,
 * exactly as on Android; the gym asked for it, and it does not depend on a purchase.
 */
export function accessOf(
  b: PlanBlob,
  realToday: string,
  qaBuild: boolean,
  gateOn: boolean = MEMBER_PLAN_GATE_ON,
  iphone: boolean = false,
): MemberAccess {
  const a = accessOnAndroid(b, realToday, qaBuild, gateOn);
  if (iphone && (a.why === 'trial' || (a.why === 'free' && !a.gymEnded))) return { all: true, why: 'off' };
  return a;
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

/** Which one-time pop-up is due now, if any (each free month shows each once). PURE. */
export function duePopUp(a: MemberAccess, b: PlanBlob): { kind: 'soon'; lastDay: string; daysLeft: number } | { kind: 'ended'; lastDay: string } | null {
  if (a.why === 'trial' && a.daysLeft <= 5 && b.seenSoon !== a.lastDay) return { kind: 'soon', lastDay: a.lastDay, daysLeft: a.daysLeft };
  if (a.why === 'free' && a.trialEndedOn && !a.gymEnded && b.seenEnded !== a.trialEndedOn) return { kind: 'ended', lastDay: a.trialEndedOn };
  return null;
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
  out = cleanPlan(out);
  return out;
}
