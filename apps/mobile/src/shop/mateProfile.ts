/**
 * What is left of the gym mate profiles (R-164) and is used by the Gym feed (F153): the kg that gym mates see, the best set
 * of an exercise, and the initials in place of a photo. PURE.
 */

/** One workout as this phone reads it, as far as this needs. */
export interface LocalWorkout {
  exercises: {
    exercise: { id: string; name: string };
    sets: { weightKg: number; reps: number; isWarmup: boolean }[];
  }[];
  /** The kg of its working sets, counted with `barSetKg` (never the body weight). */
  barKg: number;
}

/** The same workout's kg lifted by the app's one rule (getSessionTotalsBetween). */
export interface LocalTotals {
  volumeKg: number;
}

const finite = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? n : 0);

/**
 * The best set of one exercise: the heaviest working set (most reps on a tie); with no weight on any
 * set, the most reps. null when no working set has weight or reps (a plank, a run). PURE.
 */
export function bestSet(sets: LocalWorkout['exercises'][number]['sets']): { w: number; r: number } | null {
  let best: { w: number; r: number } | null = null;
  for (const s of sets) {
    if (s.isWarmup) continue;
    const w = Math.min(1000, Math.max(0, finite(s.weightKg)));
    const r = Math.min(1000, Math.max(0, Math.floor(finite(s.reps))));
    if (w === 0 && r === 0) continue;
    if (!best || w > best.w || (w === best.w && r > best.r)) best = { w, r };
  }
  return best ? { w: Math.round(best.w * 10) / 10, r: best.r } : null;
}

/**
 * The kg a mate sees for one workout: counted with `barSetKg` (feedSync.ts fills `barKg`), so two dumbbells count
 * two times and the body-weight part that the app's own kg-lifted rule adds for pull-ups and dips is never in it.
 * With that part in, a mate could divide a pull-up workout's kg by its reps and get the member's body weight
 * (0.60.0 review). Never below 0; capped by the app's own total when it is known. PURE.
 */
export function sharedKg(w: Pick<LocalWorkout, 'barKg'>, t: Pick<LocalTotals, 'volumeKg'> | undefined): number {
  const kg = Math.max(0, finite(w.barKg));
  const total = finite(t?.volumeKg);
  return total > 0 ? Math.min(kg, total) : kg;
}

/** "AR" for "Asha R."; "A" for "Asha"; "?" for nothing. PURE. */
export function initialsOf(name: string): string {
  const w = name.replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (w.length === 0) return '?';
  const first = [...w[0]!][0]!.toUpperCase();
  return w.length > 1 ? first + [...w[w.length - 1]!][0]!.toUpperCase() : first;
}
