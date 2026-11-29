/**
 * Rest-timer rules — PURE (Phase 1, Hevy parity).
 *
 * Decides, at the moment a set is ticked, whether a rest countdown starts and how
 * long it runs, and which exercise the screen should bring into view next. Kept out
 * of the components so every rule below is unit-tested:
 *
 *  - Each exercise may carry its own rest length (`restSec`); `null`/absent means
 *    "use the default", `0` means "no timer for this exercise".
 *  - Every ticked set starts the same rest — warm-up, drop, failure or normal (owner, 13 Oct
 *    2026: "rest timer should behave exactly the same across all types") — EXCEPT the set right
 *    before a drop set: no rest there (R-638, owner 28 Nov 2026: "If there's a drop set after a
 *    set, then there should not be no rest timer there"). The card says why under that set
 *    ("Drop set next · no rest", `dropNextLine`), so the missing rest never reads as a broken timer.
 *    In a superset the app stays on that exercise for its drop set, then the round goes on (item 8c).
 *  - Supersets rest per ROUND, not per exercise: ticking A1 jumps to B1 with no
 *    timer; ticking the last exercise of the round starts the rest and points back
 *    at the first exercise that still has a set to do.
 */
import type { DraftExercise } from '@/tracker/store/activeWorkoutStore';

/**
 * Rest lengths offered in the picker, in seconds. 0 = off. Phase 2 (RT-09): up to 10:00, plus a
 * "Custom" length typed in the picker (any other length shows as Custom there).
 */
export const REST_CHOICES: readonly number[] = [0, 30, 45, 60, 90, 120, 150, 180, 210, 240, 300, 360, 480, 600];

/** Shortest and longest rest a member can set (the timer's own limits). */
export const REST_MIN_SEC = 5;
export const REST_MAX_SEC = 600;

/**
 * Phase 2 (RT-09): the "Custom" rest, typed as minutes and seconds. Blank boxes count as 0.
 * Null when it is not a whole number, seconds are 60 or more, or the total is outside
 * 0:05 … 10:00.
 */
export function parseCustomRest(minText: string, secText: string): number | null {
  const m = minText.trim();
  const s = secText.trim();
  if (!m && !s) return null;
  if ((m && !/^\d{1,2}$/.test(m)) || (s && !/^\d{1,2}$/.test(s))) return null;
  const min = m ? parseInt(m, 10) : 0;
  const sec = s ? parseInt(s, 10) : 0;
  if (sec >= 60) return null;
  const total = min * 60 + sec;
  if (total < REST_MIN_SEC || total > REST_MAX_SEC) return null;
  return total;
}

export const DEFAULT_REST_SEC = 90;

/** "Off", "0:45", "1:30", "2:00". */
export function fmtRest(sec: number): string {
  if (sec <= 0) return 'Off';
  // Packet B: one clock spelling — "0:45", never "45s".
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/** Seconds of rest this exercise uses; 0 = off. */
export function effectiveRestSec(ex: Pick<DraftExercise, 'restSec'>, defaultSec: number): number {
  const own = ex.restSec;
  if (own == null) return Math.max(0, defaultSec);
  return Math.max(0, own);
}

export interface RestDecision {
  /** Seconds to count down, or null for no timer. */
  restSec: number | null;
  /** Exercise the screen should scroll to next (supersets only), or null. */
  nextExKey: string | null;
}

const NONE: RestDecision = { restSec: null, nextExKey: null };

type Row = DraftExercise['sets'][number];

/** R-638: the row right after `setKey` in these sets is a drop set not yet ticked. PURE. */
export function dropSetNext(sets: readonly Row[], setKey: string): boolean {
  const i = sets.findIndex((s) => s.key === setKey);
  const next = i >= 0 ? sets[i + 1] : undefined;
  return next != null && !next.done && !next.isWarmup && next.setType === 'drop';
}

/**
 * R-638: ticking this set starts no rest, because its own drop set comes next. In a superset too
 * (approval item 8c): the app stays on this exercise for its drop instead of moving to the partner;
 * the round goes on after the drop. The one rule behind the phone's rest bar, the app-closed plan
 * (notification and watch) and the card's line. PURE.
 */
export function skipsRestForDrop(exercises: readonly DraftExercise[], exKey: string, setKey: string): boolean {
  const ex = exercises.find((e) => e.key === exKey);
  return ex != null && dropSetNext(ex.sets, setKey);
}

/** R-638 (approval item 4b): the line where the rest would show, under a set with its drop set next. */
export const DROP_NEXT_LINE = 'Drop set next · no rest';

/**
 * R-638: `DROP_NEXT_LINE` under this set when it is ticked and its rest was skipped for the drop set
 * after it; null otherwise (not ticked yet, the drop is ticked or gone, or a past workout is being
 * corrected, which has no rest timer at all). PURE.
 */
export function dropNextLine(exercises: readonly DraftExercise[], exKey: string, setKey: string, correcting: boolean): string | null {
  if (correcting) return null;
  const set = exercises.find((e) => e.key === exKey)?.sets.find((s) => s.key === setKey);
  return set?.done && skipsRestForDrop(exercises, exKey, setKey) ? DROP_NEXT_LINE : null;
}

function hasOpenWorkingSet(ex: DraftExercise): boolean {
  return ex.sets.some((s) => !s.done && !s.isWarmup);
}

/**
 * v0.26.1: what the rest card and "Rest is over" name as next — "Bench Press, set 3".
 * Starts at `fromExKey` (the exercise the screen goes to next); when that one has no working
 * set left, the next exercise down the list that has one. The set number counts working sets
 * only (warm-ups are not numbered), as the set rows do. Null when nothing is left to do.
 */
export function nextUpLabel(exercises: DraftExercise[], fromExKey: string): string | null {
  const start = exercises.findIndex((e) => e.key === fromExKey);
  if (start < 0) return null;
  const order = [...exercises.slice(start), ...exercises.slice(0, start)];
  for (const ex of order) {
    let n = 0;
    for (const s of ex.sets) {
      if (s.isWarmup) continue;
      n += 1;
      if (!s.done) return `${ex.name}, set ${n}`;
    }
  }
  return null;
}

/**
 * Call AFTER the tick has been applied to `exercises` (the ticked set is `done`).
 * Unticking is not a completion — callers only ask on a completion.
 */
export function afterSetCompleted(
  exercises: DraftExercise[],
  exKey: string,
  setKey: string,
  defaultSec: number,
): RestDecision {
  const exIndex = exercises.findIndex((e) => e.key === exKey);
  if (exIndex < 0) return NONE;
  const ex = exercises[exIndex];
  const setIndex = ex.sets.findIndex((s) => s.key === setKey);
  if (setIndex < 0) return NONE;
  const set = ex.sets[setIndex];
  if (!set) return NONE;

  // R-638: its own drop set is next, so no rest (and an older rest still running ends).
  if (skipsRestForDrop(exercises, exKey, setKey)) return NONE;

  const rest = effectiveRestSec(ex, defaultSec);
  const restSec = rest > 0 ? rest : null;

  // Review fix (13 Oct 2026): a warm-up is not a superset round — it rests here and stays on
  // this exercise (it never jumps to the partner or cancels the rest).
  if (set.isWarmup) return { restSec, nextExKey: null };

  const group = ex.supersetGroup ?? null;
  if (group == null) return { restSec, nextExKey: null };

  // Superset: members in screen order.
  const members = exercises.filter((e) => (e.supersetGroup ?? null) === group);
  if (members.length < 2) return { restSec, nextExKey: null };
  const pos = members.findIndex((e) => e.key === exKey);

  // A later member still has work this round → go there, no rest yet.
  for (let i = pos + 1; i < members.length; i++) {
    if (hasOpenWorkingSet(members[i])) return { restSec: null, nextExKey: members[i].key };
  }
  // End of the round → rest, then start the next round at the first member with work.
  // R-637 review item 1 (30 Nov 2026): the superset's ONE round rest (`roundRestOwn`), the time every card
  // of it shows, never the rest of whichever exercise happened to end the round (Bench 3:00 × 4 and Row
  // 1:00 × 3: after Bench set 4 the card said 1:00 while a 3:00 rest ran).
  const round = effectiveRestSec({ restSec: roundRestOwn(members) }, defaultSec);
  const first = members.find((m) => hasOpenWorkingSet(m));
  return { restSec: round > 0 ? round : null, nextExKey: first && first.key !== exKey ? first.key : null };
}

/**
 * R-637 review items 1-2 (30 Nov 2026): a superset's one rest after each round, as an own rest (seconds, 0 = off,
 * null = the default). The round rest picked in this workout (`roundRestSec` on its exercises, set together;
 * never saved for next time), else the last exercise's own rest (its tick ends a full round). Every card of the
 * superset shows it and every end of a round runs it. PURE.
 */
export function roundRestOwn(members: readonly Pick<DraftExercise, 'restSec' | 'roundRestSec'>[]): number | null {
  const picked = members.find((m) => m.roundRestSec !== undefined);
  if (picked) return picked.roundRestSec ?? null;
  return members[members.length - 1]?.restSec ?? null;
}

/**
 * Owner backlog (21 Oct 2026): "If a rest timer is running and you change that exercise's rest
 * from 2:30 to 3:00, the 30 seconds are added to the running timer too." Seconds to move the running
 * rest by, or null to leave it alone (no change, or the rest is switched off before or after: an
 * "Off" never cuts a rest short by surprise). A shorter rest takes time off; past zero the timer
 * ends quietly, like Skip (RT-04). PURE.
 */
export function runningRestShift(oldSec: number, newSec: number): number | null {
  if (oldSec <= 0 || newSec <= 0 || oldSec === newSec) return null;
  return newSec - oldSec;
}
