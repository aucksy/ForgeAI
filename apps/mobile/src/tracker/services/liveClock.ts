/**
 * R-55 (22 Oct 2026, owner backlog "Workout time on the notification card"): the live workout
 * card shows how long the workout has run, on the right of the exercise's line ("Bench Press 42:15";
 * WorkoutCard.kt's own view, so Android still ranks the card as fresh). PURE.
 *
 * Running: `{ base }`, the moment the clock would have read 0:00 with paused time left out. It
 * stays the same second after second, so the card is not re-posted to tick: Android's own
 * chronometer counts up from it, with the app closed too. Paused: `{ paused }`, the time trained
 * so far, standing still (the card's text already starts "Paused · "). The same numbers as the
 * in-app WORKOUT DURATION (workoutPause.activeMs).
 */
import { activeMs, type PauseState } from './workoutPause';

/** The words a paused workout's card and lock-screen line start with (one copy: the phone's card adds it itself). */
export const PAUSED_PREFIX = 'Paused · ';

/**
 * R-731 (C-64): a running clock can also carry when the card should pause itself with the app
 * closed (`idleAt`), the moment that pause is back-dated to (`pauseAt`) and the words it then adds
 * (`note`): WorkoutCard.kt. Without them the card never pauses on its own (the old behaviour).
 */
export type LiveClock = { base: number; idleAt?: number; pauseAt?: number; note?: string } | { paused: number };

export function liveClock(
  startedAt: number | null | undefined,
  pause: PauseState,
  now: number,
  idle?: { idleAt: number; pauseAt: number } | null,
): LiveClock | null {
  if (startedAt == null || !Number.isFinite(startedAt) || !Number.isFinite(now)) return null;
  const ms = activeMs(startedAt, pause, now);
  if (pause.pausedAt != null) return { paused: ms };
  return idle ? { base: now - ms, idleAt: idle.idleAt, pauseAt: idle.pauseAt, note: PAUSED_PREFIX } : { base: now - ms };
}
