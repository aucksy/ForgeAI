/**
 * R-1405: which workouts count for Plus for life when the app itself makes them, on real SQL: the workout is started, logged
 * and saved by the app's own store (activeWorkoutStore), the watch's set by its own way in (restDoneRun.tickFromWatch) and the
 * import by the app's own reader (hevyImport). Then the app's own count (plusForLifeRead) reads the database. The clock is
 * a pretend one, so a start never depends on the moment of the run. Rows made by hand: plusForLifeRead.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
const BENCH = 'Barbell Bench Press';
const SINCE = '2026-12-01';
/** 28 December, 14:07:33.345 on the phone: like most starts, not on a whole second. */
const NOW = new Date(2026, 11, 28, 14, 7, 33, 345).getTime();

let db: RealDb;
let store: typeof import('@/tracker/store/activeWorkoutStore').useActiveWorkout;

const counted = async (): Promise<string[]> => (await (await import('@/plan/plusForLifeRead')).readLifeRows(SINCE, null)).map((r) => r.id);
const later = (minutes: number): void => void vi.setSystemTime(Date.now() + minutes * 60_000);
const startOf = (id: string): number => db.all<{ started_at: number }>('SELECT started_at FROM workout_sessions WHERE id = ?', [id])[0].started_at;
async function addBench(): Promise<{ ex: string; set: string }> {
  const { getExerciseById } = await import('@/db/repos/exerciseRepo');
  const id = db.all<{ id: string }>('SELECT id FROM exercises WHERE name = ?', [BENCH])[0].id;
  await store.getState().addExercise((await getExerciseById(id))!);
  const card = store.getState().exercises[0];
  return { ex: card.key, set: card.sets[0].key };
}
/** Type 60 kg x 8 on the phone and tick it. */
function tickOnPhone(at: { ex: string; set: string }): void {
  store.getState().updateSet(at.ex, at.set, { weightKg: 60, reps: 8 });
  store.getState().toggleDone(at.ex, at.set);
}
/** One workout done live in the app, with a set ticked on the phone. */
async function live(): Promise<string> {
  store.getState().startEmpty();
  tickOnPhone(await addBench());
  later(30);
  const id = await store.getState().finish(null);
  later(60);
  return id!;
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  db = await bootRealApp();
  await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
  store = (await import('@/tracker/store/activeWorkoutStore')).useActiveWorkout;
});
afterEach(() => {
  vi.useRealTimers();
});

describe('a workout with sets logged on the watch', () => {
  it('counts like any other live workout, also when each of its sets came from the watch', async () => {
    const { tickFromWatch } = await import('@/tracker/services/restDoneRun');
    const phone = await live();
    store.getState().startEmpty();
    const at = await addBench();
    expect(tickFromWatch(at.ex, at.set, { w: 62.5, r: 8, rpe: null, unit: 'kg' }, null, Date.now())).toBeNull();
    later(30);
    const watch = (await store.getState().finish(null))!;
    expect(db.all('SELECT weight_kg, reps FROM set_entries WHERE session_id = ?', [watch])).toEqual([{ weight_kg: 62.5, reps: 8 }]);
    expect(await counted()).toEqual([phone, watch]);
  });
});

describe('typed-in past workouts do not count', () => {
  /** The form "Log a past workout" and its save. */
  async function past(dateISO: string, hour: number, minute: number): Promise<string> {
    expect(store.getState().startPastWorkout({ dateISO, hour, minute, minutes: 45 })).toBeNull();
    const at = await addBench();
    store.getState().updateSet(at.ex, at.set, { weightKg: 60, reps: 8 });
    return (await store.getState().saveEdits())!;
  }

  it('4 workouts from "Log a past workout" give nothing; a live one next to them counts', async () => {
    for (const [day, hour, minute] of [['2026-12-24', 7, 0], ['2026-12-25', 18, 30], ['2026-12-26', 6, 59], ['2026-12-28', 9, 1]] as const) {
      expect(await past(day, hour, minute)).toBeTruthy();
    }
    expect(db.count('workout_sessions', "source = 'manual' AND ended_at IS NOT NULL")).toBe(4);
    expect(db.count('set_entries', 'is_warmup = 0')).toBe(4);
    expect(await counted()).toEqual([]);
    const id = await live();
    expect(await counted()).toEqual([id]);
  });

  it('a workout whose start time is changed by hand does not count any more', async () => {
    const kept = await live();
    const moved = await live();
    expect(await counted()).toEqual([kept, moved]);
    const { getSessionDetail } = await import('@/db/repos/workoutRepo');
    await store.getState().startEditingSession((await getSessionDetail(moved))!);
    expect(store.getState().setEditStartTime(6, 15)).toBeNull();
    expect(await store.getState().saveEdits()).toBe(moved);
    expect(startOf(moved)).toBe(new Date(2026, 11, 28, 6, 15).getTime() + 1);
    expect(await counted()).toEqual([kept]);
  });
});

describe('demo and thrown-away workouts do not count', () => {
  it('a workout with a ticked set that is thrown away leaves nothing to count', async () => {
    const id = await live();
    store.getState().startEmpty();
    tickOnPhone(await addBench());
    later(20);
    await store.getState().discard();
    expect(store.getState().active).toBe(false);
    expect(await counted()).toEqual([id]);
    // The next one is a workout of its own: the thrown-away one is not in it.
    const next = await live();
    expect(await counted()).toEqual([id, next]);
  });
});

describe('repeating an imported workout counts', () => {
  it('the import does not count; its repeat, done live, does', async () => {
    const { parseHevyBase64, runImport } = await import('@/tracker/services/hevyImport');
    const csv = [
      'title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe',
      `"Push","20 Dec 2026, 18:00","20 Dec 2026, 19:00","","${BENCH}",,"",0,"normal",85,5,,,`,
    ].join('\n');
    await runImport(parseHevyBase64(Buffer.from(csv, 'utf8').toString('base64')), { mode: 'merge' });
    const [imported] = db.all<{ id: string }>('SELECT id FROM workout_sessions');
    expect(await counted()).toEqual([]);

    const { getSessionDetail } = await import('@/db/repos/workoutRepo');
    await store.getState().startFromSession((await getSessionDetail(imported.id))!);
    const card = store.getState().exercises[0];
    expect(card.name).toBe(BENCH);
    tickOnPhone({ ex: card.key, set: card.sets[0].key });
    later(30);
    const repeat = (await store.getState().finish(null))!;
    expect(repeat).not.toBe(imported.id);
    expect(await counted()).toEqual([repeat]);
  });
});
