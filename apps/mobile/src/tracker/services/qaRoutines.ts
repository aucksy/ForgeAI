/**
 * F438 lab (R-1103 #13, 19 Dec 2026): real-looking routines for the cloud phone pictures of the Workout tab.
 * QA builds only: mettleup://qa-plan?routines=N&from=K (with the 'memberPlan' stand-in) writes the first N of these into
 * one folder. Store and GitHub release builds never reach it (qa-plan checks isQaPlanBuild first).
 */
import type { DayType } from '@/types/models';

import { createFolderWithRoutines, exerciseIdsByName, type NewRoutine } from '../db/folderRepo';

const SEED: { name: string; dayType: DayType; exercises: string[] }[] = [
  { name: 'Push Day', dayType: 'push', exercises: ['Barbell Bench Press', 'Incline Dumbbell Press', 'Overhead Press', 'Triceps Pushdown'] },
  { name: 'Pull Day', dayType: 'pull', exercises: ['Lat Pulldown', 'Barbell Row', 'Seated Cable Row', 'Barbell Curl'] },
  { name: 'Leg Day', dayType: 'legs', exercises: ['Barbell Squat', 'Leg Press', 'Romanian Deadlift', 'Lying Leg Curl'] },
  { name: 'Upper Body', dayType: 'upper', exercises: ['Barbell Bench Press', 'Lat Pulldown', 'Dumbbell Shoulder Press', 'Dumbbell Curl'] },
  { name: 'Full Body', dayType: 'full', exercises: ['Deadlift', 'Barbell Squat', 'Barbell Bench Press', 'Seated Cable Row'] },
];

/** Writes `count` seed routines, starting at seed `from` (0-4), into a folder "My plan". Returns how many. */
export async function seedQaRoutines(count: number, from = 0): Promise<number> {
  const start = Math.max(0, Math.min(SEED.length - 1, Math.floor(from) || 0));
  const pick = SEED.slice(start, start + Math.max(1, Math.floor(count) || 1));
  const n = pick.length;
  const ids = await exerciseIdsByName(pick.flatMap((r) => r.exercises));
  const routines: NewRoutine[] = pick.map((r) => ({
    name: r.name,
    dayType: r.dayType,
    exercises: r.exercises
      .map((x) => ids.get(x))
      .filter((id): id is string => typeof id === 'string')
      .map((exerciseId) => ({ exerciseId, sets: 3, repMin: 8, repMax: 12 })),
  }));
  await createFolderWithRoutines('My plan', routines);
  return n;
}
