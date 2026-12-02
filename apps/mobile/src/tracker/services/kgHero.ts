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
 *
 * R-858 (privacy): the card is the member's own and counts full volume (body weight on pull-ups and
 * dips). The share picture's line is public, so it is worked out ONLY from the picture's own totals
 * (bar kg or reps, `shareTotalsOf`): 40 -> 41 pull-ups at 78 kg read "+78 kg" on the picture, which is
 * the member's body weight. It shows only when the card says "up" AND the picture's own box rose.
 */
import { fmtInt } from '@/lib/format';
import { kgToShown, weightUnitOf, type UnitSystem } from '@/lib/units';

import type { ShareTotals } from '../share/workoutInput';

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
  /**
   * R-147: the share picture's short brag, only when today beat last time. R-858: counted in the picture's
   * own box (bar kg or reps, never body weight); null without the picture's totals.
   */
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
  /** R-858: the share picture's own totals today and in the compared workout; without them, no picture line. */
  share?: { today: ShareTotals; last: ShareTotals | null },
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
    return { ...base, tone: 'up', line: plus, lastLine, shareLine: pictureLine(share, units, noiseKg) };
  }
  if (diff > -1) return { ...base, tone: 'same', line: 'Same as previous', lastLine, shareLine: null };
  // R-673 (7h): lighter on a day every target was met (a heavier weight, fewer reps) is not a lesser day.
  if (targetsMet && !easyWeek) return { ...base, tone: 'met', line: TARGETS_MET_LINE, lastLine, shareLine: null };
  const kind = easyWeek ? 'Easy week: lighter on purpose.' : kgMode ? 'Lighter than previous. Every workout counts.' : 'Fewer reps than previous. Every workout counts.';
  return { ...base, tone: 'down', line: kind, lastLine, shareLine: null, drop: dropShare(today, last, kgMode) };
}

/**
 * R-858: the share picture's "+N more than previous" on a card that says "up". Only when both workouts' picture
 * boxes are the same (kg or reps) and that box's own number rose by at least one shown unit: bar kg (with the
 * card's unit-noise rule) or reps. Never full volume, so never a number built from body weight. PURE.
 */
function pictureLine(share: { today: ShareTotals; last: ShareTotals | null } | undefined, units: UnitSystem, noiseKg: number): string | null {
  const t = share?.today;
  const l = share?.last;
  if (!t || !l || t.box !== l.box) return null;
  if (t.box === 'kg') {
    const diff = noiseKg > 0 && Math.abs(t.kg - l.kg) <= noiseKg ? 0 : Math.round(kgToShown(t.kg, units)) - Math.round(kgToShown(l.kg, units));
    return diff >= 1 ? `+${fmtInt(diff)} ${weightUnitOf(units)} more than previous` : null;
  }
  if (t.box === 'reps') {
    const diff = Math.round(t.reps) - Math.round(l.reps);
    return diff >= 1 ? `+${fmtInt(diff)} ${diff === 1 ? 'rep' : 'reps'} more than previous` : null;
  }
  return null;
}

/**
 * R-726: how much lighter today was, as a share (0.15 = 15 %): the smaller of the drop in total and the drop
 * per working set, in raw kg (reps for a no-weight workout). Fewer sets at the same weights is 0. PURE.
 */
function dropShare(today: HeroTotals, last: HeroTotals, kgMode: boolean): number {
  const now = kgMode ? today.kg : today.reps;
  const then = kgMode ? last.kg : last.reps;
  if (!(then > 0) || !Number.isFinite(now)) return 0;
  let drop = (then - now) / then;
  const a = today.sets ?? 0;
  const b = last.sets ?? 0;
  if (a > 0 && b > 0) {
    const perThen = then / b;
    drop = Math.min(drop, (perThen - now / a) / perThen);
  }
  return Math.max(0, drop);
}

/** Reps of a workout's working sets (warm-ups out). PURE. */
export function workingReps(d: { exercises: readonly { sets: readonly { reps: number; isWarmup: boolean }[] }[] }): number {
  let n = 0;
  for (const e of d.exercises) for (const s of e.sets) if (!s.isWarmup && Number.isFinite(s.reps)) n += Math.max(0, s.reps);
  return n;
}

// ---------------------------------------------------------------- R-726 (F287): the weak-day card's two rules

/** R-726: a day at least this much lighter (in total AND per working set) is a clearly weaker day. */
export const WEAK_DROP = 0.1;
/**
 * R-726: a previous workout older than this many days is not a fair comparison: after a longer break a lighter
 * day is lost fitness, not sleep or protein (numbers-coach, G3).
 */
export const FAIR_DAYS = 14;

/** R-726: working sets of a workout (warm-ups out). PURE. */
export function workingSets(d: { exercises: readonly { sets: readonly { isWarmup: boolean }[] }[] }): number {
  let n = 0;
  for (const e of d.exercises) for (const s of e.sets) if (!s.isWarmup) n += 1;
  return n;
}

/**
 * R-726: was "previous" a fair comparison? It must be this routine's own last run, or (today has no routine) the
 * last workout of its kind; and at most FAIR_DAYS days old. A previous "in the future" (clock moved) is not. PURE.
 */
export function fairCompare(o: { routine: 'same' | 'other' | 'none'; todayISO: string; prevISO: string | null }): boolean {
  if (o.routine === 'other' || !o.prevISO) return false;
  const a = Date.parse(`${o.prevISO.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${o.todayISO.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  const days = Math.round((b - a) / 86_400_000);
  return days >= 0 && days <= FAIR_DAYS;
}
