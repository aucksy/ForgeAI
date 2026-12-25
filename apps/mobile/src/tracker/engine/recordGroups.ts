/**
 * One row for one set (R-1159, F364). A set can beat several bests at once (heaviest weight, 1-rep max, best set).
 * The Records page, Charts and the month report show that set once, with a badge for each record it beat.
 * The total stays the number of records (`recordsTotal`), so the badges add up to it. PURE.
 */
import { RECORD_KINDS, type RecordHit } from './records';

/** The first record's own fields, plus every record of the same set (in the order of RECORD_KINDS). */
export type RecordGroup<T> = T & { hits: T[] };

/**
 * A stored record holds no set number, so a set is known by its numbers and its way of counting. Two sets with the
 * very same numbers cannot split: each kind of record goes to the first of them. "Best workout" has no set, so it
 * never joins one.
 */
function setKey(r: RecordHit & { exerciseId: string }): string {
  const s = r.set;
  const what = s ? ['set', s.weightKg, s.reps, s.durationSec ?? '', s.distanceM ?? '', s.loadMode ?? ''] : [r.kind];
  return [r.sessionId, r.exerciseId, ...what].join('|');
}

/** Records of one set in one workout become one group, at the place of the first of them. */
export function groupRecordsBySet<T extends RecordHit & { exerciseId: string }>(rows: readonly T[]): RecordGroup<T>[] {
  const bySet = new Map<string, T[]>();
  for (const r of rows) {
    const key = setKey(r);
    const hits = bySet.get(key);
    if (hits) hits.push(r);
    else bySet.set(key, [r]);
  }
  return [...bySet.values()].map((hits) => {
    const sorted = [...hits].sort((a, b) => RECORD_KINDS.indexOf(a.kind) - RECORD_KINDS.indexOf(b.kind));
    return { ...sorted[0], hits: sorted };
  });
}

/** The first group of each exercise, at most `n` (the preview on Charts). */
export function latestPerExercise<T extends { exerciseId: string }>(groups: readonly T[], n: number): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const g of groups) {
    if (out.length >= n) break;
    if (seen.has(g.exerciseId)) continue;
    seen.add(g.exerciseId);
    out.push(g);
  }
  return out;
}
