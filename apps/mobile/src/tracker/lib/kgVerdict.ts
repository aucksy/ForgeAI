/**
 * R-792 (D-05 slice 1): the ONE rule for "today's total against the previous workout" on the workout-complete
 * screen. The big card (services/kgHero), the reason line and the comparison line (services/coachNote) all read
 * this verdict; no other file compares two workout totals or keeps its own band (guard:
 * test/tracker/d05OneRuleGuard.test.ts).
 *
 * Checked top to bottom, the first that applies wins (docs/designs/R-792.md section 3):
 *  1. nothing lifted and no reps: null (no card);
 *  2. no previous, or not comparable (kilos against a no-weight workout): 'first';
 *  3. not an easy week, under 60 % of previous reps AND (in kilos) under 60 % of previous kilos: 'short';
 *  4. the SHOWN numbers 1 kg (or 1 rep) or more higher, outside the unit noise: 'up';
 *  5. under 1 kg (or 1 rep) apart, or inside the unit noise: 'same';
 *  6. easy week: 'down' (the easy-week words), whatever the dip;
 *  7. every target of the workout met (R-673): 'met';
 *  8. lower by under 5 % of previous (raw kilos or reps, so the same in kg and lb): 'about';
 *  9. lower by 5 % or more: 'down'.
 * Gains and dips differ on purpose: every gain is progress (owner, R-147); a 2 % dip is a rep or a plate's
 * rounding, and the exercise rows already call it "same". PURE.
 */
import { kgToShown, type UnitSystem } from '@/lib/units';

/** Changes under this share of previous read as "about the same" (exercise rows; the card's dip band). */
export const SAME_SHARE = 0.05;
/** Under this share of previous reps (and kilos), today is a different-sized workout and is not compared. */
export const SHORT_SHARE = 0.6;

export type VerdictTone = 'first' | 'short' | 'up' | 'same' | 'about' | 'met' | 'down';

export interface VerdictTotals {
  /** Kg lifted (the finish screen's one rule, warm-ups out). */
  kg: number;
  /** Reps of the working sets. */
  reps: number;
  /** Working sets (warm-ups out); optional. */
  sets?: number;
}

export interface KgVerdict {
  tone: VerdictTone;
  /** Counted in kilos (shown in the member's unit) or, with no weight at all, in reps. */
  mode: 'kg' | 'reps';
  /** Today's number as SHOWN (rounded, in kg or lb, or reps). */
  now: number;
  /** Previous as SHOWN; null without a comparable previous. */
  then: number | null;
  /** now − then as shown (0 inside the unit noise); 0 without a comparable previous. */
  diff: number;
  /** (today − previous) / previous in raw kilos (or reps); null without a comparable previous. */
  share: number | null;
  /** The total moved 5 % or more either way (raw). */
  bigMove: boolean;
  /** R-726: on 'down' only, how much lighter (0.15 = 15 %), the smaller of the total and per-set drops. */
  drop?: number;
}

export interface VerdictOptions {
  easyWeek?: boolean;
  /** T76: kg two totals can differ by only because weights were typed as the other unit showed them. */
  noiseKg?: number;
  /** R-673: every target box of this workout was reached. */
  targetsMet?: boolean;
}

/** The one verdict. null = nothing to show (no weight, no reps). PURE. */
export function kgVerdict(today: VerdictTotals, last: VerdictTotals | null, units: UnitSystem, o: VerdictOptions = {}): KgVerdict | null {
  const kgMode = today.kg > 0.5;
  if (!kgMode && !(today.reps > 0)) return null;
  const mode = kgMode ? 'kg' : 'reps';
  const raw = (t: VerdictTotals): number => (kgMode ? t.kg : t.reps);
  const shown = (n: number): number => (kgMode ? Math.round(kgToShown(n, units)) : Math.round(n));
  const now = shown(raw(today));
  // Kilos compare with kilos; a no-weight workout compares reps only with another no-weight one.
  const comparable = last != null && (kgMode ? last.kg > 0.5 : !(last.kg > 0.5) && last.reps > 0);
  if (!last || !comparable) return { tone: 'first', mode, now, then: null, diff: 0, share: null, bigMove: false };
  const was = raw(last);
  const share = was > 0 ? (raw(today) - was) / was : null;
  const bigMove = share != null && Math.abs(share) >= SAME_SHARE;
  const then = shown(was);
  const base = { mode, now, then, share, bigMove } as const;
  // Review of 0.63.0: in kilos, fewer reps alone is not shorter (5x5 at 100 kg beats 4x15 at 20 kg).
  const fewReps = last.reps > 0 && today.reps < SHORT_SHARE * last.reps;
  const fewKg = !kgMode || today.kg < SHORT_SHARE * last.kg;
  if (!o.easyWeek && fewReps && fewKg) return { ...base, tone: 'short', diff: now - then };
  const inNoise = kgMode && (o.noiseKg ?? 0) > 0 && Math.abs(raw(today) - was) <= (o.noiseKg ?? 0);
  const diff = inNoise ? 0 : now - then;
  if (diff >= 1) return { ...base, tone: 'up', diff };
  if (diff > -1) return { ...base, tone: 'same', diff };
  if (o.easyWeek) return { ...base, tone: 'down', diff, drop: dropShare(today, last, kgMode) };
  if (o.targetsMet) return { ...base, tone: 'met', diff };
  if (share != null && -share < SAME_SHARE) return { ...base, tone: 'about', diff };
  return { ...base, tone: 'down', diff, drop: dropShare(today, last, kgMode) };
}

/**
 * R-726: how much lighter today was, as a share (0.15 = 15 %): the smaller of the drop in total and the drop
 * per working set, in raw kg (reps for a no-weight workout). Fewer sets at the same weights is 0. PURE.
 */
export function dropShare(today: VerdictTotals, last: VerdictTotals, kgMode: boolean): number {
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

/**
 * Does the reason line ("Mostly Bench Press: 2 more reps.") show? Only when the card says more or lighter: on
 * 'up' or 'down' always (a gain of any size names its reason, even when every row is under 5 % and says "same").
 * Never on 'same', 'about', 'first', 'short' (the card chose not to compare) or 'met' ("Every target met." claims
 * no dip, so a reason for one explains nothing it said). PURE.
 */
export function reasonShows(v: Pick<KgVerdict, 'tone'>): boolean {
  return v.tone === 'up' || v.tone === 'down';
}

/** A short workout is not compared at all: no comparison line, no exercise list, no reason under the card. PURE. */
export function comparesNothing(v: Pick<KgVerdict, 'tone'>): boolean {
  return v.tone === 'short';
}

/**
 * The comparison line's direction and whole-percent size between two kg totals, or null without both. Its words
 * are unchanged from before R-792 (a rounded 5 % or more is "more" / "less"); the card covers every case it
 * compares, so this line only shows when the card did not compare. PURE.
 */
export function totalChange(todayKg: number, lastKg: number): { pct: number; dir: 'more' | 'less' | 'about' } | null {
  if (!(lastKg > 0) || !(todayKg > 0)) return null;
  const share = (todayKg - lastKg) / lastKg;
  const pct = Math.round(Math.abs(share) * 100);
  return { pct, dir: pct >= Math.round(SAME_SHARE * 100) ? (share > 0 ? 'more' : 'less') : 'about' };
}
