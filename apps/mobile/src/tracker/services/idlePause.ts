/**
 * Forgotten Finish (15 Oct 2026): the app-wide watch that pauses a workout left open. Checked when
 * the app comes back to the screen and once a minute while it is open; the rule itself is
 * finishCheck.idlePauseAt (PURE). A workout closed in the background is caught the next time the
 * app opens, and the pause is back-dated, so the saved length is right either way.
 *
 * R-731 (C-64, 30 Nov 2026): it no longer depends on the app being open at the right moment.
 *  - The store's one door: every tick, typed number, copy-down and timed set first runs the check
 *    at that action's OWN moment (a tap kept by the phone with the app closed, a watch set saved
 *    later), so the idle hour before it is paused, back-dated, with "Count it" — never counted.
 *  - Starting the hold timer runs the same check; a started timer blocks the minute check for an
 *    hour at most (holdTimerState).
 *  - The saved workout read back at a cold start is checked too (it was only checked on mount).
 *  - The Android shade card is told when to pause itself (`idleClockNow`, WorkoutCard.kt).
 */
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { setBeforeActivity, useActiveWorkout, waitsForNumbers } from '../store/activeWorkoutStore';
import { useRestTimer } from '../store/restTimerStore';
import { IDLE_MS, idleClock, idlePauseAt, lastActivity } from './finishCheck';
import { holdTimerOpen, holdTimerSince, onHoldTimer } from './holdTimerState';
import { peekPendingDone, peekQueuedTicks } from './restCard';

type Live = ReturnType<typeof useActiveWorkout.getState>;

/** The workout the rule applies to: live, started, not paused, not an edit or a past log. */
function idleArgs(s: Live, now: number): Parameters<typeof idlePauseAt>[0] | null {
  if (!s.active || s.startedAt == null || s.pausedAt != null || s.editingSessionId != null || s.pastLog) return null;
  const last = lastActivity(s.exercises, useRestTimer.getState().defaultSec);
  return {
    startedAt: s.startedAt,
    lastActionAt: last.at,
    restSec: last.restSec,
    now,
    pause: { pausedAt: s.pausedAt, pausedTotalMs: s.pausedTotalMs, pauses: s.pauses },
    countedUntil: s.countedUntil,
  };
}

/**
 * Pause the open workout if it has been idle an hour by [now]. Never throws. [action] = the check
 * runs for a member's action at that moment (the store's door), which is proof he is there: the
 * hold timer's guard does not apply.
 */
export function checkIdlePause(now: number = Date.now(), action = false): void {
  try {
    const s = useActiveWorkout.getState();
    // R-1287: sets ticked while the app was closed may not be in yet. The member's own act is checked now when the phone
    // holds none: that act is the newest moment of the workout, so after the wait the idle hour could not be found.
    if (waitsForNumbers(s) && (!action || peekQueuedTicks().length > 0 || peekPendingDone() != null)) return;
    // A set being timed on the hold timer is training, never an idle hour.
    if (!action && holdTimerOpen(now)) return;
    const args = idleArgs(s, now);
    if (!args) return;
    const at = idlePauseAt(args);
    if (at != null) s.autoPause(at);
  } catch (e) {
    console.warn('[ForgeErr] idle pause check', e);
  }
}

/**
 * R-731: when the shade card should pause itself, and the moment it pauses at (null = never: not a
 * live running workout). While the hold timer is in use, not before an hour after it started.
 */
export function idleClockNow(now: number = Date.now()): { idleAt: number; pauseAt: number } | null {
  try {
    const args = idleArgs(useActiveWorkout.getState(), now);
    const idle = args ? idleClock(args) : null;
    if (!idle) return null;
    const since = holdTimerSince();
    return since != null && holdTimerOpen(now) ? { ...idle, idleAt: Math.max(idle.idleAt, since + IDLE_MS + 1) } : idle;
  } catch (e) {
    console.warn('[ForgeErr] idle clock', e);
    return null;
  }
}

// The store's door and the hold timer's start: both are the member acting, at that moment.
// Guarded: loading this file must never break the screen that imports it (a stand-in store has no door).
try {
  setBeforeActivity((at) => checkIdlePause(at, true));
} catch (e) {
  console.warn('[ForgeErr] idle pause door', e);
}
onHoldTimer((isOpen) => {
  if (!isOpen) return;
  const now = Date.now();
  checkIdlePause(now, true);
  // R-919 (B3): starting the hold timer is training again. An idle-hour pause (just found, or
  // already running) ends now, with "Count it", so the timed set's minutes count even when the
  // timer is closed unsaved or the set is saved later (B2). A pause the member chose stays.
  try {
    const s = useActiveWorkout.getState();
    if (s.pausedAt != null && s.pausedAuto) s.resumeWorkout(now);
  } catch (e) {
    console.warn('[ForgeErr] idle pause hold timer', e);
  }
});

/** Review: wait for sets ticked from the shade or watch while the app was closed to be saved first. */
const SETTLE_MS = 3000;

/** R-731: check once the saved workout is read back (a cold start). Returns the stop function. */
export function watchIdleHydration(): () => void {
  let later: ReturnType<typeof setTimeout> | null = null;
  const off = useActiveWorkout.subscribe((s, prev) => {
    if (!s.hydrated || prev.hydrated) return;
    if (later) clearTimeout(later);
    later = setTimeout(() => checkIdlePause(), SETTLE_MS);
  });
  return () => {
    off();
    if (later) clearTimeout(later);
  };
}

/** Mount once (root layout): the check on open, on coming back, and every minute. */
export function useIdlePause(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    checkIdlePause();
    // Review: on coming back, sets ticked from the shade or watch while the app was closed are
    // saved first (restDoneRun), so wait a moment before measuring the idle time.
    let later: ReturnType<typeof setTimeout> | null = null;
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      if (later) clearTimeout(later);
      later = setTimeout(() => checkIdlePause(), SETTLE_MS);
    });
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') checkIdlePause();
    }, 60_000);
    const offHydration = watchIdleHydration();
    return () => {
      sub.remove();
      clearInterval(timer);
      if (later) clearTimeout(later);
      offHydration();
    };
  }, [enabled]);
}
