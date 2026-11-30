/**
 * R-728 (D-80): why the Strength score fell. PURE.
 *
 * The score (frozen `engine/strength.ts`) compares each key lift's best estimated 1-rep max with
 * body weight. A lift's best never goes down, so the line can only fall for two reasons: a key lift
 * counts for the first time (the average now includes a weaker lift), or body weight went up. The
 * Charts card says which, in one line, only when the latest score is lower than the one before.
 *
 * Stub until the R-728 build (tests first): never says why.
 */
import type { computeStrengthScore } from '@/engine/strength';

/** One point of the score line: the inputs the score was worked out from on that day. */
export interface StrengthPoint {
  dateISO: string;
  bodyWeightKg: number;
  lifts: Parameters<typeof computeStrengthScore>[0]['lifts'];
}

export interface StrengthDrop {
  fromScore: number;
  toScore: number;
  /** The day of the earlier point (a month end). */
  fromDateISO: string;
  /** Key lifts that count in the latest score and did not in the one before. */
  newLifts: string[];
  /** Body weight, when it went up between the two points. */
  bodyWeight: { fromKg: number; toKg: number } | null;
}

/** The drop between the last two scored points, with its reasons; null when it did not fall. */
export function strengthDrop(points: readonly StrengthPoint[]): StrengthDrop | null {
  void points;
  return null;
}

/** One line for the card: "Down from 62 at the end of October: Deadlift now counts." */
export function strengthDropLine(drop: StrengthDrop, weight: (kg: number) => string): string {
  void drop;
  void weight;
  return '';
}
