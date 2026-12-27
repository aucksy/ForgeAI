/**
 * R-1208 (F221), the PURE half of what the member sees (design D7, D8 and "Words"): may the small sheet come now, and
 * the line of the visit on the summary page. The sentences are in nearCheckIn.ts. test/shop/nearLine.test.ts holds it.
 */
import { nearLineText } from './nearCheckIn';
import type { NearLineNow } from './nearCheckInRun';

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
