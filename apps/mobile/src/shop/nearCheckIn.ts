/**
 * R-1208 (F221), check-in by location: the PURE half (plan: openspec change checkin-by-location, design D5 to D9).
 *
 * The phone compares its own place with the gym's spot. The place never leaves the phone, is never kept and is never
 * written to a log: nothing in this file gives it back. When the phone was at the gym during a workout and the member
 * saves that workout, the gym gets a visit: that the member came, and when.
 *
 * Here: how far, near or not, when to look, when to ask, what each server answer does, and every word.
 * test/shop/nearCheckIn.test.ts holds it.
 */
import { tinyDate } from '@/lib/date';
import { FRESH, isFresh } from '@/lib/freshness';

import type { GymError } from './gym';
import type { BoardChallenge } from './leaderboard';
import { mayShareDates, type OfferConsent, type OffersAnswer } from './offer';

// ------------------------------------------------------------------ how often the gym is asked for its spot (D6)

const SPOTS_KEPT_MS = 12 * 3_600_000;

/** Is the answer that came at `at` still good, so that nobody asks the gym? A clock that was set back = no. PURE. */
export function spotsStillGood(at: number | null, now: number): boolean {
  return at != null && now >= at && now - at < SPOTS_KEPT_MS;
}

// ------------------------------------------------------------------ near or not (D5)

export interface NearSpot {
  /** The gym's join code. */
  code: string;
  gymName: string;
  lat: number;
  lng: number;
}

/** One answer of the phone. `error` = the phone's own error in metres; `mocked` = the place is pretended (Android only). */
export interface NearFix {
  lat: number;
  lng: number;
  error: number | null;
  mocked: boolean;
}

export type NearResult = { answer: 'near'; code: string } | { answer: 'far' | 'unsure' };

/** The owner's decision, 25 Dec 2026: 150 m, up to 250 m when the phone is unsure. */
const NEAR_M = 150;
const MOST_HELP_M = 100;
const MOST_ERROR_M = 200;

/** Metres between two places. PURE. */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Is this phone at one of the spots? `acceptMocked` is true in test builds only (D10). PURE. */
export function nearAnswer(fix: NearFix | null, spots: readonly NearSpot[], acceptMocked: boolean): NearResult {
  if (!fix || spots.length === 0 || (fix.mocked && !acceptMocked)) return { answer: 'unsure' };
  const error = fix.error;
  // An iPhone says "no idea" with an error below 0.
  if (error == null || !(error >= 0)) return { answer: 'unsure' };
  let far = true;
  for (const spot of spots) {
    const d = distanceM(fix, spot);
    if (!Number.isFinite(d)) return { answer: 'unsure' };
    if (error <= MOST_ERROR_M && d - Math.min(error, MOST_HELP_M) <= NEAR_M) return { answer: 'near', code: spot.code };
    if (d - error <= NEAR_M) far = false;
  }
  return { answer: far ? 'far' : 'unsure' };
}

// ------------------------------------------------------------------ what the rules read

/** What the phone allows: the exact place, only a rough one, or nothing. */
export type PhoneSays = 'exact' | 'rough' | 'no';

/** What this phone knows for this gym since "Continue" on the sheet (`near_ask`). Null = never asked. */
export interface NearAsk {
  /** The India day of "Continue". */
  day: string;
  /** The newest India day on which the phone said yes; null = it never did. */
  yesDay: string | null;
  /** The sheet came a second time (after a yes for one time only). */
  again: boolean;
  /** This phone was near this gym at least once. */
  nearOnce?: boolean;
  /** How many times the member read the QR offer of kind 'far'. */
  farSaid?: number;
}

/** One workout (`near_try`): its start time, the finished looks, the time of the "near" look, and if one could not tell. */
export interface NearTry {
  startedAt: number;
  looks: number;
  nearAt: number | null;
  unsure?: boolean;
}

export interface AskState {
  spots: readonly NearSpot[];
  under18: boolean;
  demo: boolean;
  /** The member id of the gym link on this phone, and the account that is signed in now. */
  memberId: string;
  account: string | null;
  /** Whose gym link this is (`near_owner`); `account` null = nobody's, until the next join. */
  owner: { memberId: string; account: string | null } | null;
  ask: NearAsk | null;
  phone: PhoneSays;
  /** Location is on for the whole phone. */
  locationOn: boolean;
  /** `correcting` = a past workout or an edit (isCorrecting of the workout store). */
  workout: { startedAt: number; correcting: boolean } | null;
  tried: NearTry | null;
  /** The newest finished look, of any workout. */
  newest: { at: number; answer: NearResult['answer'] } | null;
  /** The India day that has its visit already, or was refused. */
  doneDay: string | null;
}

export interface LookState extends AskState {
  /** The app is in front of the member. */
  inFront: boolean;
  /** Test builds only: a shorter wait before the second look. */
  secondWaitMs?: number;
}

const MIN_MS = 60_000;
const SECOND_LOOK_MS = 10 * MIN_MS;
export const MOST_LOOKS = 2;
const WORKOUT_MS = 180 * MIN_MS;

/** The India day of a moment, "2026-12-28", whatever the phone's own time zone is. PURE. */
export function indiaDay(ms: number): string {
  return new Date(ms + 330 * MIN_MS).toISOString().slice(0, 10);
}

/** Is the person who holds the phone the one of the gym link, an adult, and not in the sample data? PURE. */
export function nearIsMine(s: Pick<AskState, 'under18' | 'demo' | 'memberId' | 'account' | 'owner'>): boolean {
  return !s.under18 && !s.demo && s.account != null && s.owner?.account === s.account && s.owner.memberId === s.memberId;
}

/** Is this for the person who holds the phone? No = no sheet, no look, no visit, no offer. PURE. */
export function nearIsFor(s: Pick<AskState, 'spots' | 'under18' | 'demo' | 'memberId' | 'account' | 'owner'>): boolean {
  return s.spots.length > 0 && nearIsMine(s);
}

// ------------------------------------------------------------------ when the app looks (D6)

/** Look now? The first look at the start, the second one 10 minutes after the first, never a third. PURE. */
export function shouldLook(s: LookState, now: number): boolean {
  if (!nearIsFor(s) || s.ask == null) return false;
  if (s.phone !== 'exact' || !s.locationOn || !s.inFront) return false;
  const w = s.workout;
  if (!w || w.correcting || now < w.startedAt || now - w.startedAt >= WORKOUT_MS) return false;
  if (s.doneDay === indiaDay(now)) return false;
  const tried = s.tried?.startedAt === w.startedAt ? s.tried : null;
  if (!tried || tried.looks === 0) return true;
  if (tried.nearAt != null || tried.looks >= MOST_LOOKS) return false;
  return s.newest == null || now - s.newest.at >= (s.secondWaitMs ?? SECOND_LOOK_MS);
}

// ------------------------------------------------------------------ the question (D7)

/** The phone said yes, says no now, and was never seen to say yes on a later day than the answer. */
function wasOneTime(s: AskState): boolean {
  return s.phone === 'no' && s.ask?.yesDay != null && s.ask.yesDay <= s.ask.day;
}

/** Is the sheet due in this workout? One time for a gym, and once more after a yes that was for one time only. PURE. */
export function askState(s: AskState): { sheet: boolean } {
  const due = s.ask == null || (!s.ask.again && wasOneTime(s));
  return { sheet: due && nearIsFor(s) && s.workout != null && !s.workout.correcting };
}

/** What to keep after "Continue"; `phone` = what the phone says after its own question. `kept` is of this gym only. PURE. */
export function askAfterSheet(kept: NearAsk | null, phone: PhoneSays, today: string): NearAsk {
  // A sheet over a kept answer is the second one; what the phone knows about the gym stays.
  return { ...kept, day: today, yesDay: phone === 'no' ? null : today, again: kept != null };
}

/** Note that the phone says yes on this day; the same object when nothing changed. PURE. */
export function askSeen(ask: NearAsk | null, phone: PhoneSays, today: string): NearAsk | null {
  if (!ask || phone === 'no' || (ask.yesDay != null && ask.yesDay >= today)) return ask;
  return { ...ask, yesDay: today };
}

/** How a member of a gym with check-in by location checks in: the saved workout does it, or a scan by hand. */
export type NearWay = 'save' | 'scan';

// ------------------------------------------------------------------ the QR offer on the summary page (D8)

/** Why the page offers the QR scan. 'allowed' = the member has just allowed the location there. */
export type OfferKind = 'not-asked' | 'location-off' | 'refused' | 'rough' | 'not-found' | 'far' | 'allowed';

/** After the save: no workout is part of it. */
export interface OfferState extends Omit<AskState, 'workout'> {
  /** The India day on which an offer was on the screen. */
  saidDay: string | null;
}

const MOST_FAR = 3;

/** What the phone's own settings say about the offer; 'allowed' = they are not the reason. PURE. */
export function offerOfPhone(s: Pick<AskState, 'phone' | 'locationOn'>): 'location-off' | 'refused' | 'rough' | 'allowed' {
  if (!s.locationOn) return 'location-off';
  if (s.phone === 'no') return 'refused';
  return s.phone === 'rough' ? 'rough' : 'allowed';
}

/** The offer after the save at `now`, or null. `tried` = the looks of the saved workout, null = there was none. PURE. */
export function scanOffer(s: OfferState, tried: NearTry | null, now: number): OfferKind | null {
  const today = indiaDay(now);
  // A look that was near is told by the line of the visit, or its day has a visit already.
  if (!nearIsFor(s) || tried?.nearAt != null || s.doneDay === today || s.saidDay === today) return null;
  if (s.ask == null) return 'not-asked';
  const phone = offerOfPhone(s);
  if (phone !== 'allowed') return phone;
  if (!tried || tried.looks === 0 || tried.unsure) return 'not-found';
  return !s.ask.nearOnce && (s.ask.farSaid ?? 0) < MOST_FAR ? 'far' : null;
}

/** What a member loses without a visit. 'desk' = the desk-only line stands in place of the offer to scan. */
export type HandReason = 'desk' | 'challenge' | 'offer' | 'plain';

/** The first reason that is true for this member and this gym; a kept answer older than 48 hours counts as none. PURE. */
export function handReason(s: {
  /** The newest answer of the leaderboard, of the gym link `memberKey`. */
  board: { memberKey: string; at: number; challenge: Pick<BoardChallenge, 'measure' | 'endsOn'> | null } | null;
  offer: { answer: OffersAnswer; at: number } | null;
  consent: OfferConsent | null;
  memberKey: string;
  memberId: string;
  today: string;
  now: number;
}): HandReason {
  const offer = isFresh(s.offer?.at, s.now, FRESH.gymFacts) ? (s.offer?.answer ?? null) : null;
  if (deskOnlyLine(offer, s.consent, s.today, s.memberId)) return 'desk';
  const challenge = s.board?.memberKey === s.memberKey && isFresh(s.board.at, s.now, FRESH.gymFacts) ? s.board.challenge : null;
  if (challenge?.measure === 'checkins' && challenge.endsOn >= s.today) return 'challenge';
  // Not over and not the desk only: this offer counts the QR.
  return offer?.me && mayShareDates(s.consent, offer, s.memberId) && s.today <= offer.me.windowEndsOn ? 'offer' : 'plain';
}

// ------------------------------------------------------------------ what a server answer does (D9)

export type NearProblem = 'TOO_MANY' | 'TOO_OLD' | 'OTHER_GYM' | 'SPOT_OFF' | 'NOT_SURE';
const PROBLEMS: readonly NearProblem[] = ['TOO_MANY', 'TOO_OLD', 'OTHER_GYM', 'SPOT_OFF', 'NOT_SURE'];

/** member_check_in_near's answer. `planOk` false = no plan covers that day; null = not said. */
export type NearVisitAnswer = { ok: true; alreadyIn: boolean; gymName: string; day: string; planOk: boolean | null } | { ok: false; problem: NearProblem };

/** What the call gives back (gymApi.ts, apiCheckInNear). */
export type NearSent = { ok: true; data: NearVisitAnswer } | { ok: false; error: GymError } | { ok: false; missing: true };

export type NearLine = 'saving' | 'saved' | 'plan-ended' | 'waiting' | 'gone';

export interface NearAfter {
  /** The visit waits on this phone and is sent again. */
  keep: boolean;
  dayDone: boolean;
  /** What the summary page shows now. */
  line: NearLine;
  /** Send the dates of the workout offer once more, and set the gym reminders again. */
  datesAgain: boolean;
  reminders: boolean;
  /** Let go of the gym whose key was sent. */
  letGo: boolean;
  /** Nothing more until the app asks the gym again. */
  featureOff: boolean;
  /** The spot on this phone is wrong: forget it, read it again, and offer the QR scan. */
  spotAgain: boolean;
  retryMs: number | null;
}

/** PURE. */
export function afterAnswer(answer: NearSent): NearAfter {
  const nothing: NearAfter = { keep: false, dayDone: false, line: 'gone', datesAgain: false, reminders: false, letGo: false, featureOff: false, spotAgain: false, retryMs: null };
  const later: NearAfter = { ...nothing, keep: true, line: 'waiting', retryMs: MIN_MS };
  if (!answer.ok) {
    if ('missing' in answer) return { ...nothing, keep: true, featureOff: true };
    if (answer.error.kind === 'BAD_KEY') return { ...nothing, letGo: true };
    if (answer.error.kind === 'SUSPENDED') return { ...nothing, dayDone: true };
    return later;
  }
  const a = answer.data;
  if (!a.ok) return a.problem === 'TOO_MANY' ? later : { ...nothing, dayDone: true, spotAgain: a.problem !== 'TOO_OLD' };
  if (a.alreadyIn) return { ...nothing, dayDone: true, line: 'saved' };
  return { ...nothing, dayDone: true, line: a.planOk === false ? 'plan-ended' : 'saved', datesAgain: true, reminders: true };
}

// ------------------------------------------------------------------ the server's rows

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/** member_checkin_spots' answer; a spot that cannot be read is left out; null when it is not such an answer. PURE. */
export function spotsFromRow(raw: unknown): NearSpot[] | null {
  if (!isObj(raw) || !Array.isArray(raw.spots)) return null;
  const out: NearSpot[] = [];
  for (const s of raw.spots) {
    if (!isObj(s) || typeof s.lat !== 'number' || typeof s.lng !== 'number' || !Number.isFinite(s.lat) || !Number.isFinite(s.lng)) continue;
    const code = text(s.code);
    if (code) out.push({ code, gymName: text(s.gymName) || 'your gym', lat: s.lat, lng: s.lng });
  }
  return out;
}

/** member_check_in_near's answer, read; null when it is neither a visit nor a known refusal. PURE. */
export function nearVisitFromRow(raw: unknown): NearVisitAnswer | null {
  if (!isObj(raw)) return null;
  if (raw.ok === true) {
    const day = text(raw.day);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    return { ok: true, alreadyIn: raw.alreadyIn === true, gymName: text(raw.gymName), day, planOk: typeof raw.planOk === 'boolean' ? raw.planOk : null };
  }
  const problem = PROBLEMS.find((p) => p === raw.error);
  return problem ? { ok: false, problem } : null;
}

// ------------------------------------------------------------------ words

const PLAN_ENDED = 'Your visit is saved. Your gym membership is not active today. Please see the desk.';

/** The sheet before the phone's own question; the same on both phones. PURE. */
export function nearSheet(gym: string): { title: string; text: string; button: string } {
  return {
    title: 'Check in without the QR scan',
    text: `Allow location, and your gym visit is saved with your workout at ${gym}. Your location stays on this phone. Your gym sees only that you came, and when.`,
    button: 'Continue',
  };
}

export type OfferButton = 'Scan QR' | 'Allow location' | 'Open settings';

const BY_HAND = {
  challenge: "To take part in your gym's challenge, check in by hand: scan the QR at your gym.",
  offer: "For your gym's workout offer, check in by hand: scan the QR at your gym.",
} as const;

function offerText(kind: OfferKind, gym: string, why: HandReason): string {
  const scan = 'At the gym? Scan the QR to check in.';
  const reason = why === 'challenge' || why === 'offer' ? BY_HAND[why] : null;
  switch (kind) {
    case 'refused':
      return reason ? `MettleUp cannot see your location. ${reason}` : 'At the gym? Scan the QR, so your visit counts. Or allow location, and your visit is saved with your workout.';
    case 'location-off':
      return `Location is off on this phone. ${reason ?? 'At the gym? Scan the QR, so your visit counts.'}`;
    case 'rough':
      return 'Your phone shares only a rough location, so we cannot see that you are at the gym. Scan the QR to check in, or turn on precise location in the phone settings.';
    case 'not-found':
      return `We could not find your location. ${scan}`;
    case 'allowed':
      return `Location is on. Your next workout at ${gym} counts when you save it. At the gym now? Scan the QR to check in.`;
    case 'not-asked':
    case 'far':
      return scan;
  }
}

/** The words of the QR offer and its buttons, the first one the main one. PURE. */
export function scanOfferWords(kind: OfferKind, gym: string, why: HandReason = 'plain'): { text: string; buttons: OfferButton[] } {
  const buttons: OfferButton[] = kind === 'refused' ? ['Allow location'] : kind === 'rough' ? ['Open settings'] : [];
  // A scan would take this day away from an offer that counts only the desk.
  if (why === 'desk') return { text: `${kind === 'allowed' ? 'Location is on. ' : ''}At the gym? For your workout offer, check in at the desk.`, buttons };
  return { text: offerText(kind, gym, why), buttons: ['Scan QR', ...buttons] };
}

/** The line on the summary page; null = no words (its height stays). `day` = the India day of the look. PURE. */
export function nearLineText(line: NearLine, gym: string, day: string, today: string): string | null {
  switch (line) {
    case 'saving':
      return 'Saving your gym visit…';
    case 'saved':
      return day === today ? `You're checked in at ${gym}.` : `Your visit on ${tinyDate(day)} is saved.`;
    case 'plan-ended':
      return PLAN_ENDED;
    case 'waiting':
      return `Your visit at ${gym} is saved when the internet is back.`;
    case 'gone':
      return null;
  }
}

/** Under the line of the visit: only for the member's own running offer that counts nothing but the desk. PURE. */
export function deskOnlyLine(offer: OffersAnswer | null, consent: OfferConsent | null, today: string, memberId: string): string | null {
  if (!offer?.offer || !offer.me || !mayShareDates(consent, offer, memberId)) return null;
  if (offer.offer.countAppCheckins || today > offer.me.windowEndsOn) return null;
  return 'For your workout offer, check in at the desk.';
}
