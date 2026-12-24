/**
 * R-1135 (F584, desk-ask-photo): "Add your photo", the page after "Ask the desk to add me". A member can add a clear,
 * recent photo of her face to her request, so the front desk knows it is her; she can skip it. The rules and every word
 * of the page, tested without a screen. PURE. The phone's parts (camera, gallery, files, the send): deskPhotoSend.ts.
 */
import type { AskDeskAnswer } from './frontDesk';
import type { MembershipAnswer } from './membership';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The words of the page (final, member-words 24 Dec 2026: openspec desk-ask-photo, design.md "Screen states"). */
export const DESK_PHOTO_WORDS = {
  title: 'Add your photo',
  titleChange: 'Change your photo',
  titleSent: 'Photo added',
  titleRemoved: 'Photo removed',
  requestWith: (gym: string) => `Your request is with the ${gym} desk.`,
  heading: 'Help the desk know it is you',
  body: 'Add a clear, recent photo of your face. This is optional. Your request is already sent.',
  bodyChange: 'Your new photo replaces the photo that is with your request.',
  hints: ['Be alone in the photo.', 'Stand in good light.', 'Show your whole face.'],
  whoSees: (gym: string) => `Only the staff at ${gym} can see this photo. Other members never see it. If ${gym} adds you, they keep it in your member record. If not, we delete it.`,
  take: 'Take a photo',
  gallery: 'Choose from gallery',
  skip: 'Skip for now',
  getting: 'Getting your photo ready…',
  clear: 'Is your face clear?',
  useWhat: (gym: string) => `When you tap “Use this photo”, we send it to the ${gym} front desk with your request.`,
  use: 'Use this photo',
  takeAnother: 'Take another',
  chooseAnother: 'Choose another',
  photoLabel: 'Your photo',
  sendingLine: 'Sending your photo…',
  sending: 'Sending…',
  sent: (gym: string) => `Your photo is added. The staff at ${gym} can see it with your request.`,
  done: 'Done',
  notSent: 'We could not send your photo. Please try again. You can also continue without a photo and add it later on the Gym tab.',
  tryAgain: 'Try again',
  without: 'Continue without a photo',
  notSentNew: 'We could not send your new photo. Please try again, or keep the photo that is with your request.',
  keepMine: 'Keep my old photo',
  cannotUse: 'We could not use this photo. Please take or choose another one.',
  cameraRefused: "MettleUp cannot use your camera. Allow the camera in your phone's settings, or choose a photo from your gallery.",
  openSettings: 'Open settings',
  noCamera: 'This phone has no camera. Choose a photo from your gallery.',
  galleryFailed: 'We could not open your gallery. Please try again, or take a photo.',
  joined: (gym: string) => `${gym} added you to their member list. To add or change your photo, please ask the front desk.`,
  cannotAdd: 'We cannot add a photo to your request now. Please ask the front desk.',
  withRequest: 'Your photo is with your request.',
  remove: 'Remove my photo',
  removeTitle: 'Remove your photo?',
  removeBody: 'The front desk will not see it any more. Your request stays with them.',
  removeYes: 'Remove photo',
  removeNo: 'Keep photo',
  removing: 'Removing…',
  removed: 'Your photo is removed. Your request is still with the desk.',
  removeFailed: 'We could not remove your photo. The desk may still see it. Please try again.',
  cardAdd: 'Add a photo of your face, so the desk knows it is you.',
  cardAddLink: 'Add your photo',
  cardChangeLink: 'Change photo',
} as const;

/** What the page draws. In brackets: the state's number in design.md. */
export type DeskPhotoStep =
  | 'ask' // S1
  | 'change' // S16
  | 'getting' // S2
  | 'preview' // S3
  | 'sending' // S4
  | 'sent' // S5
  | 'notSent' // S6
  | 'cannotUse' // S7
  | 'cameraRefused' // S8
  | 'noCamera' // S9
  | 'galleryFailed' // S10
  | 'joined' // S12
  | 'closed' // S13: the page closes; the page below shows its own card
  | 'cannotAdd' // S15
  | 'removing' // S17
  | 'removed'
  | 'removeFailed';

/** The request that the page is for: one time for one request (design D4). */
export interface DeskPhotoNext {
  memberId: string;
  /** The time of the FIRST "Ask the desk to add me" of this request (epoch ms, from the server). */
  askedAt: number;
}

/** Kept on the phone (`mettleup.deskPhotoShown`): which request the page was shown for. */
export function deskPhotoKey(next: DeskPhotoNext): string {
  return `${next.memberId}|${next.askedAt}`;
}

/**
 * Does the page open by itself after this answer to "Ask the desk to add me" (design D3, D15)? Only for an adult whose
 * request waits, who has no photo with it, and who has not seen the page for this request. An answer without `photo`
 * (an older server, or a request that takes no photo) opens nothing. PURE.
 */
export function deskPhotoDue(answer: AskDeskAnswer | null | undefined, adult: boolean, memberId: string, storedKey: string | null): DeskPhotoNext | null {
  if (!adult || !memberId || !answer || !answer.ok || answer.linked || answer.joinWaiting) return null;
  if (answer.photo !== false || typeof answer.askedAt !== 'number' || !Number.isFinite(answer.askedAt)) return null;
  const next: DeskPhotoNext = { memberId, askedAt: answer.askedAt };
  return storedKey === deskPhotoKey(next) ? null : next;
}

const PHOTO_ERRORS = ['JOINED', 'DECLINED', 'TOO_MANY', 'NO_PHOTO', 'NO_REQUEST', 'GYM_CLOSED', 'NO_GYM', 'BAD_PHOTO'] as const;

/**
 * The answer to a sent or a removed photo. NO_SERVER: this gym's server has no such function yet. OFFLINE: no internet,
 * or no answer in time. OTHER: a server error, or an answer that cannot be read. NO_FILE: our copy is gone from the
 * phone (it emptied its cache), so she takes or chooses a photo again.
 */
export type DeskPhotoAnswer =
  | { ok: true; photo: boolean }
  | { ok: false; problem: (typeof PHOTO_ERRORS)[number] | 'NO_SERVER' | 'OFFLINE' | 'OTHER' | 'NO_FILE' };

/** member_desk_photo `{ok, photo: true}` or member_desk_photo_remove `{ok, removed}`, checked. PURE. */
export function deskPhotoAnswerFrom(raw: unknown): DeskPhotoAnswer {
  const r = Array.isArray(raw) ? raw[0] : raw;
  if (!isObj(r)) return { ok: false, problem: 'OTHER' };
  const e = PHOTO_ERRORS.find((x) => x === r.error);
  if (e) return { ok: false, problem: e };
  if (r.ok !== true) return { ok: false, problem: 'OTHER' };
  if (r.photo === true) return { ok: true, photo: true };
  // `removed: false`: there was no photo to remove. The request has none either way.
  if (typeof r.removed === 'boolean') return { ok: true, photo: false };
  return { ok: false, problem: 'OTHER' };
}

/** What the page shows after the send. An answer that cannot be read is "not sent": her photo stays, she can try again. PURE. */
export function deskPhotoState(a: DeskPhotoAnswer): 'sent' | 'notSent' | 'joined' | 'closed' | 'cannotAdd' | 'cannotUse' {
  if (a.ok) return a.photo ? 'sent' : 'notSent';
  if (a.problem === 'JOINED') return 'joined';
  if (a.problem === 'DECLINED') return 'closed';
  if (a.problem === 'NO_FILE') return 'cannotUse';
  return a.problem === 'OFFLINE' || a.problem === 'OTHER' ? 'notSent' : 'cannotAdd';
}

/** S6, "not sent": a request that has a photo already ("Change photo") keeps that one, so its words never say "without". PURE. */
export function deskPhotoNotSent(home: 'ask' | 'change'): { line: string; leave: string } {
  return home === 'change' ? { line: DESK_PHOTO_WORDS.notSentNew, leave: DESK_PHOTO_WORDS.keepMine } : { line: DESK_PHOTO_WORDS.notSent, leave: DESK_PHOTO_WORDS.without };
}

/** The title says what the page is for now: add, change, added or removed. PURE. */
export function deskPhotoTitle(step: DeskPhotoStep, home: 'ask' | 'change'): string {
  if (step === 'sent') return DESK_PHOTO_WORDS.titleSent;
  if (step === 'removed') return DESK_PHOTO_WORDS.titleRemoved;
  return home === 'change' ? DESK_PHOTO_WORDS.titleChange : DESK_PHOTO_WORDS.title;
}

/** What the page shows after "Remove photo". PURE. */
export function deskPhotoRemoveState(a: DeskPhotoAnswer): 'removed' | 'removeFailed' | 'joined' {
  if (a.ok) return a.photo ? 'removeFailed' : 'removed';
  return a.problem === 'JOINED' ? 'joined' : 'removeFailed';
}

/** Where the page was opened from: the ask, the end of the welcome, or the link on the Gym tab card. */
export type DeskPhotoFrom = 'ask' | 'welcome' | 'card';

export function deskPhotoFrom(v: unknown): DeskPhotoFrom {
  return v === 'ask' || v === 'welcome' ? v : 'card';
}

/** The first thing the page shows: "Change photo" (S16) only from the card of a request that has a photo. PURE. */
export function deskPhotoFirst(from: DeskPhotoFrom, has: unknown): 'ask' | 'change' {
  return from === 'card' && has === '1' ? 'change' : 'ask';
}

export interface DeskPhotoLine {
  line: string;
  link: string;
  /** Her request has a photo now ("Change photo"). */
  has: boolean;
}

/** The line and the link on the Gym tab's waiting card: adults only; a request that takes no photo has none. PURE. */
export function deskPhotoLine(a: MembershipAnswer | null | undefined, adult: boolean): DeskPhotoLine | null {
  if (!adult || !a || a.ok || a.problem !== 'NOT_ON_ROSTER' || !a.deskAsk) return null;
  if (a.deskAsk.photo === false) return { line: DESK_PHOTO_WORDS.cardAdd, link: DESK_PHOTO_WORDS.cardAddLink, has: false };
  if (a.deskAsk.photo === true) return { line: DESK_PHOTO_WORDS.withRequest, link: DESK_PHOTO_WORDS.cardChangeLink, has: true };
  return null;
}

/** True while the page is on screen: the verify page below it never moves her away when she comes back from the camera. */
export const deskPhotoPage: { open: boolean } = { open: false };
