/**
 * R-1157: the leaderboard shows the kg you lift. Against REAL SQL (test/helpers/realDb.ts): a member of 70 kg
 * logs four days, each through the app's own workout store. The leaderboard counts the weight on the bar, the
 * dumbbells, the machine or the belt; the member's own totals (Profile, history, reports) stay as they are.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { addDays, todayISO } from '@/lib/date';
import type { OnboardingInput } from '@/onboarding/form';
import { boardDays, boardFromDay } from '@/shop/leaderboard';
import { bootRealApp, type RealDb } from '../helpers/realDb';

const MEMBER: OnboardingInput = {
  name: 'Test Member',
  phoneE164: '+919876500157',
  goal: 'muscle',
  experience: 'beginner',
  age: 30,
  heightCm: 175,
  gymName: 'Test Gym',
  bodyWeightKg: 70,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};

type Logged = { key: string; w: number | null; r?: number; sec?: number; warmup?: boolean };

const PUSH: Logged[] = [
  { key: 'barbell_bench_press', w: 60, r: 8, warmup: true },
  { key: 'incline_dumbbell_press', w: 20, r: 10 },
  { key: 'chest_dip', w: null, r: 10 },
  { key: 'triceps_pushdown', w: 25, r: 12 },
];
const PULL: Logged[] = [
  { key: 'weighted_pull_up', w: 10, r: 6, warmup: true },
  { key: 'barbell_row', w: 50, r: 10 },
  { key: 'dumbbell_curl', w: 12, r: 10 },
];
/** 20 kg of help, as the member types it; it is stored below zero. */
const ASSISTED: Logged[] = [
  { key: 'assisted_pull_up', w: 20, r: 8 },
  { key: 'lat_pulldown', w: 45, r: 10, warmup: true },
];
const BODY: Logged[] = [
  { key: 'pull_up', w: null, r: 8 },
  { key: 'push_up', w: null, r: 15 },
  { key: 'plank', w: null, sec: 60 },
];

let db: RealDb;

beforeEach(async () => {
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
  const { setDisplayUnits } = await import('@/lib/units');
  setDisplayUnits('metric');
});

/** One finished workout, three working sets of each exercise, on the day `daysAgo` days before this one. */
async function log(day: Logged[], daysAgo: number): Promise<string> {
  const { useActiveWorkout: aw } = await import('@/tracker/store/activeWorkoutStore');
  const { getExerciseById } = await import('@/db/repos/exerciseRepo');
  aw.getState().startEmpty();
  for (const e of day) {
    const id = db.all<{ id: string }>('SELECT id FROM exercises WHERE catalog_key = ?', [e.key])[0]?.id;
    expect(id, e.key).toBeTruthy();
    await aw.getState().addExercise((await getExerciseById(id!))!);
    const card = () => aw.getState().exercises.find((x) => x.exerciseId === id)!;
    const want = e.warmup ? 4 : 3;
    while (card().sets.length < want) aw.getState().addSet(card().key);
    while (card().sets.length > want) aw.getState().removeSet(card().key, card().sets.at(-1)!.key);
    if (e.warmup) aw.getState().toggleWarmup(card().key, card().sets[0]!.key);
    for (const row of [...card().sets]) {
      aw.getState().updateSet(card().key, row.key, row.isWarmup ? { weightKg: 20, reps: 10 } : { weightKg: e.w, reps: e.r ?? null, ...(e.sec ? { durationSec: e.sec } : {}) });
      aw.getState().toggleDone(card().key, row.key);
    }
  }
  const id = await aw.getState().finish(null);
  expect(id).toBeTruthy();
  db.raw.run('UPDATE workout_sessions SET date_iso = ? WHERE id = ?', [addDays(todayISO(), -daysAgo), id!]);
  return id!;
}

async function board() {
  const { getLiftedTotalsBetween } = await import('@/tracker/services/volumeService');
  const today = todayISO();
  return boardDays(await getLiftedTotalsBetween(boardFromDay(today), today), today);
}

const ago = (n: number): string => addDays(todayISO(), -n);

describe('the leaderboard shows the kg you lift', () => {
  it('(a) push 3,540, pull 2,400, assisted 1,350, body-weight only 0 kg: each day is 1 workout', async () => {
    await log(PUSH, 4);
    await log(PULL, 3);
    await log(ASSISTED, 2);
    await log(BODY, 1);
    expect(await board()).toEqual([
      { d: ago(4), w: 1, kg: 3540 },
      { d: ago(3), w: 1, kg: 2400 },
      { d: ago(2), w: 1, kg: 1350 },
      { d: ago(1), w: 1, kg: 0 },
    ]);
  });

  it('(b) still works: the member\'s own totals are 5,640, 3,660, 2,550 and 1,680 kg', async () => {
    await log(PUSH, 4);
    await log(PULL, 3);
    await log(ASSISTED, 2);
    await log(BODY, 1);
    const { getSessionTotalsBetween } = await import('@/tracker/services/volumeService');
    expect(db.all<{ w: number }>('SELECT DISTINCT weight_kg AS w FROM set_entries WHERE weight_kg < 0')).toEqual([{ w: -20 }]);
    const own = await getSessionTotalsBetween(ago(4), ago(1));
    expect(own.sort((a, b) => (a.dateISO < b.dateISO ? -1 : 1)).map((t) => t.volumeKg)).toEqual([5640, 3660, 2550, 1680]);
  });

  it('(c) a deleted workout leaves the answer', async () => {
    await log(PUSH, 4);
    const pull = await log(PULL, 3);
    const { deleteSession } = await import('@/db/repos/workoutRepo');
    await deleteSession(pull);
    expect(await board()).toEqual([{ d: ago(4), w: 1, kg: 3540 }]);
  });

  it('(d) a workout with only warm-ups is not in the answer', async () => {
    const id = await log([PUSH[0]!], 2);
    // The app does not save a workout of warm-ups only; an old or imported log can hold one.
    db.raw.run('UPDATE set_entries SET is_warmup = 1 WHERE session_id = ?', [id]);
    const { getLiftedTotalsBetween } = await import('@/tracker/services/volumeService');
    expect(await getLiftedTotalsBetween(ago(30), ago(0))).toEqual([]);
  });

  it('(e) one side at a time counts both sides, and a corrected set counts with its new numbers', async () => {
    const id = await log([{ key: 'cable_woodchop', w: 15, r: 10 }], 2);
    expect(await board()).toEqual([{ d: ago(2), w: 1, kg: 900 }]);
    const first = db.all<{ id: string }>('SELECT id FROM set_entries WHERE session_id = ? ORDER BY set_number LIMIT 1', [id])[0]!.id;
    db.raw.run('UPDATE set_entries SET weight_kg = 20 WHERE id = ?', [first]);
    expect(await board()).toEqual([{ d: ago(2), w: 1, kg: 1000 }]);
  });

  it('(f) the member changed how the dumbbells count: the old day keeps its kg, the next day counts one time', async () => {
    await log([{ key: 'dumbbell_curl', w: 10, r: 10 }], 3);
    const { setExerciseLoadMode } = await import('@/tracker/db/exerciseInfo');
    await setExerciseLoadMode(db.all<{ id: string }>("SELECT id FROM exercises WHERE catalog_key = 'dumbbell_curl'")[0]!.id, 'one');
    await log([{ key: 'dumbbell_curl', w: 10, r: 10 }], 2);
    expect(await board()).toEqual([
      { d: ago(3), w: 1, kg: 600 },
      { d: ago(2), w: 1, kg: 300 },
    ]);
  });
});
