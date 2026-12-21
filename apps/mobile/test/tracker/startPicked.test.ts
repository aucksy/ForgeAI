/**
 * F438 part A, task 1.5 (design D7): `startPicked` builds every card first, then opens the workout in one step,
 * against REAL SQL (test/helpers/realDb.ts).
 */
import { beforeEach, describe, expect, it } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp, type RealDb } from '../helpers/realDb';

const MEMBER: OnboardingInput = {
  name: 'Test Member',
  phoneE164: '+919876543210',
  goal: 'muscle',
  experience: 'beginner',
  age: 30,
  heightCm: 175,
  gymName: 'Test Gym',
  bodyWeightKg: 78,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};

let db: RealDb;
let ids: string[];

beforeEach(async () => {
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
  ids = db
    .all<{ id: string }>(
      "SELECT id FROM exercises WHERE equipment = 'barbell' AND (log_type IS NULL OR log_type = 'weight_reps') AND catalog_key IS NOT NULL ORDER BY name LIMIT 4",
    )
    .map((r) => r.id);
  expect(ids).toHaveLength(4);
});

async function store() {
  return (await import('@/tracker/store/activeWorkoutStore')).useActiveWorkout;
}
async function exercise(id: string) {
  const { getExerciseById } = await import('@/db/repos/exerciseRepo');
  return (await getExerciseById(id))!;
}

describe('startPicked', () => {
  it('start with picks: 4 exercises give 4 cards in pick order, 3 sets each, remembered like an empty workout', async () => {
    const aw = await store();
    const order = [ids[2], ids[0], ids[3], ids[1]];
    await aw.getState().startPicked(await Promise.all(order.map(exercise)));
    const s = aw.getState();
    expect(s.active).toBe(true);
    expect(s.exercises.map((e) => e.exerciseId)).toEqual(order);
    expect(s.exercises.every((e) => e.sets.length === 3)).toBe(true);
    expect(s.startedEmpty).toBe(true);
    expect(s.routineId).toBe('');
  });
  it('negative: start fails: a read that throws opens nothing and saves no workout', async () => {
    const aw = await store();
    const list = await Promise.all(ids.map(exercise));
    const realAll = db.getAllAsync.bind(db);
    const realFirst = db.getFirstAsync.bind(db);
    const refuse = async (): Promise<never> => {
      throw new Error('storage refused');
    };
    db.getAllAsync = refuse;
    db.getFirstAsync = refuse;
    try {
      await expect(aw.getState().startPicked(list)).rejects.toThrow('storage refused');
    } finally {
      db.getAllAsync = realAll;
      db.getFirstAsync = realFirst;
    }
    expect(aw.getState().active).toBe(false);
    expect(aw.getState().exercises).toEqual([]);
    expect(db.count('workout_sessions')).toBe(0);
  });
});
