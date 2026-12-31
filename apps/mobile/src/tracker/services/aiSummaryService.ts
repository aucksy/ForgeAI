/**
 * F61 "Ask your own AI": reads the last 4 weeks of working sets and builds the text
 * (`engine/aiSummary.ts`, PURE). Reads only exercises and sets: never the profile (name, phone)
 * and never body weight.
 */
import { getDb } from '@/db';
import { addDays, todayISO } from '@/lib/date';
import { demoSessionIds } from '@/onboarding/db/dataActions';

import { getTrackerExercisesByIds } from '../db/exerciseInfo';
import { AI_SUMMARY_DAYS, aiSummaryText, type SummaryWorkout } from '../engine/aiSummary';

interface Row {
  workout_id: string;
  d: string;
  exercise_id: string;
  w: number;
  r: number;
  dur: number | null;
  dist: number | null;
}

export async function getAiSummaryWorkouts(today: string = todayISO()): Promise<SummaryWorkout[]> {
  const read = await getDb().getAllAsync<Row>(
    `SELECT ws.id AS workout_id, ws.date_iso AS d, se.exercise_id, se.weight_kg AS w, se.reps AS r,
            se.duration_sec AS dur, se.distance_m AS dist
       FROM set_entries se JOIN workout_sessions ws ON ws.id = se.session_id
      WHERE se.is_warmup = 0 AND ws.date_iso BETWEEN ? AND ?
      ORDER BY ws.started_at ASC, se.set_number ASC`,
    [addDays(today, -(AI_SUMMARY_DAYS - 1)), today],
  );
  // R-1277 (D-68): only the member's own workouts go to an AI, never the demo's.
  const demo = await demoSessionIds();
  const rows = demo.size === 0 ? read : read.filter((r) => !demo.has(r.workout_id));
  const infos = await getTrackerExercisesByIds([...new Set(rows.map((r) => r.exercise_id))]);
  const byWorkout = new Map<string, SummaryWorkout>();
  for (const r of rows) {
    const info = infos.get(r.exercise_id);
    if (!info) continue;
    let w = byWorkout.get(r.workout_id);
    if (!w) {
      w = { id: r.workout_id, dateISO: r.d, exercises: [] };
      byWorkout.set(r.workout_id, w);
    }
    let x = w.exercises.find((e) => e.exerciseId === r.exercise_id);
    if (!x) {
      x = { exerciseId: info.id, name: info.name, logType: info.logType, distUnit: info.distUnit, muscles: info.muscles, sets: [] };
      w.exercises.push(x);
    }
    x.sets.push({ weightKg: r.w, reps: r.r, durationSec: r.dur, distanceM: r.dist });
  }
  return [...byWorkout.values()];
}

/** The day of the member's first own workout, or null. */
async function firstOwnDay(): Promise<string | null> {
  const demo = await demoSessionIds();
  if (demo.size === 0) {
    const log = await getDb().getFirstAsync<{ first: string | null }>('SELECT MIN(date_iso) AS first FROM workout_sessions');
    return log?.first ?? null;
  }
  const all = await getDb().getAllAsync<{ id: string; d: string }>('SELECT id, date_iso AS d FROM workout_sessions ORDER BY date_iso');
  return all.find((r) => !demo.has(r.id))?.d ?? null;
}

/** The text to share, and how many workouts it covers. */
export async function getAiSummary(today: string = todayISO()): Promise<{ text: string; workouts: number }> {
  const [workouts, first] = await Promise.all([getAiSummaryWorkouts(today), firstOwnDay()]);
  return { text: aiSummaryText(workouts, today, first), workouts: workouts.length };
}
