/**
 * Analytics service — per-exercise stats and the full analytics bundle.
 */
import { getDb } from '@/db';
import { getAllExercises, getExerciseById } from '@/db/repos/exerciseRepo';
import { getNutritionRange } from '@/db/repos/nutritionRepo';
import { getAllPrs } from '@/db/repos/prRepo';
import { getBodyWeightHistory } from '@/db/repos/userRepo';
import {
  getConsistency,
  getExerciseHistory,
  getMuscleGroupVolume,
  getWeeklyVolume,
  getWorkoutFrequency,
} from '@/db/repos/workoutRepo';
import { computeStrengthScore } from '@/engine/strength';
import { addDays, fromISO, toISO, todayISO } from '@/lib/date';
import { estimatedOneRepMax } from '@/lib/e1rm';
import type {
  ConsistencyCell,
  ExerciseProgressPoint,
  ExerciseStats,
  MuscleVolumeSlice,
  NutritionDay,
  PersonalRecord,
  VolumePoint,
} from '@/types/models';

export async function getExerciseStats(exerciseId: string): Promise<ExerciseStats> {
  const exercise = await getExerciseById(exerciseId);
  if (!exercise) throw new Error(`Unknown exercise: ${exerciseId}`);
  const history = await getExerciseHistory(exerciseId); // newest first, working sets

  let bestSet: ExerciseStats['bestSet'] = null;
  let bestE1rm: number | null = null;
  let weightSum = 0;
  let repsSum = 0;
  let setCount = 0;
  const progress: ExerciseProgressPoint[] = [];

  for (const h of history) {
    if (h.sets.length === 0) continue;
    let topW = h.sets[0].weightKg;
    let topR = h.sets[0].reps;
    let sessionE1rm = 0;
    for (const s of h.sets) {
      weightSum += s.weightKg;
      repsSum += s.reps;
      setCount++;
      // 13 Oct 2026 audit (B1): the records' estimate (reps above 12 count as 12).
      const e1 = estimatedOneRepMax(s.weightKg, s.reps);
      if (e1 > sessionE1rm) sessionE1rm = e1;
      if (bestE1rm === null || e1 > bestE1rm) bestE1rm = e1;
      if (s.weightKg > topW || (s.weightKg === topW && s.reps > topR)) {
        topW = s.weightKg;
        topR = s.reps;
      }
      if (
        !bestSet ||
        s.weightKg > bestSet.weightKg ||
        (s.weightKg === bestSet.weightKg && s.reps > bestSet.reps)
      ) {
        bestSet = { weightKg: s.weightKg, reps: s.reps, dateISO: h.dateISO };
      }
    }
    progress.push({ dateISO: h.dateISO, topWeightKg: topW, e1rmKg: round1(sessionE1rm), volumeKg: h.volumeKg });
  }
  progress.reverse(); // chronological for charts

  return {
    exercise,
    sessionsCount: history.length,
    bestSet,
    prE1rmKg: bestE1rm === null ? null : round1(bestE1rm),
    avgWeightKg: setCount > 0 ? round1(weightSum / setCount) : null,
    avgReps: setCount > 0 ? round1(repsSum / setCount) : null,
    progress,
    history,
  };
}

export async function getAnalyticsBundle(rangeDays: 30 | 90 | 180): Promise<{
  weight: { dateISO: string; weightKg: number }[];
  weeklyVolume: VolumePoint[];
  frequency: { weekISO: string; sessions: number }[];
  calories: NutritionDay[];
  muscleVolume: MuscleVolumeSlice[];
  consistency: ConsistencyCell[];
  prTimeline: (PersonalRecord & { exerciseName: string })[];
  strengthTrend: { dateISO: string; score: number }[]; // monthly points
}> {
  const today = todayISO();
  const from = addDays(today, -(rangeDays - 1));
  const weeks = Math.ceil(rangeDays / 7);

  const [weightEntries, weeklyVolume, frequency, calories, muscleVolume, consistency, prTimeline] =
    await Promise.all([
      getBodyWeightHistory(rangeDays),
      getWeeklyVolume(weeks),
      getWorkoutFrequency(weeks),
      getNutritionRange(from, today),
      getMuscleGroupVolume(from, today),
      getConsistency(rangeDays),
      getAllPrs(), // best per exercise, date desc
    ]);

  const strengthTrend = await buildStrengthTrend(from, today);

  return {
    weight: weightEntries.map((w) => ({ dateISO: w.dateISO, weightKg: w.weightKg })),
    weeklyVolume,
    frequency,
    calories,
    muscleVolume,
    consistency,
    prTimeline,
    strengthTrend,
  };
}

/** Mirrors the key-lift matching inside computeStrengthScore (limits PR queries). */
const KEY_LIFT = /bench|squat|deadlift|overhead|shoulder press|row/i;

/**
 * End-of-month strength score using body weight + best e1RM PRs recorded UP TO
 * each month end — approximate but monotone-consistent (PR bests never regress).
 */
async function buildStrengthTrend(
  from: string,
  today: string,
): Promise<{ dateISO: string; score: number }[]> {
  return (await getStrengthPoints(from, today)).map((p) => ({
    dateISO: p.dateISO,
    score: computeStrengthScore({ bodyWeightKg: p.bodyWeightKg, lifts: p.lifts }).score,
  }));
}

/**
 * R-728 (D-80): the inputs of each point of the strength line (month ends, then today): the body
 * weight and each key lift's best e1RM up to that day. The line's score is worked out from these,
 * and the Charts card reads the same points to say why the score fell. New export; nothing that
 * existed changed its signature.
 */
export async function getStrengthPoints(
  from: string,
  today: string,
): Promise<{ dateISO: string; bodyWeightKg: number; lifts: { exerciseName: string; e1rmKg: number }[] }[]> {
  const [exercises, weights] = await Promise.all([getAllExercises(), getBodyWeightHistory()]);
  const keyExercises = exercises.filter((e) => KEY_LIFT.test(e.name));
  // Audit Phase 8: one read for every key lift (was one per library lift — 87 on a phone with
  // the full library, most of them never logged).
  const histories = await getPrHistories(keyExercises.map((e) => e.id)); // asc

  const progressions = keyExercises
    .map((e) => ({ name: e.name, prs: (histories.get(e.id) ?? []).filter((p) => p.kind === 'e1rm') }))
    .filter((p) => p.prs.length > 0);

  return monthEndPoints(from, today).map((dateISO) => {
    const lifts = progressions
      .map((p) => {
        let best = 0;
        for (const pr of p.prs) {
          if (pr.dateISO > dateISO) break;
          if (pr.value > best) best = pr.value;
        }
        return { exerciseName: p.name, e1rmKg: best };
      })
      .filter((l) => l.e1rmKg > 0);
    return { dateISO, bodyWeightKg: bodyWeightAt(weights, dateISO), lifts };
  });
}

interface PrRow {
  id: string;
  exercise_id: string;
  kind: string;
  value: number;
  weight_kg: number;
  reps: number;
  date_iso: string;
  session_id: string;
}

/**
 * `prRepo.getPrHistory` for many exercises in one read (400 ids a statement): each exercise's
 * records oldest first (by day, then as stored) — the same lists, the same order.
 */
async function getPrHistories(exerciseIds: readonly string[]): Promise<Map<string, PersonalRecord[]>> {
  const out = new Map<string, PersonalRecord[]>();
  const unique = [...new Set(exerciseIds)];
  for (let i = 0; i < unique.length; i += 400) {
    const chunk = unique.slice(i, i + 400);
    const rows = await getDb().getAllAsync<PrRow>(
      `SELECT * FROM personal_records WHERE exercise_id IN (${chunk.map(() => '?').join(', ')})
        ORDER BY date_iso ASC, rowid ASC`,
      chunk,
    );
    for (const r of rows) {
      const pr: PersonalRecord = {
        id: r.id,
        exerciseId: r.exercise_id,
        kind: r.kind as PersonalRecord['kind'],
        value: r.value,
        weightKg: r.weight_kg,
        reps: r.reps,
        dateISO: r.date_iso,
        sessionId: r.session_id,
      };
      const list = out.get(r.exercise_id);
      if (list) list.push(pr);
      else out.set(r.exercise_id, [pr]);
    }
  }
  return out;
}

function bodyWeightAt(entries: { dateISO: string; weightKg: number }[], dateISO: string): number {
  let latest = 0;
  for (const e of entries) {
    // asc
    if (e.dateISO <= dateISO) latest = e.weightKg;
    else break;
  }
  if (latest > 0) return latest;
  return entries.length > 0 ? entries[0].weightKg : 0; // earliest known as approximation
}

/** Calendar month-end points from `from` through `to` (always ends with `to`). */
function monthEndPoints(from: string, to: string): string[] {
  const points: string[] = [];
  const start = fromISO(from);
  let d = new Date(start.getFullYear(), start.getMonth() + 1, 0); // end of from's month
  const end = fromISO(to);
  while (d.getTime() < end.getTime()) {
    points.push(toISO(d));
    d = new Date(d.getFullYear(), d.getMonth() + 2, 0); // end of the next month
  }
  points.push(to);
  return points;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
