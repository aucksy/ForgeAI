/**
 * R-728 (D-80): why the Strength score fell. PURE.
 *
 * The score (frozen `engine/strength.ts`) compares each key lift's best estimated 1-rep max with
 * body weight. A lift's best never goes down, so the line can only fall for two reasons: a key lift
 * counts for the first time and sits below the average so far, or body weight went up. The Charts
 * card says which, in one line, only when the latest score is lower than the one before.
 */
import { computeStrengthScore } from '@/engine/strength';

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
  /** Key lifts that count in the latest score, did not in the one before, and pull it down. */
  newLifts: string[];
  /** Body weight, when it went up between the two points. */
  bodyWeight: { fromKg: number; toKg: number } | null;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const scoreOf = (p: StrengthPoint) => computeStrengthScore({ bodyWeightKg: p.bodyWeightKg, lifts: p.lifts });

/** The score line itself: one score per point (a 0 is never drawn). */
export function strengthLine(points: readonly StrengthPoint[]): { dateISO: string; score: number }[] {
  return points.map((p) => ({ dateISO: p.dateISO, score: scoreOf(p).score }));
}

/** The drop between the last two scored points, with its reasons; null when it did not fall. */
export function strengthDrop(points: readonly StrengthPoint[]): StrengthDrop | null {
  const scored = points.map((p) => ({ p, s: scoreOf(p) })).filter((x) => x.s.score > 0);
  if (scored.length < 2) return null;
  const prev = scored[scored.length - 2];
  const last = scored[scored.length - 1];
  if (!(last.s.score < prev.s.score)) return null;
  const had = new Set(prev.s.keyLifts.map((k) => k.exerciseName));
  // A lift that is new to the score pulls it down only when, on its own, it scores no higher than
  // the score before (a strong new lift raises the average: it is no reason for a fall).
  const newLifts = last.s.keyLifts
    .filter((k) => !had.has(k.exerciseName))
    .filter((k) => computeStrengthScore({ bodyWeightKg: last.p.bodyWeightKg, lifts: [{ exerciseName: k.exerciseName, e1rmKg: k.e1rmKg }] }).score <= prev.s.score)
    .map((k) => k.exerciseName);
  const bodyWeight = last.p.bodyWeightKg > prev.p.bodyWeightKg ? { fromKg: prev.p.bodyWeightKg, toKg: last.p.bodyWeightKg } : null;
  return { fromScore: prev.s.score, toScore: last.s.score, fromDateISO: prev.p.dateISO, newLifts, bodyWeight };
}

function andList(names: readonly string[]): string {
  return names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** One line for the card: "Down from 62 at the end of October: Deadlift is now part of the score." */
export function strengthDropLine(drop: StrengthDrop, weight: (kg: number) => string): string {
  const reasons: string[] = [];
  if (drop.newLifts.length > 0) {
    reasons.push(`${andList(drop.newLifts)} ${drop.newLifts.length === 1 ? 'is' : 'are'} now part of the score`);
  }
  if (drop.bodyWeight) reasons.push(`body weight went up from ${weight(drop.bodyWeight.fromKg)} to ${weight(drop.bodyWeight.toKg)}`);
  if (reasons.length === 0) return '';
  const month = MONTHS[Number(drop.fromDateISO.slice(5, 7)) - 1] ?? '';
  return `Down from ${drop.fromScore} at the end of ${month}: ${reasons.join(', and ')}.`;
}
