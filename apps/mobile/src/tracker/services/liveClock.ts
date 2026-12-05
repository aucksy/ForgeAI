/**
 * R-55 (22 Oct 2026, owner backlog "Workout time on the notification card"): the live workout
 * card shows how long the workout has run, on the right of the exercise's line ("Bench Press 42:15";
 * WorkoutCard.kt's own view, so Android still ranks the card as fresh). PURE.
 *
 * Running: `{ base }`, the moment the clock would have read 0:00 with paused time left out. It
 * stays the same second after second, so the card is not re-posted to tick: Android's own
 * chronometer counts up from it, with the app closed too. Paused: `{ paused }`, the time trained
 * so far, standing still (R-919: the card then shows the paused words, liveClock below). The same numbers as the
 * in-app WORKOUT DURATION (workoutPause.activeMs).
 */
import { activeMs, type PauseState } from './workoutPause';

/**
 * The words in front of a paused workout's text in what the WATCH gets (liveCard.ts). R-919: the phone's
 * notification no longer shows them; it draws the paused words below (pausedWords), which ride in the clock.
 */
export const PAUSED_PREFIX = 'Paused · ';

/**
 * R-919 (6 Dec 2026, design docs/designs/R-919.md 4a, board https://claude.ai/artifact/BYn3Hn814urTHcgXU9xYiC):
 * the paused notification says why it paused, how long the member trained and what to do next. ONE source:
 * the phone's notification (WorkoutCard.kt only fills TIME_SLOT) and the fallback quiet notification.
 */
export const PAUSED_TITLE = 'Workout paused';
export const TIME_SLOT = '{time}';
/** Paused by the app: no set for an hour (Forgotten Finish), the app open or closed. */
export const IDLE_TEXT = `No sets for an hour, so your workout timer stopped after ${TIME_SLOT}. Tap to carry on or finish.`;
/** Paused by the member (the pause button in the app). */
export const MEMBER_TEXT = `You paused your workout timer after ${TIME_SLOT}. Tap to carry on or finish.`;

/**
 * Time trained in words: whole minutes rounded down, never under 1 ("45 min"); an hour or more as
 * "1 h" / "1 h 12 min". WorkoutCard.durationWords is held to the same table (WorkoutClockTest.kt). PURE.
 */
export function durationWords(ms: number): string {
  const min = Math.max(1, Math.floor((Number.isFinite(ms) ? ms : 0) / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m > 0 ? `${h} h ${m} min` : `${h} h`;
}

/** [template] with its time slot filled. PURE. */
export function fillTime(template: string, ms: number): string {
  return template.split(TIME_SLOT).join(durationWords(ms));
}

/** The paused notification's title and text: [auto] = paused by the app, [ms] = time trained. PURE. */
export function pausedWords(auto: boolean, ms: number): { title: string; text: string } {
  return { title: PAUSED_TITLE, text: fillTime(auto ? IDLE_TEXT : MEMBER_TEXT, ms) };
}

/**
 * The quiet notification (Android, when the live notification is not available; the iPhone shows none):
 * paused = the paused words, else "Workout in progress" with [runningBody]. PURE.
 */
export function quietCard(runningBody: string, paused: { auto: boolean; ms: number } | null): { title: string; body: string } {
  if (!paused) return { title: 'Workout in progress', body: runningBody };
  const w = pausedWords(paused.auto, paused.ms);
  return { title: w.title, body: w.text };
}

/**
 * R-731 (C-64): a running clock can also carry when the card should pause itself with the app
 * closed (`idleAt`) and the moment that pause is back-dated to (`pauseAt`): WorkoutCard.kt.
 * R-919: plus the words it then shows (`title`, `text` with TIME_SLOT; was `note`, "Paused · ").
 * A paused clock carries the words to show (`text`: by the member or by the app) and `idleText`, the
 * self-pause words for after a closed-app watch tick resumes it (OfflineTick.kt, B1).
 */
export type LiveClock =
  | { base: number; idleAt?: number; pauseAt?: number; title?: string; text?: string }
  | { paused: number; title: string; text: string; idleText: string };

export function liveClock(
  startedAt: number | null | undefined,
  pause: PauseState & { pausedAuto?: boolean },
  now: number,
  idle?: { idleAt: number; pauseAt: number } | null,
): LiveClock | null {
  if (startedAt == null || !Number.isFinite(startedAt) || !Number.isFinite(now)) return null;
  const ms = activeMs(startedAt, pause, now);
  if (pause.pausedAt != null) {
    return { paused: ms, title: PAUSED_TITLE, text: pause.pausedAuto ? IDLE_TEXT : MEMBER_TEXT, idleText: IDLE_TEXT };
  }
  return idle ? { base: now - ms, idleAt: idle.idleAt, pauseAt: idle.pauseAt, title: PAUSED_TITLE, text: IDLE_TEXT } : { base: now - ms };
}
