/**
 * R-1167 (openspec apple-watch-screens, design.md 7, the table "On the phone"): what a rest button of the Apple Watch
 * (−15s, +15s, or the orange line that ends the rest) does to the phone's rest timer. PURE.
 *
 * The watch names the rest by its start and says when it should end, never "15 more", and it repeats the newest button
 * until the phone says `restHeard`. So each id counts one time; only `'wait'` keeps it open.
 */
import type { RestAsk } from './linkTypes';

/**
 * The same rest: less than this apart. Two rests of the watch never begin closer than 2 seconds, so the two clocks may
 * differ by almost that. The twin of `WatchPages.sameRestMs`.
 */
export const SAME_REST_MS = 1900;

export interface TimerNow {
  /** null = no rest runs. */
  endsAt: number | null;
  /** It stays after the end of a rest; null after a new start of the app. */
  startedAt: number | null;
  durationSec: number;
}

/**
 * `addSec` may hold a part of a second; the sum in the timer is a whole ms again. `restart` = the rest it names is over
 * here, and runs again from its own start to the wanted end.
 */
export type RestStep = { addSec: number } | { skip: true } | { restart: true } | 'wait' | 'nothing';

export const isSameRest = (a: number, b: number): boolean => Math.abs(a - b) < SAME_REST_MS;

/** `doneTimes`: of each ticked set of the open workout; null = no workout is open, so no rest starts again. */
export function restFromWatch(
  ask: RestAsk,
  timer: TimerNow,
  usedIds: ReadonlySet<string>,
  doneTimes: readonly number[] | null,
  now: number,
): RestStep {
  if (usedIds.has(ask.id)) return 'nothing';
  // Two numbers of the watch's clock: the phone's own clock may be 2 seconds behind it.
  const wantsNone = ask.endsAt <= ask.at;
  const isOver = wantsNone || ask.endsAt <= now;
  const isNamed = (start: number): boolean => isSameRest(start, ask.startedAt);
  if (timer.endsAt != null) {
    // The start as `phoneState` tells it to the watch.
    const startedAt = timer.startedAt ?? timer.endsAt - timer.durationSec * 1000;
    if (isNamed(startedAt)) {
      if (isOver) return { skip: true };
      const addSec = (ask.endsAt - timer.endsAt) / 1000;
      return addSec === 0 ? 'nothing' : { addSec };
    }
    if (startedAt > ask.startedAt) return 'nothing';
  } else if (wantsNone) {
    // Also when nothing runs: iOS may still hold the alert of a rest from before a new start of the app.
    return { skip: true };
  }
  if (isOver || doneTimes == null) return 'nothing';
  // He is further: a set was ticked after that rest began.
  if (doneTimes.some((at) => at > ask.startedAt && !isNamed(at))) return 'nothing';
  const isKnown = (timer.startedAt != null && isNamed(timer.startedAt)) || doneTimes.some(isNamed);
  return isKnown ? { restart: true } : 'wait';
}
