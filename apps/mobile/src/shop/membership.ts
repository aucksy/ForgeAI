/**
 * "My membership" (OWNER-INBOX #6, decided 18 Oct 2026) — the PURE half. The gym's own records say
 * which plan the member is on (supabase/migrations/0023_member_membership.sql): its name and end,
 * days left, a renewal already paid, personal-training sessions used, and days at the gym this
 * month. No money is ever shown: the member's number is not verified (see 0023). This file reads
 * the answer and picks every word; MembershipCard.tsx lays them out.
 */
import { addDays, daysBetween, tinyDateWithYear } from '@/lib/date';

import { deskFrom, FRONT_DESK_WORDS, joinWaitingFrom, type Desk, type DeskWhy } from './frontDesk';

export type MembershipProblem = 'NO_PHONE' | 'NOT_ON_ROSTER' | 'GYM_NOT_ONLINE' | 'NAME_MISMATCH' | 'SHARED_NUMBER';
const PROBLEMS: readonly MembershipProblem[] = ['NO_PHONE', 'NOT_ON_ROSTER', 'GYM_NOT_ONLINE', 'NAME_MISMATCH', 'SHARED_NUMBER'];

export interface PlanSpan {
  planName: string;
  startsOn: string;
  endsOn: string;
}

export interface CurrentPlan extends PlanSpan {
  ptSessions: number | null;
  ptUsed: number;
  trainer: string | null;
}

export type MembershipAnswer =
  | {
      ok: true;
      gymName: string;
      memberName: string;
      /** The gym's today (India), from the server. */
      day: string;
      current: CurrentPlan | null;
      next: PlanSpan | null;
      lastEndedOn: string | null;
      visitsThisMonth: number;
      /**
       * F123 (supabase 0055): the pass company (FITPASS, cultpass...) when the member trains here on
       * a pass, else null. A server without 0055 sends none: null.
       */
      pass?: string | null;
      /** QA builds only: the pass came from the device UAT's stand-in plan (withQaPassStandIn). */
      qaStandIn?: boolean;
      /** R-950 (supabase 0147): the gym's front desk, sent only while no plan runs today. */
      desk?: Desk | null;
    }
  | {
      ok: false;
      problem: MembershipProblem;
      gymName: string;
      /** R-950 (0147, 0150): her "Joined online" request waits at the desk. */
      joinWaiting?: { planName: string; startsOn: string | null } | null;
      /** R-1014 (0153, 0161): the desk declined her newest join request (no reason, ever); `at` = epoch ms or null. */
      joinDeclined?: { at: number | null } | null;
      /** R-1014 (0161): the gym's front desk, sent with a declined request. */
      desk?: Desk | null;
      /**
       * 1b (0167, design E2): her "Ask the desk to add me" request waits at the desk; `at` = epoch ms or null. R-1135:
       * `photo` = a photo of her face is with it (true) or not (false); missing = the request takes no photo.
       */
      deskAsk?: { at: number | null; photo?: boolean } | null;
      /** 1b (0167, design E2, E11): the desk closed her request as not a member (30 days); the desk comes with it. */
      deskAskDeclined?: boolean;
      /** 1b (0167, E11 build): with deskAskDeclined, the gym takes members online ("Become a member"). Missing = no. */
      joinOpen?: boolean;
    };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const day = (v: unknown): string | null => (typeof v === 'string' && ISO.test(v) ? v : null);

function spanFrom(v: unknown): PlanSpan | null {
  if (!isObj(v)) return null;
  const startsOn = day(v.startsOn);
  const endsOn = day(v.endsOn);
  if (!startsOn || !endsOn) return null;
  return { planName: str(v.planName) || 'Your plan', startsOn, endsOn };
}

/** The server's answer, checked; null when it is not one. PURE. */
export function membershipFromRow(raw: unknown): MembershipAnswer | null {
  const r = Array.isArray(raw) ? raw[0] : raw;
  if (!isObj(r)) return null;
  const gymName = str(r.gymName) || 'Your gym';
  const problem = PROBLEMS.find((p) => p === r.error);
  if (problem) {
    const joinWaiting = problem === 'NOT_ON_ROSTER' ? joinWaitingFrom(r.joinWaiting) : null;
    if (joinWaiting) return { ok: false, problem, gymName, joinWaiting };
    // 1b (design E2): her desk request waits, or the desk closed it as not a member (with the desk's contact).
    if (problem === 'NOT_ON_ROSTER' && isObj(r.deskAsk)) {
      const at = typeof r.deskAsk.at === 'number' && Number.isFinite(r.deskAsk.at) ? r.deskAsk.at : null;
      // R-1135: the photo's part only when the server says it (missing: no line about a photo on the card).
      return { ok: false, problem, gymName, deskAsk: typeof r.deskAsk.photo === 'boolean' ? { at, photo: r.deskAsk.photo } : { at } };
    }
    if (problem === 'NOT_ON_ROSTER' && r.deskAskDeclined === true) {
      const desk = deskFrom(r);
      // E11 build: joinOpen only when the server says true (no answer = the gym takes no members online).
      const open = r.joinOpen === true ? { joinOpen: true } : {};
      return desk ? { ok: false, problem, gymName, deskAskDeclined: true, ...open, desk } : { ok: false, problem, gymName, deskAskDeclined: true, ...open };
    }
    // R-1014: an open request wins (the desk reopened it); only a declined one with none open is read here.
    if (problem === 'NOT_ON_ROSTER' && isObj(r.joinDeclined)) {
      const at = typeof r.joinDeclined.at === 'number' && Number.isFinite(r.joinDeclined.at) ? r.joinDeclined.at : null;
      const desk = deskFrom(r);
      return desk ? { ok: false, problem, gymName, joinDeclined: { at }, desk } : { ok: false, problem, gymName, joinDeclined: { at } };
    }
    return { ok: false, problem, gymName };
  }
  if (r.ok !== true) return null;
  const today = day(r.day);
  if (!today) return null;
  const span = spanFrom(r.current);
  // A plan the server sent but whose dates can't be read: show nothing rather than "No plan yet".
  if (r.current != null && !span) return null;
  const c = isObj(r.current) ? r.current : {};
  const pt = typeof c.ptSessions === 'number' && Number.isInteger(c.ptSessions) && c.ptSessions > 0 ? c.ptSessions : null;
  const used = typeof c.ptUsed === 'number' && Number.isInteger(c.ptUsed) && c.ptUsed >= 0 ? c.ptUsed : 0;
  const visits = typeof r.visitsThisMonth === 'number' && Number.isInteger(r.visitsThisMonth) && r.visitsThisMonth >= 0 ? r.visitsThisMonth : 0;
  return {
    ok: true,
    gymName,
    memberName: str(r.memberName),
    day: today,
    current: span ? { ...span, ptSessions: pt, ptUsed: used, trainer: str(c.trainer) || null } : null,
    next: spanFrom(r.next),
    lastEndedOn: day(r.lastEndedOn),
    visitsThisMonth: visits,
    pass: str(r.pass).slice(0, 40) || null,
    desk: deskFrom(r),
  };
}

/** The last answer, kept on the phone per member: { memberId, answer, at }. Erase all data removes it. */
/** R-1014: the desk declined her newest join request and none is open (waiting wins). PURE. */
export function isJoinDeclined(a: MembershipAnswer | null | undefined): boolean {
  return !!a && !a.ok && a.problem === 'NOT_ON_ROSTER' && !!a.joinDeclined && !a.joinWaiting;
}

/** 1b (design E7): what a fresh read says about her desk request. 'in' = she is a member now. PURE. */
export type DeskRead = 'in' | 'waiting' | 'declined' | 'notSent' | FailedRead;

/**
 * join-one-journey F475: a read with no answer. 'offline' = the call never reached a server; 'noAnswer' = a slow or
 * failing server; 'gone' = the gym no longer knows this phone (it removed the join).
 */
export type FailedRead = 'offline' | 'noAnswer' | 'gone';

/** The relink alone (gymApi.apiRelinkRead), with the true reason when it did not link her. */
export type RelinkRead = 'linked' | 'notLinked' | FailedRead;

/**
 * 1b (design E7, E8): a membership answer as a desk-request read. A waiting "Joined online" request also counts as
 * 'waiting' (review P7: never a second request while one waits). Any other answer that is not in: 'notSent'. PURE.
 */
export function deskReadOf(a: MembershipAnswer): Exclude<DeskRead, FailedRead> {
  if (a.ok) return 'in';
  if (a.problem !== 'NOT_ON_ROSTER') return 'notSent';
  if (a.deskAsk || a.joinWaiting) return 'waiting';
  if (a.deskAskDeclined) return 'declined';
  return 'notSent';
}

export const MEMBERSHIP_STORAGE_KEY = 'forgeai-membership';

/** Within this many days of the end, the card asks the member to renew (with nothing paid after it). */
export const RENEW_SOON_DAYS = 7;

export type MembershipTone = 'good' | 'soon' | 'ended' | 'none';

export interface MembershipView {
  tone: MembershipTone;
  /** The big line: the plan's name, or what is missing. */
  title: string;
  /** The line under it: when it ends, and how long that is. */
  when: string | null;
  /** Small lines below, in order (renew, next plan, personal training, days at the gym). */
  lines: string[];
  /**
   * R-917: the card's button, when it has one. 'verify' = "Verify with WhatsApp" (no number yet). 'verifyAgain'
   * (join-one-journey B5, S15) = the same button for a number that the gym's list does not know, or knows under
   * another name.
   */
  action?: 'verify' | 'verifyAgain';
  /** R-950: "Contact the front desk" / "Call the front desk" under the plan-ended card (the renew message). */
  desk?: Desk;
  /** R-1014: which ready message the desk button sends (plan ended, declined, no plan yet). Set with `desk`. */
  deskWhy?: Extract<DeskWhy, 'renew' | 'declined' | 'join'>;
  /** R-950: the plan-ended card's big title ("Your plan has ended", larger than a plan name). */
  big?: boolean;
}

const dayWord = (n: number): string => (n === 1 ? '1 day' : `${n} days`);

/** "Ends 30 Nov · 12 days left", "Ends today", "Ends tomorrow". PURE. */
export function endsLine(endsOn: string, today: string): string {
  const left = daysBetween(today, endsOn);
  const date = tinyDateWithYear(endsOn, today);
  if (left <= 0) return `Ends today, ${date}`;
  if (left === 1) return `Ends tomorrow, ${date}`;
  return `Ends ${date} · ${dayWord(left)} left`;
}

/** What the card says for an answer. PURE. */
export function membershipView(a: MembershipAnswer, _ios = false): MembershipView {
  if (!a.ok) {
    if (a.problem === 'NO_PHONE') {
      // R-917 (approved prototype, 5 Dec 2026): the member verifies with one WhatsApp message instead of a first check-in.
      return {
        tone: 'none',
        title: 'Verify your membership',
        when: null,
        lines: [`Use the phone number you gave ${a.gymName}. Then your plan and your visits show here.`],
        action: 'verify',
      };
    }
    if (a.problem === 'NAME_MISMATCH') {
      return { tone: 'none', title: 'Ask the desk to check your name', when: null, lines: [`${a.gymName}'s list has a different name for the number you checked in with. Your plan shows here once they match.`], action: 'verifyAgain' };
    }
    if (a.problem === 'SHARED_NUMBER') {
      return { tone: 'none', title: 'Your number is shared', when: null, lines: [`More than one ${a.gymName} member has this mobile number. Ask the desk to give each person their own.`] };
    }
    if (a.problem === 'NOT_ON_ROSTER' && a.joinWaiting) {
      // R-950 (approved prototype): her join request waits at the desk; nothing else for her to do.
      const w = a.joinWaiting;
      const lines: string[] = [FRONT_DESK_WORDS.waitingLine];
      if (w.planName) lines.push(FRONT_DESK_WORDS.waitingPlan(w.planName, w.startsOn ? tinyDateWithYear(w.startsOn, w.startsOn) : null));
      return { tone: 'none', title: FRONT_DESK_WORDS.waitingTitle(a.gymName), when: null, lines };
    }
    if (a.problem === 'NOT_ON_ROSTER' && a.deskAsk) {
      // 1b (design E12): ONE card while her desk request waits; MembershipCard adds Try again and Use a different number.
      return { tone: 'none', title: FRONT_DESK_WORDS.deskAskTitle(a.gymName), when: null, lines: [FRONT_DESK_WORDS.deskAskLine] };
    }
    if (a.problem === 'NOT_ON_ROSTER' && a.deskAskDeclined) {
      // 1b (design E11, build 18 Dec 2026): the desk could not find her membership. The full line when the gym takes
      // members online (MembershipCard adds "Become a member", deskAskCard.deskDeclinedButtons), else the first sentence;
      // the desk's WhatsApp or call button when the gym saved a number.
      const become = a.joinOpen === true;
      const v: MembershipView = { tone: 'none', title: FRONT_DESK_WORDS.askDeclinedTitle(a.gymName), when: null, lines: [FRONT_DESK_WORDS.askDeclinedLine(a.gymName, become)] };
      if (a.desk) {
        v.desk = a.desk;
        v.deskWhy = 'declined';
      }
      return v;
    }
    if (a.problem === 'NOT_ON_ROSTER' && a.joinDeclined) {
      // R-1014 (owner, 10 Dec 2026): the desk declined her request: the desk's kind standard line, never the reason,
      // and the front desk as the next step (no "Become a member": no instant re-ask; the desk can reopen it).
      const v: MembershipView = {
        tone: 'none',
        title: FRONT_DESK_WORDS.declinedTitle(a.gymName),
        when: null,
        lines: [FRONT_DESK_WORDS.declinedLine, FRONT_DESK_WORDS.declinedWorkouts],
      };
      if (a.desk) {
        v.desk = a.desk;
        v.deskWhy = 'declined';
      }
      return v;
    }
    if (a.problem === 'NOT_ON_ROSTER') {
      // join-one-journey B5 (S15): never a dead end: MembershipCard adds the verify button and, for adults, the ask.
      return {
        tone: 'none',
        title: FRONT_DESK_WORDS.title,
        when: null,
        lines: [`${a.gymName} does not have the number you used. Verify another number, or ask the desk to add you.`],
        action: 'verifyAgain',
      };
    }
    return { tone: 'none', title: 'Not available yet', when: null, lines: [`${a.gymName} doesn't keep its members' plans in MettleUp yet. Ask the desk.`] };
  }
  const visits = a.visitsThisMonth === 0 ? 'No days at the gym yet this month.' : `${dayWord(a.visitsThisMonth)} at the gym this month.`;
  const nextLine = a.next ? `Next: ${a.next.planName}, from ${tinyDateWithYear(a.next.startsOn, a.day)}.` : null;
  const cur = a.current;
  // F123: a pass member (FITPASS, cultpass...) has no plan to renew; the gym counts each visit for the company.
  // Checked before a running plan: the desk may move a paying member to a pass while an old plan still runs,
  // and the admin panel then shows them as a pass member too (logic/membership.ts there).
  if (a.pass) {
    const lines = [
      `You train at ${a.gymName} with ${a.pass}. There is no plan to renew.`,
      `Scan the gym's check-in QR when you arrive. The gym counts it as a ${a.pass} visit.`,
      visits,
    ];
    if (a.qaStandIn) lines.push(QA_PASS_STAND_IN_NOTE);
    return { tone: 'good', title: `${a.pass} member`, when: null, lines };
  }
  if (cur) {
    const left = daysBetween(a.day, cur.endsOn);
    const soon = !a.next && left <= RENEW_SOON_DAYS;
    const lines: string[] = [];
    if (soon) lines.push('Renew at the desk before it ends.');
    if (nextLine) lines.push(nextLine);
    if (cur.ptSessions) {
      const usedAll = Math.min(cur.ptUsed, cur.ptSessions);
      lines.push(`Personal training: ${usedAll} of ${cur.ptSessions} used${cur.trainer ? `, with ${cur.trainer}` : ''}.`);
    }
    lines.push(visits);
    if (a.qaStandIn) lines.push(QA_FOUND_STAND_IN_NOTE);
    return { tone: soon ? 'soon' : 'good', title: cur.planName, when: endsLine(cur.endsOn, a.day), lines };
  }
  if (a.next) {
    return { tone: 'good', title: a.next.planName, when: `Starts ${tinyDateWithYear(a.next.startsOn, a.day)}`, lines: [visits] };
  }
  if (a.lastEndedOn) {
    // R-950 (approved prototype): "Renew my plan" (PlanRequestPanel, may pay online) and "Contact the front desk".
    const v: MembershipView = {
      tone: 'ended',
      title: FRONT_DESK_WORDS.endedTitle,
      when: null,
      lines: [FRONT_DESK_WORDS.endedLine(tinyDateWithYear(a.lastEndedOn, a.day))],
      big: true,
    };
    if (a.desk) {
      v.desk = a.desk;
      v.deskWhy = 'renew';
    }
    return v;
  }
  // R-1014 (prototype noplan): "Become a member" (PlanRequestPanel's plan choice) and the front desk under it.
  const none: MembershipView = { tone: 'none', title: 'No plan yet', when: null, lines: [`${a.gymName} has no plan for you on record. Ask the desk.`] };
  if (a.desk) {
    none.desk = a.desk;
    none.deskWhy = 'join';
  }
  return none;
}

/**
 * R-1014: an answer back in the server's own shape, so the copy kept for offline (membershipKept.ts) reads back the
 * same through membershipFromRow: the waiting request, the decline and the desk too. PURE.
 */
export function membershipToRow(a: MembershipAnswer): Record<string, unknown> {
  const desk = (d: Desk | null | undefined) => (d ? { deskPhone: d.phone, deskWhatsApp: d.whatsApp } : {});
  if (!a.ok) {
    return {
      error: a.problem,
      gymName: a.gymName,
      ...(a.joinWaiting ? { joinWaiting: a.joinWaiting } : {}),
      ...(a.joinDeclined ? { joinDeclined: a.joinDeclined } : {}),
      ...(a.deskAsk ? { deskAsk: a.deskAsk } : {}),
      ...(a.deskAskDeclined ? { deskAskDeclined: true } : {}),
      ...(a.deskAskDeclined && a.joinOpen ? { joinOpen: true } : {}),
      ...desk(a.desk),
    };
  }
  return {
    ok: true,
    gymName: a.gymName,
    memberName: a.memberName,
    day: a.day,
    current: a.current,
    next: a.next,
    lastEndedOn: a.lastEndedOn,
    visitsThisMonth: a.visitsThisMonth,
    pass: a.pass ?? null,
    ...desk(a.desk),
  };
}

/** "Updated 6:42 pm" under an answer kept from before (offline). PURE. */
export function keptLine(atMs: number, nowMs: number, clock: (ms: number) => string): string {
  const sameDay = new Date(atMs).toDateString() === new Date(nowMs).toDateString();
  return sameDay ? `No internet. As of ${clock(atMs)} today.` : 'No internet. As of an earlier day: ask the desk if unsure.';
}

/**
 * F123 device UAT, QA builds only (qa-device.yml writes extra.qaStandIns with 'passMember' into app.json before it
 * builds the emulator APK; store and GitHub builds never carry it). Until the gym's server has 0055 it cannot say
 * "pass member", so the UAT gym gives the test member a running plan with this name (qa/uat_gym.py make-pass): the
 * old server then lets the check-in through, as 0055 does, and this build reads the plan as the pass it stands for.
 * The card says on screen that it is test data. Once 0055 is live the server's own `pass` wins.
 */
export const QA_PASS_PLAN_PREFIX = 'QA pass stand-in: ';
export const QA_PASS_STAND_IN_NOTE = "Test build: a stand-in pass, because your gym's server does not have this yet.";

/**
 * R-917: "Verify your membership" (NO_PHONE) is the one answer the member changes off this card, on the verify
 * screen. A NO_PHONE kept from before (on the phone, or on screen from the last visit) is never shown again while
 * the server is asked, nor offline: a member who just verified must not see "Verify your membership" again. PURE.
 */
export function staleAfterVerify(a: MembershipAnswer): boolean {
  return !a.ok && a.problem === 'NO_PHONE';
}

/** R-917, QA builds only: the stand-in plan's name and the line saying it is test data. */
export const QA_FOUND_PLAN_NAME = 'Test plan (stand-in)';
export const QA_FOUND_STAND_IN_NOTE = "Test build: a stand-in plan, because this build does not really verify your number with WhatsApp and never reaches your gym's server.";

/**
 * R-917, QA builds only: after a verify took the made-up "found" answer (findGymApi qaFoundStandIn), the gym's
 * server still says NO_PHONE (nothing was claimed). The Gym tab then shows a stand-in running plan, as a real
 * found member sees their plan (supabase/tests/0917_claim_any_plan.sql 20-23), marked as test data on screen.
 * Any other answer, or no made-up found, is returned unchanged. PURE.
 */
export function withQaFoundStandIn(
  a: MembershipAnswer,
  found: { endsOn: string | null } | null,
  memberName: string,
  today: string,
): MembershipAnswer {
  if (!found || a.ok || a.problem !== 'NO_PHONE' || !ISO.test(today)) return a;
  const endsOn = found.endsOn && ISO.test(found.endsOn) && found.endsOn >= today ? found.endsOn : addDays(today, 60);
  return {
    ok: true,
    gymName: a.gymName,
    memberName: memberName.trim().split(/\s+/)[0] ?? '',
    day: today,
    current: { planName: QA_FOUND_PLAN_NAME, startsOn: addDays(today, -30), endsOn, ptSessions: null, ptUsed: 0, trainer: null },
    next: null,
    lastEndedOn: null,
    visitsThisMonth: 0,
    pass: null,
    qaStandIn: true,
  };
}

/**
 * TF-121 (20 Dec 2026): the answer the Gym tab's card shows for the server's answer, and so the one answer the phone
 * keeps, whichever read kept it (the card, the gym reminders, the Workout tab's plan-ends card). QA builds only: a
 * made-up answer (mettleup://qa-plan?mship=...) wins; else the pass and "found" stand-ins. A store build has none of
 * them, so the server's answer comes back unchanged. PURE.
 */
export function membershipShownFrom(
  server: MembershipAnswer,
  o: { qa: MembershipAnswer | null; passStandIn: boolean; found: { endsOn: string | null } | null; memberName: string; today: string },
): MembershipAnswer {
  if (o.qa) return o.qa;
  return withQaFoundStandIn(withQaPassStandIn(server, o.passStandIn), o.found, o.memberName, o.today);
}

/** True when this build was made for the device UAT with the pass-member stand-in. PURE. */
export function hasQaPassStandIn(extra: unknown): boolean {
  const list = extra && typeof extra === 'object' ? (extra as { qaStandIns?: unknown }).qaStandIns : undefined;
  return Array.isArray(list) && list.includes('passMember');
}

/** The answer as a QA build with the stand-in reads it; any other answer or build is returned unchanged. PURE. */
export function withQaPassStandIn(a: MembershipAnswer, on: boolean): MembershipAnswer {
  if (!on || !a.ok || a.pass || !a.current || !a.current.planName.startsWith(QA_PASS_PLAN_PREFIX)) return a;
  const company = a.current.planName.slice(QA_PASS_PLAN_PREFIX.length).trim().slice(0, 40);
  if (!company) return a;
  return { ...a, current: null, next: null, pass: company, qaStandIn: true };
}

