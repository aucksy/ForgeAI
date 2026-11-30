/**
 * R-147 (owner, 27 Oct 2026: "last time's total kg lifted was X, you lifted Y" — the proud headline
 * of the workout-complete screen, "the whole app is about progressive overload"). PURE.
 *
 * The big card at the top of the finish screen: today's kg lifted against the SAME workout the
 * comparison line already uses (coachNote `comparisonWorkout`: this routine's last time, else the
 * folder's last of its kind, else the last of its kind anywhere).
 *  - More: "+45 kg more than last time", green.
 *  - The same (under 1 kg / 1 rep apart): "Same as last time".
 *  - Less: a kind line, never red ("Lighter than last time. Every workout counts."); an easy week
 *    says it is lighter on purpose.
 *  - No last time (a first workout, or last time had nothing to compare): today's total alone and
 *    "Your number to beat next time." — nothing made up.
 *  - A workout with no weight at all (push-ups, pull-ups): the same in reps.
 *  - Nothing lifted and no reps (a run): no card.
 *  - UAT A-06 / B-02 (30 Oct 2026): a much shorter workout (under 60 % of last time's reps) is not
 *    compared at all: 2 sets in 4 minutes read "Lighter than last time" against a full workout.
 * Member words: "kg lifted", never "volume", "PR" or "session".
 */
import { fmtInt } from '@/lib/format';
import { kgToShown, weightUnitOf, type UnitSystem } from '@/lib/units';

export interface HeroTotals {
  /** Kg lifted (the finish screen's one rule, warm-ups out). */
  kg: number;
  /** Reps of the working sets. */
  reps: number;
  /** R-726: working sets (warm-ups out); optional, older callers leave it out. */
  sets?: number;
}

export interface HeroLast extends HeroTotals {
  /** The workout compared with, in words ("Push 1 on 15 Oct"); null = "your last <kind>" was used. */
  against: string | null;
}

/** R-673 (7h): 'met' = a lighter total on a day every target box was reached ("Every target met.", green). */
export type HeroTone = 'up' | 'same' | 'down' | 'first' | 'met';

/** R-673 (7h, words approved by the owner via the main chat): the line on a day every target was met. */
export const TARGETS_MET_LINE = 'Every target met.'; // member-words

export interface KgHero {
  /** Counted in kilos (or pounds) or, with no weight at all, in reps. */
  mode: 'kg' | 'reps';
  /** The small label above the number: "Kg lifted today" / "Reps today". */
  label: string;
  /** The big number with its unit: "1,925 kg" / "120 reps". */
  big: string;
  tone: HeroTone;
  /** "+45 kg more than last time", "Same as last time", the kind line, or "Your number to beat next time." */
  line: string;
  /** "Last time: 1,880 kg in Push 1 on 15 Oct"; null with no last time. */
  lastLine: string | null;
  /** R-147: the share picture's short brag ("+45 kg more than last time"), only when today beat last time. */
  shareLine: string | null;
  /** R-726: on a lighter result only, how much lighter (0.15 = 15 %), the smaller of the total and per-set drops. */
  drop?: number;
}

/** Under this share of last time's reps, today is a different-sized workout and is not compared. */
export const SHORT_SHARE = 0.6;

/** Today's numbers against last time's (null = no last time). null = nothing to show (no weight, no reps). PURE. */
export function kgHero(
  today: HeroTotals,
  last: HeroLast | null,
  units: UnitSystem,
  easyWeek = false,
  /**
   * T76: kg the two totals can differ by only because weights were typed as the other unit showed
   * them (kg last time, lb today: 22.0 lb for a 10 kg dumbbell read "Lighter than last time" and
   * put a sleep line under it). Within it, the two are the same. 0 for nearly everyone.
   */
  noiseKg = 0,
  /** R-673 (7h): every target box of this workout was reached (targetsMet.ts `workoutTargetsMet`). */
  targetsMet = false,
): KgHero | null {
  const kgMode = today.kg > 0.5;
  if (!kgMode && !(today.reps > 0)) return null;
  const unit = weightUnitOf(units);
  const shown = (n: number): number => (kgMode ? Math.round(kgToShown(n, units)) : Math.round(n));
  const word = (n: number): string => (kgMode ? `${fmtInt(n)} ${unit}` : `${fmtInt(n)} ${n === 1 ? 'rep' : 'reps'}`);
  const now = shown(kgMode ? today.kg : today.reps);
  const label = kgMode ? `${unit[0].toUpperCase()}${unit.slice(1)} lifted` : 'Reps done';
  const base = { mode: kgMode ? 'kg' : 'reps', label, big: word(now) } as const;
  // Kilos compare with kilos; a no-weight workout compares reps only with another no-weight one.
  const comparable = last != null && (kgMode ? last.kg > 0.5 : !(last.kg > 0.5) && last.reps > 0);
  if (!last || !comparable) {
    return { ...base, tone: 'first', line: 'Your number to beat next time.', lastLine: null, shareLine: null };
  }
  // Review of 0.63.0: in kilos, fewer reps alone is not shorter (5x5 at 100 kg beats 4x15 at 20 kg);
  // the kilos must be well under too.
  const short = last.reps > 0 && today.reps < SHORT_SHARE * last.reps && (!kgMode || today.kg < SHORT_SHARE * last.kg);
  if (!easyWeek && short) {
    return { ...base, tone: 'first', line: 'A shorter workout than the previous one. Every workout counts.', lastLine: null, shareLine: null };
  }
  const then = shown(kgMode ? last.kg : last.reps);
  const diff = kgMode && noiseKg > 0 && Math.abs(today.kg - last.kg) <= noiseKg ? 0 : now - then;
  const lastLine = `Previous: ${word(then)}${last.against ? ` in ${last.against}` : ''}`;
  if (diff >= 1) {
    const plus = `+${word(diff)} more than previous`;
    return { ...base, tone: 'up', line: plus, lastLine, shareLine: plus };
  }
  if (diff > -1) return { ...base, tone: 'same', line: 'Same as previous', lastLine, shareLine: null };
  // R-673 (7h): lighter on a day every target was met (a heavier weight, fewer reps) is not a lesser day.
  if (targetsMet && !easyWeek) return { ...base, tone: 'met', line: TARGETS_MET_LINE, lastLine, shareLine: null };
  const kind = easyWeek ? 'Easy week: lighter on purpose.' : kgMode ? 'Lighter than previous. Every workout counts.' : 'Fewer reps than previous. Every workout counts.';
  return { ...base, tone: 'down', line: kind, lastLine, shareLine: null };
}

/** Reps of a workout's working sets (warm-ups out). PURE. */
export function workingReps(d: { exercises: readonly { sets: readonly { reps: number; isWarmup: boolean }[] }[] }): number {
  let n = 0;
  for (const e of d.exercises) for (const s of e.sets) if (!s.isWarmup && Number.isFinite(s.reps)) n += Math.max(0, s.reps);
  return n;
}

// ---------------------------------------------------------------- R-726 (tests first; built in G4)

/** R-726: a day at least this much lighter (in total AND per working set) is a clearly weaker day. */
export const WEAK_DROP = 0.1;
/** R-726: a previous workout older than this many days is not a fair comparison. */
export const FAIR_DAYS = 14;

/** R-726: working sets of a workout (warm-ups out). PURE. */
export function workingSets(_d: { exercises: readonly { sets: readonly { isWarmup: boolean }[] }[] }): number {
  throw new Error('R-726: workingSets is built in G4');
}

/** R-726: was "previous" a fair comparison (own routine or no routine, at most FAIR_DAYS old)? PURE. */
export function fairCompare(_o: { routine: 'same' | 'other' | 'none'; todayISO: string; prevISO: string | null }): boolean {
  throw new Error('R-726: fairCompare is built in G4');
}
