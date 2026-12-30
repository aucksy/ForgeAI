/**
 * R-1277 (F8), against REAL SQLite: a shared routine has the rep ranges that the member sees on the routine's page. With
 * "Rep range" on Strength, the page shows 3–6 for the bench, so the text and the file say 3–6 too.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import type { RepRangeChoice } from '@/tracker/engine/repRanges';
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
  await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
});

const idOf = (name: string): string => db.all<{ id: string }>('SELECT id FROM exercises WHERE name = ?', [name])[0]!.id;

/** A routine with a bench (8 to 12 in its row) and a timed exercise, as the other member gets it. */
async function shared(choice: RepRangeChoice): Promise<{ bench: number[]; hold: number[]; ownHold: number[] }> {
  const r = await import('@/tracker/db/routineRepo');
  const day = await r.createRoutine({ name: 'Push 1', dayType: 'push', folderId: null });
  await r.addExerciseToRoutine(day, idOf('Barbell Bench Press'), { repRangeMin: 8, repRangeMax: 12 });
  const timed = db.all<{ id: string }>("SELECT id FROM exercises WHERE log_type = 'time' ORDER BY name LIMIT 1")[0]!.id;
  const row = await r.addExerciseToRoutine(day, timed, { repRangeMin: 1, repRangeMax: 1 });
  const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
  // The phone's own storage is not here (a native part): the choice stays in memory.
  useTrackerPrefs.persist.setOptions({ storage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } });
  useTrackerPrefs.getState().setRepRange(choice);
  const routine = (await r.getRoutine(day))!;
  const { sharedRoutinesOf } = await import('@/tracker/services/plansService');
  const [bench, hold] = (await sharedRoutinesOf([routine]))[0]!.exercises;
  const own = db.all<{ a: number; b: number }>('SELECT rep_range_min AS a, rep_range_max AS b FROM plan_exercises WHERE id = ?', [row])[0]!;
  return { bench: [bench!.repMin, bench!.repMax], hold: [hold!.repMin, hold!.repMax], ownHold: [own.a, own.b] };
}

describe('the rep range of a shared routine', () => {
  it('"Rep range" on Strength: the range of the routine page goes out', async () => {
    expect((await shared('strength')).bench).toEqual([3, 6]);
  });

  it('a timed exercise keeps its own row, as on the page', async () => {
    const s = await shared('strength');
    expect(s.hold).toEqual(s.ownHold);
  });

  it('"Match my goal": the routine\'s own range (green before and after)', async () => {
    expect((await shared('goal')).bench).toEqual([8, 12]);
  });
});
