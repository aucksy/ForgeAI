/**
 * R-698 part 2 (H2 = a, owner 5 Dec 2026): cards with NO routine row - an empty workout's cards, a move added on
 * the spot to a routine's workout - get a Target that aims one step past last time, from the same workouts the
 * card's PREVIOUS column reads. Against REAL SQL (test/helpers/realDb.ts), synthetic history only.
 *
 * Rows of docs/designs/R-698-examples.md: T1 (empty workout), T2 (added to a routine), M1 (a second card of a
 * lift), E1 (correcting: none), R1 (the workout's routine scope), N (never done: none).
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
  const { setDisplayUnits } = await import('@/lib/units');
  setDisplayUnits('metric');
  const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
  useTrackerPrefs.getState().setPreviousFrom('any');
});

const idOf = (name: string) => db.all<{ id: string }>('SELECT id FROM exercises WHERE name = ?', [name])[0].id;

/** One past workout of one lift; `card` numbers the card among that workout's cards of the lift. */
async function logged(exerciseId: string, daysAgo: number, rows: [number, number][], opts: { routineId?: string; card?: number } = {}): Promise<string> {
  const { createSession } = await import('@/db/repos/workoutRepo');
  const { addSetsWithMeta } = await import('@/tracker/db/trackerSets');
  const { getDb } = await import('@/db');
  const { toISO } = await import('@/lib/date');
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  const s = await createSession({ dateISO: toISO(d), dayType: 'push', source: 'manual', startedAt: d.getTime() });
  await addSetsWithMeta(s.id, rows.map(([weightKg, reps]) => ({ exerciseId, weightKg, reps, isWarmup: false })));
  if (opts.routineId) await getDb().runAsync('UPDATE workout_sessions SET routine_id = ? WHERE id = ?', [opts.routineId, s.id]);
  if (opts.card != null) await getDb().runAsync('UPDATE set_entries SET card_index = ? WHERE session_id = ? AND exercise_id = ?', [opts.card, s.id, exerciseId]);
  return s.id;
}

async function routine(name: string, ids: string[]): Promise<string> {
  const r = await import('@/tracker/db/routineRepo');
  const day = await r.createRoutine({ name, dayType: 'push' });
  for (const id of ids) await r.addExerciseToRoutine(day, id, { targetSets: 3, repRangeMin: 6, repRangeMax: 10 });
  return day;
}

async function store() {
  return (await import('@/tracker/store/activeWorkoutStore')).useActiveWorkout;
}

async function add(name: string): Promise<void> {
  const { getExerciseById } = await import('@/db/repos/exerciseRepo');
  await (await store()).getState().addExercise((await getExerciseById(idOf(name)))!);
}

/** The Targets the workout screen asks for now (the same query `active.tsx` builds). */
async function targetsNow(opts: { correcting?: boolean } = {}) {
  const aw = await store();
  const { isCorrecting, historyRoutineOf } = await import('@/tracker/store/activeWorkoutStore');
  const { loadTargets, targetQuery, useTargets } = await import('@/tracker/store/targetStore');
  const st = aw.getState();
  const loose = opts.correcting ? false : !isCorrecting(st);
  await loadTargets(targetQuery(st.planDayId, st.exercises, { easy: false, effort: false, historyRoutineId: historyRoutineOf(st), loose }));
  return useTargets.getState().targets;
}

const cardOf = async (i: number) => (await store()).getState().exercises[i];

describe('R-698 H2: an empty workout', () => {
  it.fails('T1: Bench 60 x 8, 8, 8 last time -> the added card aims 60 kg x 9, 9, 9', async () => {
    await logged(idOf('Barbell Bench Press'), 3, [[60, 8], [60, 8], [60, 8]]);
    (await store()).getState().startEmpty();
    await add('Barbell Bench Press');
    const t = (await targetsNow()).get((await cardOf(0)).key);
    expect(t?.targetWeightKg).toBe(60);
    expect(t?.setGoals).toEqual([9, 9, 9]);
  });

  it('N: a move never done anywhere gets no Target (the card stays as today)', async () => {
    (await store()).getState().startEmpty();
    await add('Barbell Bench Press');
    expect((await targetsNow()).get((await cardOf(0)).key)).toBeUndefined();
  });

  it.fails('M1: a second Bench card reads last time\'s second card (40 x 12, 12), never the main card\'s 60 kg', async () => {
    const bench = idOf('Barbell Bench Press');
    const s = await logged(bench, 3, [[60, 8], [60, 8], [60, 8]]);
    const { addSetsWithMeta } = await import('@/tracker/db/trackerSets');
    const { getDb } = await import('@/db');
    await addSetsWithMeta(s, [{ exerciseId: bench, weightKg: 40, reps: 12, isWarmup: false }, { exerciseId: bench, weightKg: 40, reps: 12, isWarmup: false }]);
    await getDb().runAsync('UPDATE set_entries SET card_index = 1 WHERE session_id = ? AND weight_kg = 40', [s]);
    (await store()).getState().startEmpty();
    await add('Barbell Bench Press');
    await add('Barbell Bench Press');
    const map = await targetsNow();
    expect(map.get((await cardOf(0)).key)?.targetWeightKg).toBe(60);
    const second = map.get((await cardOf(1)).key);
    expect(second?.targetWeightKg).not.toBe(60);
    expect(second?.last?.weightKg).toBe(40);
  });

  it('E1: while correcting (a saved or past workout) no card with no routine row gets a Target', async () => {
    await logged(idOf('Barbell Bench Press'), 3, [[60, 8], [60, 8], [60, 8]]);
    (await store()).getState().startEmpty();
    await add('Barbell Bench Press');
    expect((await targetsNow({ correcting: true })).size).toBe(0);
  });
});

describe('R-698 H2: a move added on the spot to a routine\'s workout', () => {
  it.fails('T2: Squat is the routine\'s, Bench is added: both get a Target (Bench 60 x 9, 9, 9)', async () => {
    const squat = idOf('Barbell Squat');
    const bench = idOf('Barbell Bench Press');
    const day = await routine('Legs A', [squat]);
    await logged(squat, 4, [[100, 6], [100, 6], [100, 6]], { routineId: day });
    await logged(bench, 3, [[60, 8], [60, 8], [60, 8]]);
    await (await store()).getState().startFromPlanDay(day);
    await add('Barbell Bench Press');
    const map = await targetsNow();
    const cards = (await store()).getState().exercises;
    const sq = cards.find((c) => c.exerciseId === squat)!;
    const be = cards.find((c) => c.exerciseId === bench)!;
    expect(map.get(sq.key)).toBeDefined();
    expect(map.get(be.key)?.targetWeightKg).toBe(60);
    expect(map.get(be.key)?.setGoals).toEqual([9, 9, 9]);
  });

  it.fails('R1: under "Same routine" the added card reads this routine\'s workouts (60 kg here), like PREVIOUS', async () => {
    const squat = idOf('Barbell Squat');
    const bench = idOf('Barbell Bench Press');
    const day = await routine('Push A', [squat]);
    const other = await routine('Push B', [bench]);
    await logged(bench, 6, [[60, 8], [60, 8], [60, 8]], { routineId: day });
    await logged(bench, 2, [[80, 8], [80, 8], [80, 8]], { routineId: other });
    const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
    useTrackerPrefs.getState().setPreviousFrom('routine');
    await (await store()).getState().startFromPlanDay(day);
    await add('Barbell Bench Press');
    const be = (await store()).getState().exercises.find((c) => c.exerciseId === bench)!;
    expect((await targetsNow()).get(be.key)?.targetWeightKg).toBe(60);
  });
});
