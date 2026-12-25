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

import { checkInTime } from './checkIn';
import type { GymError } from './gym';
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

/** The newest answer to the sheet, for this gym (`near_ask`). Null = never asked. */
export interface NearAsk {
  /** 'yes' = "Continue". 'no' = "Not now", or a no to the phone's question after the sheet that came by itself. */
  answer: 'yes' | 'no';
  /** The India day of the answer. */
  day: string;
  /** The newest India day on which the phone said yes; null = it never did. */
  yesDay: string | null;
  /** The sheet came by itself a second time (after a yes for one time only). */
  again: boolean;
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
  /** The member's own switch. */
  on: boolean;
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
  /** The newest visit was on a day with no plan. */
  planEnded: boolean;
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

/** Is this for the person who holds the phone? No = no sheet, no row, no look, no visit. PURE. */
export function nearIsFor(s: Pick<AskState, 'spots' | 'under18' | 'demo' | 'memberId' | 'account' | 'owner'>): boolean {
  return s.spots.length > 0 && nearIsMine(s);
}

// ------------------------------------------------------------------ when the app looks (D6)

/** Look now? The first look at the start, the second one 10 minutes after the first, never a third. PURE. */
export function shouldLook(s: LookState, now: number): boolean {
  if (!nearIsFor(s) || s.ask?.answer !== 'yes' || !s.on) return false;
  if (s.phone !== 'exact' || !s.locationOn || !s.inFront) return false;
  const w = s.workout;
  if (!w || w.correcting || now < w.startedAt || now - w.startedAt >= WORKOUT_MS) return false;
  if (s.doneDay === indiaDay(now)) return false;
  const tried = s.tried?.startedAt === w.startedAt ? s.tried : null;
  if (!tried || tried.looks === 0) return true;
  if (tried.nearAt != null || tried.looks >= MOST_LOOKS) return false;
  return s.newest == null || now - s.newest.at >= (s.secondWaitMs ?? SECOND_LOOK_MS);
}

// ------------------------------------------------------------------ the question and the row (D7, D8)

export type NearRow = 'on' | 'here' | 'far' | 'not-found' | 'off' | 'set-up' | 'one-time' | 'blocked' | 'rough' | 'location-off' | 'plan-ended';

/** The phone said yes, says no now, and was never seen to say yes on a later day than the answer. */
function wasOneTime(s: AskState): boolean {
  return s.ask?.answer === 'yes' && s.phone === 'no' && s.ask.yesDay != null && s.ask.yesDay <= s.ask.day;
}

function rowOf(s: AskState, now: number): NearRow {
  if (s.ask?.answer !== 'yes') return 'set-up';
  if (!s.on) return 'off';
  if (s.phone === 'no') return wasOneTime(s) ? 'one-time' : 'blocked';
  if (!s.locationOn) return 'location-off';
  if (s.phone === 'rough') return 'rough';
  const nearAt = s.workout && !s.workout.correcting && s.tried?.startedAt === s.workout.startedAt ? s.tried.nearAt : null;
  if (nearAt != null && s.doneDay !== indiaDay(nearAt)) return 'here';
  if (s.planEnded) return 'plan-ended';
  const today = indiaDay(now);
  if (s.newest && indiaDay(s.newest.at) === today && s.doneDay !== today) {
    if (s.newest.answer === 'far') return 'far';
    if (s.newest.answer === 'unsure') return 'not-found';
  }
  return 'on';
}

/**
 * Does the sheet come by itself now, must it be answered, and what does the row in the Gym tab say (null = no row)?
 * iPhone: one button and no way past the sheet, because Apple wants a page before its question to lead only to it. PURE.
 */
export function askState(s: AskState, now: number, os: 'android' | 'ios'): { sheet: boolean; mustAnswer: boolean; row: NearRow | null } {
  const mustAnswer = os === 'ios';
  if (!nearIsFor(s)) return { sheet: false, mustAnswer, row: null };
  const due = s.ask == null || (s.on && !s.ask.again && wasOneTime(s));
  return { sheet: due && s.workout != null && !s.workout.correcting, mustAnswer, row: rowOf(s, now) };
}

/**
 * What to keep after the sheet. `go` = "Continue"; `phone` = what the phone says after its own question. From the row, a
 * "Continue" stays a yes also when the phone says no: the row then shows "Open settings", and is on as soon as the
 * member allows it there. `kept` is of this gym only: null at a new gym. PURE.
 */
export function askAfterSheet(kept: NearAsk | null, how: { go: boolean; phone: PhoneSays; fromRow: boolean }, today: string): NearAsk {
  const allowed = how.go && how.phone !== 'no';
  return {
    answer: allowed || (how.go && how.fromRow) ? 'yes' : 'no',
    day: today,
    yesDay: allowed ? today : null,
    // A sheet that comes by itself over a kept answer is the second one.
    again: kept != null && (kept.again || !how.fromRow),
  };
}

/** Note that the phone says yes on this day; the same object when nothing changed. PURE. */
export function askSeen(ask: NearAsk | null, phone: PhoneSays, today: string): NearAsk | null {
  if (!ask || ask.answer !== 'yes' || phone === 'no' || (ask.yesDay != null && ask.yesDay >= today)) return ask;
  return { ...ask, yesDay: today };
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
  retryMs: number | null;
}

/** PURE. */
export function afterAnswer(answer: NearSent): NearAfter {
  const nothing: NearAfter = { keep: false, dayDone: false, line: 'gone', datesAgain: false, reminders: false, letGo: false, featureOff: false, retryMs: null };
  const later: NearAfter = { ...nothing, keep: true, line: 'waiting', retryMs: MIN_MS };
  if (!answer.ok) {
    if ('missing' in answer) return { ...nothing, keep: true, featureOff: true };
    if (answer.error.kind === 'BAD_KEY') return { ...nothing, letGo: true };
    if (answer.error.kind === 'SUSPENDED') return { ...nothing, dayDone: true };
    return later;
  }
  const a = answer.data;
  if (!a.ok) return a.problem === 'TOO_MANY' ? later : { ...nothing, dayDone: true };
  if (a.alreadyIn) return { ...nothing, dayDone: true };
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

export const NEAR_ROW_TITLE = 'Check-in by location';
/** In the workout, after the last look, at most once a day. */
export const NEAR_NOT_FOUND = { text: 'We could not find your location. At the gym? Scan the QR to check in.', button: 'Scan QR' } as const;

/** The sheet before the phone's own question. PURE. */
export function nearSheet(gym: string, os: 'android' | 'ios'): { title: string; text: string; points: readonly string[]; buttons: readonly string[] } {
  return {
    title: 'Get checked in by itself',
    text: `When you work out at ${gym} and save the workout, your gym visit is saved too.`,
    points: [
      'Your gym sees that you came, also when you forget to scan.',
      'Your position never leaves this phone. Your gym sees only that you came, and when.',
      'We look only while you work out with the app open, never in the background.',
    ],
    buttons: os === 'ios' ? ['Continue'] : ['Continue', 'Not now'],
  };
}

/** The row in the Gym tab. `lookedAt` = the time of the newest look. PURE. */
export function nearRowWords(row: NearRow, gym: string, lookedAt: number): { text: string; button: 'Scan QR' | 'Set up' | 'Open settings' | null } {
  const time = checkInTime(lookedAt);
  switch (row) {
    case 'on':
      return { text: `Your visit is saved when you work out at ${gym} and save the workout.`, button: null };
    case 'here':
      return { text: `You're at ${gym}. Your visit is saved when you save this workout.`, button: null };
    case 'far':
      return { text: `At ${time} you were not near ${gym}. Are you there? Scan the QR.`, button: 'Scan QR' };
    case 'not-found':
      return { text: `At ${time} we could not find your location. Scan the QR to check in.`, button: 'Scan QR' };
    case 'off':
      return { text: 'Off. Scan the QR to check in.', button: null };
    case 'set-up':
      return { text: 'Let your gym visits be saved by themselves.', button: 'Set up' };
    case 'one-time':
      return { text: 'Your phone allowed this one time only.', button: 'Set up' };
    case 'blocked':
      return { text: 'Your phone does not let MettleUp see your location.', button: 'Open settings' };
    case 'rough':
      return {
        text: 'Your phone shares only a rough location, so we cannot tell if you are at the gym. Turn on precise location for MettleUp.',
        button: 'Open settings',
      };
    case 'location-off':
      return { text: 'Location is off on this phone. Turn it on, or scan the QR.', button: 'Scan QR' };
    case 'plan-ended':
      return { text: PLAN_ENDED, button: null };
  }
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

/** Under the row and the line: only for the member's own running offer that counts nothing but the desk. PURE. */
export function deskOnlyLine(offer: OffersAnswer | null, consent: OfferConsent | null, today: string, memberId: string): string | null {
  if (!offer?.offer || !offer.me || !mayShareDates(consent, offer, memberId)) return null;
  if (offer.offer.countAppCheckins || today > offer.me.windowEndsOn) return null;
  return 'For your workout offer, check in at the desk.';
}
