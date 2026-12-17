/**
 * R-1014, QA builds only: a made-up Gym tab answer for the phone tests (mettleup://qa-plan?mship=declined|waiting|
 * noplan|off; app/qa-plan.tsx sets it only when applyQaPlan says this is a QA build). Until 0153 and 0161 are live the
 * server cannot say "declined", so the device UAT photographs the card from this answer. The card says on screen that
 * it is a test answer. Store and GitHub release builds never set it.
 */
import { FRONT_DESK_WORDS } from './frontDesk';
import type { MembershipAnswer } from './membership';
import { planRequestsFromRow, type PlanRequestsAnswer } from './planRequest';

type QaKind = 'declined' | 'waiting' | 'noplan';
let qa: QaKind | null = null;
const QA_DESK = { phone: '+919000000001', whatsApp: false };

/**
 * U1014 (change gym-card-offline-line): this build carries the F123 pass stand-in (app.json extra.qaStandIns has
 * 'passMember'). Set once by planSync.startPlanSync before the first screen draws, so this file and the gym reminders
 * stay free of expo-constants (the unit tests cannot load it). False until set; always false in store builds.
 */
let passBuild = false;
export function setQaPassStandInBuild(on: boolean): void {
  passBuild = on;
}
export function qaPassStandInBuild(): boolean {
  return passBuild;
}

/** `isQaBuild` = applyQaPlan's answer (true only in a QA build). */
export function setQaMembership(p: Record<string, string | undefined>, isQaBuild: boolean): void {
  if (!isQaBuild || p.mship === 'off') {
    qa = null;
    return;
  }
  if (p.mship === 'declined' || p.mship === 'waiting' || p.mship === 'noplan') qa = p.mship;
}

/** The made-up answer for this gym, or null (no QA answer set). */
export function qaMembershipAnswer(gymName: string): MembershipAnswer | null {
  if (qa === 'declined') return { ok: false, problem: 'NOT_ON_ROSTER', gymName, joinDeclined: { at: null }, desk: QA_DESK };
  if (qa === 'waiting') return { ok: false, problem: 'NOT_ON_ROSTER', gymName, joinWaiting: { planName: 'Monthly', startsOn: null } };
  if (qa === 'noplan') {
    return { ok: true, gymName, memberName: '', day: new Date().toISOString().slice(0, 10), current: null, next: null, lastEndedOn: null, visitsThisMonth: 0, pass: null, desk: QA_DESK, qaStandIn: true };
  }
  return null;
}

/**
 * The plan panel's made-up answer for "noplan" (one test plan, nothing asked yet), so the phone test proves "Become a
 * member" opens the plan choice (the real server has no plan for the QA member). Null otherwise. Sending a request
 * from it still asks the real server (the flow never sends one).
 */
export function qaPlanRequestsAnswer(): PlanRequestsAnswer | null {
  if (qa !== 'noplan') return null;
  const day = new Date().toISOString().slice(0, 10);
  return planRequestsFromRow({ ok: true, day, plans: [{ id: 'qa-monthly', name: 'Monthly (test plan)', priceP: 150000, durationUnit: 'month', durationCount: 1 }], requests: [] });
}

/** True while a made-up answer is set (the card adds FRONT_DESK_WORDS.qaTestAnswer). */
export function qaMembershipOn(): boolean {
  return qa !== null;
}

export const QA_MEMBERSHIP_NOTE = FRONT_DESK_WORDS.qaTestAnswer;
