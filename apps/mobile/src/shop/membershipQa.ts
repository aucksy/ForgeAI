/**
 * R-1014, QA builds only: a made-up Gym tab answer for the phone tests (mettleup://qa-plan?mship=declined|waiting|
 * noplan|notlisted|off; app/qa-plan.tsx sets it only when applyQaPlan says this is a QA build). Until 0153 and 0161 are live the
 * server cannot say "declined", so the device UAT photographs the card from this answer. The card says on screen that
 * it is a test answer. Store and GitHub release builds never set it.
 */
import type { DeskPhotoAnswer, DeskPhotoStep } from './deskPhoto';
import { FRONT_DESK_WORDS } from './frontDesk';
import type { AskDeskAnswer } from './frontDesk';
import type { DeskRead, MembershipAnswer } from './membership';
import { planRequestsFromRow, type PlanRequestsAnswer } from './planRequest';

type QaKind = 'declined' | 'waiting' | 'noplan' | 'notlisted';
let qa: QaKind | null = null;
const QA_DESK = { phone: '+919000000001', whatsApp: false };

/** `isQaBuild` = applyQaPlan's answer (true only in a QA build). */
export function setQaMembership(p: Record<string, string | undefined>, isQaBuild: boolean): void {
  if (!isQaBuild || p.mship === 'off') {
    qa = null;
    return;
  }
  if (p.mship === 'declined' || p.mship === 'waiting' || p.mship === 'noplan' || p.mship === 'notlisted') qa = p.mship;
}

/** The made-up answer for this gym, or null (no QA answer set). */
export function qaMembershipAnswer(gymName: string): MembershipAnswer | null {
  if (qa === 'declined') return { ok: false, problem: 'NOT_ON_ROSTER', gymName, joinDeclined: { at: null }, desk: QA_DESK };
  if (qa === 'waiting') return { ok: false, problem: 'NOT_ON_ROSTER', gymName, joinWaiting: { planName: 'Monthly', startsOn: null } };
  // R-1131 (join-one-journey B5): the plain card "Your number is not on the list".
  if (qa === 'notlisted') {
    // R-1135 (C7): after the made-up ask with deskphoto=..., the card of a waiting request, with or without a photo.
    const deskAsk = qaDesk && qaPhoto && qaAskedAt != null ? { at: qaAskedAt, photo: qaHasPhoto } : null;
    return deskAsk ? { ok: false, problem: 'NOT_ON_ROSTER', gymName, deskAsk } : { ok: false, problem: 'NOT_ON_ROSTER', gymName };
  }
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

/**
 * R-1103 (1b lab proof, 19 Dec 2026), QA builds only: mettleup://qa-plan?desk=sent|off. The cloud phone has no real
 * WhatsApp proof, so the server answers "Ask the desk to add me" with NO_PROOF and the phone test never reaches
 * "Request sent to {gym}". With desk=sent, gymApi.apiAskDesk answers a made-up "sent" (no server call) and
 * apiDeskRead keeps it "waiting". Set only by app/qa-plan.tsx after applyQaPlan says this is a QA build (the same
 * gate as setQaMembership); the owner's Preview and store builds never set it.
 */
let qaDesk = false;

/**
 * R-1135 (C7), QA builds only: `deskphoto=on|slow|fail|off`, read only together with `desk=sent` (the same gate): the
 * page "Add your photo" and its card lines with no server. on: the photo is added or removed at once; slow: the same
 * after QA_PHOTO_SLOW_MS, so "Sending…" and "Removing…" can be photographed; fail: no internet, each time. A change
 * between these three keeps the request and its photo; `off`, `desk=off` or a closed app forgets both.
 */
type QaPhoto = 'on' | 'slow' | 'fail';
let qaPhoto: QaPhoto | null = null;
let qaHasPhoto = false;
let qaAskedAt: number | null = null;
export const QA_PHOTO_SLOW_MS = 8_000;

function setQaDeskPhoto(v: string | undefined): void {
  if (v === 'on' || v === 'slow' || v === 'fail') {
    qaPhoto = v;
    return;
  }
  qaPhoto = null;
  qaHasPhoto = false;
  qaAskedAt = null;
}

/** The made-up answer to a sent or a removed photo, or null (no stand-in: the real call is made). */
export function qaDeskPhotoAnswer(what: 'send' | 'remove'): Promise<DeskPhotoAnswer> | null {
  if (!qaDesk || !qaPhoto) return null;
  if (qaPhoto === 'fail') return Promise.resolve<DeskPhotoAnswer>({ ok: false, problem: 'OFFLINE' });
  const answer = (): DeskPhotoAnswer => {
    qaHasPhoto = what === 'send';
    return { ok: true, photo: qaHasPhoto };
  };
  return qaPhoto === 'slow' ? new Promise<DeskPhotoAnswer>((done) => setTimeout(() => done(answer()), QA_PHOTO_SLOW_MS)) : Promise.resolve(answer());
}

export function setQaDesk(p: Record<string, string | undefined>, isQaBuild: boolean): void {
  if (!isQaBuild || p.desk === 'off') {
    qaDesk = false;
    setQaDeskPhoto(undefined);
    return;
  }
  if (p.desk !== 'sent') return;
  qaDesk = true;
  setQaDeskPhoto(p.deskphoto);
}

/** The made-up "Ask the desk" answer (sent, not linked), or null (no stand-in: the real call is made). */
export function qaDeskAskAnswer(): AskDeskAnswer | null {
  if (!qaDesk) return null;
  if (!qaPhoto) return { ok: true, linked: false };
  // R-1135: as the server: the time of the FIRST ask stays with the request.
  qaAskedAt ??= Date.now();
  return { ok: true, linked: false, photo: qaHasPhoto, askedAt: qaAskedAt };
}

/** The made-up desk read while the stand-in is on: her request still waits. Null = read the server. */
export function qaDeskReadAnswer(): DeskRead | null {
  return qaDesk ? 'waiting' : null;
}

/**
 * R-1135 (C4, C7), QA builds only: one state of the page "Add your photo" to photograph (mettleup://desk-photo?from=card
 * &qa=<state>), for the states that a cloud phone cannot reach by itself. The states with a photo are not here: the flow
 * reaches them with a real picture from the gallery. Any other word, and every build that is not a QA build: null.
 */
const QA_PHOTO_STEPS: readonly DeskPhotoStep[] = ['getting', 'cannotUse', 'cameraRefused', 'noCamera', 'galleryFailed', 'joined', 'cannotAdd', 'removing', 'removed', 'removeFailed'];

export function qaDeskPhotoStep(v: string | undefined, isQaBuild: boolean): DeskPhotoStep | null {
  return isQaBuild ? (QA_PHOTO_STEPS.find((s) => s === v) ?? null) : null;
}
