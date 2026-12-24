/**
 * R-1014, QA builds only: a made-up Gym tab answer for the phone tests (mettleup://qa-plan?mship=declined|waiting|
 * noplan|notlisted|off; app/qa-plan.tsx sets it only when applyQaPlan says this is a QA build). Until 0153 and 0161 are live the
 * server cannot say "declined", so the device UAT photographs the card from this answer. The card says on screen that
 * it is a test answer. Store and GitHub release builds never set it.
 */
import { addDays } from '@/lib/date';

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
    const deskAsk = qaPhotoAsk();
    return deskAsk ? { ok: false, problem: 'NOT_ON_ROSTER', gymName, deskAsk } : { ok: false, problem: 'NOT_ON_ROSTER', gymName };
  }
  if (qa === 'noplan') {
    return { ok: true, gymName, memberName: '', day: new Date().toISOString().slice(0, 10), current: null, next: null, lastEndedOn: null, visitsThisMonth: 0, pass: null, desk: QA_DESK, qaStandIn: true };
  }
  return qaDeskMembership(gymName);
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
  return qa !== null || qaDesk !== null;
}

export const QA_MEMBERSHIP_NOTE = FRONT_DESK_WORDS.qaTestAnswer;

/**
 * R-1103 (1b lab proof, 19 Dec 2026) and join-one-journey F475/F477, QA builds only: the made-up answer of the gym to
 * her "Ask the desk to add me" request: mettleup://qa-plan?desk=sent|in|gone|noanswer|offline|off. The cloud phone has
 * no real WhatsApp proof, so the server answers the ask with NO_PROOF, and no phone test reaches "Request sent to
 * {gym}" or what comes after it. `sent` = the request waits; `in` = the desk added her; `gone` = the gym removed the
 * join; `noanswer` = the gym's server failed; `offline` = the call reached no server. gymApi.apiAskDesk and
 * gymApi.apiDeskRead answer it with no server call, and the Gym tab shows its card (qaMembershipAnswer).
 * `deskNext=<the same words>`: the answer from the NEXT start of the app (kept on the phone), so the app can be closed
 * while the request waits and find the new answer when it opens from its icon. Nothing changes in this run.
 * Set only after applyQaPlan says this is a QA build (app/qa-plan.tsx, gymFirstApi.applyQaFindLink), and read back only
 * when plan/planSync finds the test switch in app.json. Preview and store builds never set it and never read it.
 */
export type QaDesk = 'sent' | 'in' | 'gone' | 'noanswer' | 'offline';
const QA_DESK_KINDS: readonly string[] = ['sent', 'in', 'gone', 'noanswer', 'offline'];
const qaDeskKind = (v: unknown): QaDesk | null => (typeof v === 'string' && QA_DESK_KINDS.includes(v) ? (v as QaDesk) : null);

export const QA_DESK_NEXT_KEY = 'forgeai-qa-desk-next';

let qaDesk: QaDesk | null = null;
/** A link in this run set the answer, so the kept one of the last run no longer counts. */
let qaDeskSet = false;
let qaDeskStarting: Promise<void> | null = null;

/**
 * R-1135 (C7), QA builds only: `deskphoto=on|slow|fail|off`, read only together with `desk=sent` (the same gate): the
 * page "Add your photo" and its card lines with no server. on: the photo is added or removed at once; slow: the same
 * after QA_PHOTO_SLOW_MS, so "Sending…" and "Removing…" can be photographed; fail: no internet, each time. A change
 * between these three keeps the request and its photo; `off`, any other `desk=` word or a closed app forgets both.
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

/** The waiting request of the made-up ask with deskphoto=..., with or without a photo; null before that ask. */
function qaPhotoAsk(): { at: number; photo: boolean } | null {
  return qaDesk === 'sent' && qaPhoto && qaAskedAt != null ? { at: qaAskedAt, photo: qaHasPhoto } : null;
}

/** The made-up answer to a sent or a removed photo, or null (no stand-in: the real call is made). */
export function qaDeskPhotoAnswer(what: 'send' | 'remove'): Promise<DeskPhotoAnswer> | null {
  if (qaDesk !== 'sent' || !qaPhoto) return null;
  if (qaPhoto === 'fail') return Promise.resolve<DeskPhotoAnswer>({ ok: false, problem: 'OFFLINE' });
  const answer = (): DeskPhotoAnswer => {
    qaHasPhoto = what === 'send';
    return { ok: true, photo: qaHasPhoto };
  };
  return qaPhoto === 'slow' ? new Promise<DeskPhotoAnswer>((done) => setTimeout(() => done(answer()), QA_PHOTO_SLOW_MS)) : Promise.resolve(answer());
}

/** The small part of the phone's storage that this file needs (loaded only in a QA build). */
interface QaStore {
  getItem: (k: string) => Promise<string | null>;
  setItem: (k: string, v: string) => Promise<void>;
  removeItem: (k: string) => Promise<void>;
}
const phoneStore = async (): Promise<QaStore> => (await import('@react-native-async-storage/async-storage')).default;

/** Once at the app's start (plan/planSync). In a build that is not a QA build nothing is read. */
export function startQaDesk(isQaBuild: boolean, store: () => Promise<QaStore> = phoneStore): void {
  if (!isQaBuild) {
    qaDesk = null;
    qaDeskStarting = null;
    return;
  }
  qaDeskStarting = (async () => {
    try {
      const kept = qaDeskKind(await (await store()).getItem(QA_DESK_NEXT_KEY));
      if (kept && !qaDeskSet) {
        qaDesk = kept;
        console.log(`[QA] desk answer kept for this start: ${kept}`);
      }
    } catch (e) {
      console.warn('[QA] the kept desk answer could not be read', e);
    }
  })();
}

/** The read of the kept answer, or null when there is none to wait for (always null in a store build). */
export function qaDeskStart(): Promise<void> | null {
  return qaDeskStarting;
}

export function setQaDesk(p: Record<string, string | undefined>, isQaBuild: boolean, store: () => Promise<QaStore> = phoneStore): void {
  if (!isQaBuild) {
    qaDesk = null;
    setQaDeskPhoto(undefined);
    return;
  }
  const now = qaDeskKind(p.desk);
  if (now || p.desk === 'off') {
    qaDesk = now;
    qaDeskSet = true;
    setQaDeskPhoto(now === 'sent' ? p.deskphoto : undefined);
  }
  const next = qaDeskKind(p.deskNext);
  if (next || p.desk === 'off') {
    void store()
      .then((s) => (next ? s.setItem(QA_DESK_NEXT_KEY, next) : s.removeItem(QA_DESK_NEXT_KEY)))
      .then(() => console.log(`[QA] desk answer of the next start: ${next ?? 'none'}`))
      .catch((e: unknown) => console.warn('[QA] the desk answer of the next start was not kept', e));
  }
}

/** The made-up "Ask the desk" answer, or null (no stand-in: the real call is made). */
export function qaDeskAskAnswer(): AskDeskAnswer | null {
  if (qaDesk === 'sent') {
    if (!qaPhoto) return { ok: true, linked: false };
    // R-1135: as the server: the time of the FIRST ask stays with the request.
    qaAskedAt ??= Date.now();
    return { ok: true, linked: false, photo: qaHasPhoto, askedAt: qaAskedAt };
  }
  if (qaDesk === 'in') return { ok: true, linked: true };
  if (qaDesk === 'gone') return { ok: false, problem: 'GONE' };
  if (qaDesk === 'noanswer') return { ok: false, problem: 'NO_ANSWER' };
  if (qaDesk === 'offline') return { ok: false, problem: 'OFFLINE' };
  return null;
}

/** The made-up read of her desk request. Null = read the server. */
export function qaDeskReadAnswer(): DeskRead | null {
  if (qaDesk === 'sent') return 'waiting';
  return qaDesk === 'noanswer' ? 'noAnswer' : qaDesk;
}

/**
 * The Gym tab's answer that belongs to it: her plan once the desk added her; else the card of her waiting request. That
 * card stays for `gone` too, until she taps "Refresh": the tap is what the phone test looks at.
 */
function qaDeskMembership(gymName: string): MembershipAnswer | null {
  if (qaDesk == null) return null;
  if (qaDesk !== 'in') return { ok: false, problem: 'NOT_ON_ROSTER', gymName, deskAsk: qaPhotoAsk() ?? { at: null } };
  const day = new Date().toISOString().slice(0, 10);
  const current = { planName: 'Monthly (test plan)', startsOn: day, endsOn: addDays(day, 29), ptSessions: null, ptUsed: 0, trainer: null };
  return { ok: true, gymName, memberName: '', day, current, next: null, lastEndedOn: null, visitsThisMonth: 0, pass: null, qaStandIn: true };
}

/** Tests only: a fresh app run (what the phone keeps stays). */
export function resetQaDeskForTests(): void {
  qaDesk = null;
  qaDeskSet = false;
  qaDeskStarting = null;
  setQaDeskPhoto(undefined);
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
