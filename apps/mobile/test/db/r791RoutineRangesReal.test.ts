/**
 * R-791 (F254) against REAL SQLite (test/helpers/realDb.ts): a curl added to a routine now gets 8-12 under
 * Build muscle, a lateral raise keeps 10-15, and the same exercise added twice to one routine takes the range
 * the routine already has for it (so a row saved before the change never sits next to a different range).
 */
import { beforeEach, describe, expect, it } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';

const MEMBER: OnboardingInput = {
  name: 'Test Member',
  phoneE164: '+919876543210',
  goal: 'muscle',
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: 'Test Gym',
  bodyWeightKg: 78,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};

let db: RealDb;

beforeEach(async () => {
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
});

const idOf = (name: string) => db.all<{ id: string }>('SELECT id FROM exercises WHERE name = ?', [name])[0].id;
const rangeOf = (peId: string) =>
  db.all<{ rep_range_min: number; rep_range_max: number }>('SELECT rep_range_min, rep_range_max FROM plan_exercises WHERE id = ?', [peId])[0];

describe('R-791: routine rows get the new one-joint ranges', () => {
  it('a curl gets 8-12 and a lateral raise keeps 10-15 (Build muscle)', async () => {
    const r = await import('@/tracker/db/routineRepo');
    const day = await r.createRoutine({ name: 'Arms', dayType: 'pull', folderId: null });
    const curl = await r.addExerciseToRoutine(day, idOf('Dumbbell Curl'));
    const raise = await r.addExerciseToRoutine(day, idOf('Lateral Raise'));
    expect(rangeOf(curl)).toEqual({ rep_range_min: 8, rep_range_max: 12 });
    expect(rangeOf(raise)).toEqual({ rep_range_min: 10, rep_range_max: 15 });
  });

  it('the same exercise added again copies the range the routine already has for it', async () => {
    const r = await import('@/tracker/db/routineRepo');
    const day = await r.createRoutine({ name: 'Arms', dayType: 'pull', folderId: null });
    const first = await r.addExerciseToRoutine(day, idOf('Dumbbell Curl'));
    await r.updateRoutineExercise(first, { repRangeMin: 10, repRangeMax: 15 });
    const second = await r.addExerciseToRoutine(day, idOf('Dumbbell Curl'));
    expect(rangeOf(second)).toEqual({ rep_range_min: 10, rep_range_max: 15 });
    // A range given on purpose (the AI coach: "max 6") still wins.
    const third = await r.addExerciseToRoutine(day, idOf('Dumbbell Curl'), { repRangeMin: 5, repRangeMax: 6 });
    expect(rangeOf(third)).toEqual({ rep_range_min: 5, rep_range_max: 6 });
  });
  it('"Update routine" adding the same exercise again, and a swap to one already there, copy its range too', async () => {
    const r = await import('@/tracker/db/routineRepo');
    const day = await r.createRoutine({ name: 'Arms', dayType: 'pull', folderId: null });
    const curlId = idOf('Dumbbell Curl');
    const raiseId = idOf('Lateral Raise');
    const first = await r.addExerciseToRoutine(day, curlId);
    await r.updateRoutineExercise(first, { repRangeMin: 10, repRangeMax: 15 });
    await r.syncRoutineToWorkout(day, [
      { exerciseId: curlId, workingSets: 3 },
      { exerciseId: curlId, workingSets: 2 },
    ]);
    const rows = db.all<{ rep_range_min: number; rep_range_max: number }>(
      'SELECT rep_range_min, rep_range_max FROM plan_exercises WHERE plan_day_id = ? AND exercise_id = ? ORDER BY ex_order',
      [day, curlId],
    );
    expect(rows).toEqual([
      { rep_range_min: 10, rep_range_max: 15 },
      { rep_range_min: 10, rep_range_max: 15 },
    ]);
    const raise = await r.addExerciseToRoutine(day, raiseId);
    expect(await r.swapRoutineExerciseKeepingSets(raise, raiseId, curlId)).not.toBeNull();
    expect(rangeOf(raise)).toEqual({ rep_range_min: 10, rep_range_max: 15 });
  });
});
