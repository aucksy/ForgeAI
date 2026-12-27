/**
 * R-1208 (F221) tasks 3.7 and 3.8, the PURE half of what the member sees (design D8 and "Words"): the "could not find"
 * line in the workout, the line on the summary page, and the row in the Gym tab. It says what shows and when; the
 * sentences are in nearCheckIn.ts, and the parts that draw them come later. test/shop/nearLine.test.ts holds it.
 */
import { askState, indiaDay, MOST_LOOKS, NEAR_ROW_TITLE, nearIsFor, nearLineText, nearRowWords, type AskState, type NearRow } from './nearCheckIn';
import type { NearLineNow } from './nearCheckInRun';

// ------------------------------------------------------------------ in the workout: "We could not find your location."

export interface FindLineState extends AskState {
  /** The India day on which the member read this line. */
  saidDay: string | null;
  /** It was on the screen in this workout: its own note of the day does not hide it. */
  shown: boolean;
  /** Closed by the member, or "dropped" before, in this workout. */
  over: boolean;
  /** The new record or the "+2.5 kg" line is on the screen now. */
  recordShows: boolean;
  /** Since when the member is on another screen of the app; null = on the workout screen, also with the app behind. */
  awaySince: number | null;
}

/** 'wait' = not now, maybe later; 'dropped' = never again in this workout (keep it as `over`). */
export type FindLine = 'show' | 'wait' | 'dropped' | 'none';

const AWAY_MS = 2 * 60_000;

/** Does the line NEAR_NOT_FOUND show now? Only after the last look, when none was near and one could not tell. PURE. */
export function findLine(s: FindLineState, now: number): FindLine {
  const w = s.workout;
  if (s.over || !nearIsFor(s) || s.ask?.answer !== 'yes' || !s.on || !w || w.correcting) return 'none';
  const tried = s.tried?.startedAt === w.startedAt ? s.tried : null;
  if (!tried || !s.newest || tried.looks < MOST_LOOKS || tried.nearAt != null || !tried.unsure) return 'none';
  // A QR scan since the look, also one after midnight: the member is in.
  if (s.doneDay != null && s.doneDay >= indiaDay(s.newest.at)) return 'none';
  if (!s.shown && s.saidDay === indiaDay(now)) return 'none';
  if (s.awaySince != null) return now - Math.max(s.awaySince, s.newest.at) >= AWAY_MS ? 'dropped' : 'wait';
  return s.recordShows ? 'wait' : 'show';
}

// ------------------------------------------------------------------ the small sheet at the start of a workout (D7)

export interface SheetNow {
  /** The start of the workout that runs. */
  startedAt: number;
  /** Another sheet is open, or one is still sliding away (`sheetWait` > 0). */
  sheetOpen: boolean;
  sheetWait: number;
  /** A question of the app, "Verify your gym membership", or the logo of the gym is on the screen. */
  question: boolean;
  verify: boolean;
  opening: boolean;
  /** Since when the app is in front; null = it is not (the phone's own question, another app, a locked screen). */
  activeSince: number | null;
  /** The workout page is the page in front. */
  onWorkout: boolean;
  keyboard: boolean;
}

const START_MS = 60_000;
const ACTIVE_MS = 1_000;

/** 'skip' = not in this workout; the next start looks again. 'wait' = look again in a second. PURE. */
export function sheetMay(s: SheetNow, now: number): 'open' | 'wait' | 'skip' {
  // Never in the middle of a workout, and never beside another pop-up.
  if (now - s.startedAt > START_MS) return 'skip';
  if (s.sheetOpen || s.sheetWait > 0 || s.question || s.verify || s.opening) return 'skip';
  if (s.activeSince == null || now - s.activeSince < ACTIVE_MS || !s.onWorkout || s.keyboard) return 'wait';
  return 'open';
}

// ------------------------------------------------------------------ the summary page

export interface SavedLine {
  /** Null = no words, but the place stays, so nothing on the page moves. */
  text: string | null;
  /** The desk-only line under it. */
  desk: string | null;
}

/**
 * The line of the workout that started at `startedAt`; null = nothing, and no place for it. `line` = what the store holds
 * now; `had` = this page showed a line before; `desk` = deskOnlyLine's answer. PURE.
 */
export function savedLine(s: { startedAt: number; line: NearLineNow | null; had: boolean; today: string; desk: string | null }): SavedLine | null {
  const l = s.line?.startedAt === s.startedAt ? s.line : null;
  if (l) return { text: nearLineText(l.line, l.gym, l.day, s.today), desk: s.desk };
  return s.had ? { text: null, desk: null } : null;
}

// ------------------------------------------------------------------ the row in the Gym tab

export interface NearRowView {
  state: NearRow;
  title: string;
  text: string;
  button: 'Scan QR' | 'Set up' | 'Open settings' | null;
  /** What the button does: the scanner, our sheet, or the phone's settings of the app. */
  does: 'scan' | 'set-up' | 'settings' | null;
  /** The member's switch; null = no switch, because nothing is set up yet. */
  switchOn: boolean | null;
  desk: string | null;
}

const DOES = { 'Scan QR': 'scan', 'Set up': 'set-up', 'Open settings': 'settings' } as const;

/** The whole row; null = no row for this person or gym. `desk` = deskOnlyLine's answer. PURE. */
export function nearRowView(s: AskState, now: number, desk: string | null): NearRowView | null {
  // The row is the same on both phones; only the sheet is not.
  const state = askState(s, now, 'android').row;
  if (!state) return null;
  const { text, button } = nearRowWords(state, s.spots[0].gymName, s.newest?.at ?? now);
  return { state, title: NEAR_ROW_TITLE, text, button, does: button && DOES[button], switchOn: state === 'set-up' ? null : s.on, desk };
}
