/**
 * R-1143 part C: the kg that the phone sends for gym mates and for the trainer counts as the member's own phone does
 * (`barSetKg`): two dumbbells count two times, a warm-up and the body weight never count. On a real SQLite. A failed
 * read of the exercises or of their counting stops the send, so a half count never leaves the phone.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import { CATALOG } from '@/tracker/catalog/catalogData';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

const h = vi.hoisted(() => ({ mem: new Map<string, string>(), fail: '', reads: 0, failAt: 0 }));
// AsyncStorage and the phone's file package share one stub module (vitest.config.ts): both shapes here.
vi.mock('@react-native-async-storage/async-storage', () => ({
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  default: {
    getItem: async (k: string) => h.mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void h.mem.set(k, v),
    removeItem: async (k: string) => void h.mem.delete(k),
  },
}));
vi.mock('@/store/chatStore', () => ({ useChat: { getState: () => ({ load: async () => undefined }) } }));
vi.mock('@/cloud/sync', () => ({ maybeSync: async () => undefined }));
// The gym's server is never asked here.
vi.mock('@/shop/gymApi', () => ({
  apiMemberJoinDay: async () => ({ ok: false, missing: true }),
  apiAutoReminders: async () => ({ ok: false, missing: true }),
  apiMembership: async () => ({ ok: false, missing: true }),
}));

/** The two reads can fail, around the real modules of THIS start of the app (as in slowGymStop.test.ts). */
function wrapReads(): void {
  vi.doMock('@/tracker/db/exerciseInfo', async (orig) => {
    const real = (await orig()) as typeof import('@/tracker/db/exerciseInfo');
    return {
      ...real,
      getTrackerExercisesByIds: async (ids: readonly string[]) => {
        h.reads += 1;
        if (h.fail === 'exercises' || h.reads === h.failAt) throw new Error('the exercises could not be read');
        return real.getTrackerExercisesByIds(ids);
      },
    };
  });
  vi.doMock('@/tracker/services/volumeService', async (orig) => {
    const real = (await orig()) as typeof import('@/tracker/services/volumeService');
    return {
      ...real,
      getSetModesForSessions: async (ids: readonly string[]) => {
        if (h.fail === 'counting') throw new Error('the counting could not be read');
        return real.getSetModesForSessions(ids);
      },
    };
  });
}

const MEMBER: OnboardingInput = {
  name: 'Test Member',
  phoneE164: '+919876543210',
  goal: 'muscle',
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: 'Test Gym',
  bodyWeightKg: 80,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};
const PAIR = CATALOG.find((e) => e.loadMode === 'both')!.key;

let db: RealDb;
let n = 0;
let today = '';

const idOf = (key: string): string => db.all<{ id: string }>('SELECT id FROM exercises WHERE catalog_key = ?', [key])[0]!.id;

/** One finished workout of this day: 3 working sets of 10, and a warm-up of 10 with the same weight when asked. */
function workout(key: string, kg: number, warmup = false): string {
  n += 1;
  const id = `s${n}`;
  const at = Date.parse(`${today}T10:00:00Z`) + n * 60_000;
  db.raw.run("INSERT INTO workout_sessions(id, date_iso, started_at, ended_at, day_type, source) VALUES(?, ?, ?, ?, 'pull', 'manual')", [id, today, at, at + 1_800_000]);
  for (let i = 1; i <= (warmup ? 4 : 3); i += 1) {
    db.raw.run('INSERT INTO set_entries(id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup) VALUES(?, ?, ?, ?, ?, 10, ?)', [
      `${id}-${i}`,
      id,
      idOf(key),
      i,
      kg,
      warmup && i === 1 ? 1 : 0,
    ]);
  }
  return id;
}

async function mateKg(): Promise<Record<string, number>> {
  const { buildMateShare } = await import('@/shop/mateSync');
  return Object.fromEntries((await buildMateShare(today)).workouts.map((w) => [w.id, w.kg]));
}
async function weekKg(): Promise<number> {
  const { buildSummary } = await import('@/shop/trainerSync');
  const { addDays } = await import('@/lib/date');
  return (await buildSummary(addDays(today, -200))).weeks[0]!.kg;
}
async function ownKg(): Promise<number[]> {
  const { getSessionTotalsBetween } = await import('@/tracker/services/volumeService');
  return (await getSessionTotalsBetween(today, today)).map((t) => t.volumeKg);
}

beforeEach(async () => {
  h.mem.clear();
  h.fail = '';
  h.reads = 0;
  h.failAt = 0;
  n = 0;
  wrapReads();
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
  today = (await import('@/lib/date')).todayISO();
});

describe('the kg for gym mates and trainers counts as the phone does', () => {
  it('two dumbbells of 10 kg, 3 sets of 10: 600 kg for all three', async () => {
    const id = workout(PAIR, 10);
    expect(await mateKg()).toEqual({ [id]: 600 });
    expect(await weekKg()).toBe(600);
    expect(await ownKg()).toEqual([600]);
  });

  it('a warm-up adds nothing', async () => {
    const id = workout(PAIR, 10, true);
    expect(await mateKg()).toEqual({ [id]: 600 });
    expect(await weekKg()).toBe(600);
  });

  it('the member changed the counting: the old workout keeps 600, the next one counts one time', async () => {
    const old = workout(PAIR, 10);
    const { setExerciseLoadMode } = await import('@/tracker/db/exerciseInfo');
    await setExerciseLoadMode(idOf(PAIR), 'one');
    const next = workout(PAIR, 10);
    expect(await mateKg()).toEqual({ [old]: 600, [next]: 300 });
    expect(await weekKg()).toBe(900);
  });

  it('still works: pull-ups share no body weight, though the own total has it', async () => {
    const id = workout('pull_up', 0);
    expect((await ownKg())[0]).toBeGreaterThan(0);
    expect(await mateKg()).toEqual({ [id]: 0 });
    expect(await weekKg()).toBe(0);
  });

  it('the best set stays as the member typed it', async () => {
    workout(PAIR, 10);
    const { buildMateShare } = await import('@/shop/mateSync');
    expect((await buildMateShare(today)).workouts[0]!.ex[0]).toMatchObject({ w: 10, r: 10 });
  });
});

describe('a failed read on the phone sends nothing', () => {
  it('the exercises cannot be read', async () => {
    workout(PAIR, 10);
    h.fail = 'exercises';
    await expect(mateKg()).rejects.toThrow(/exercises could not be read/);
    await expect(weekKg()).rejects.toThrow(/exercises could not be read/);
  });

  it('only the last read of the exercises fails (the one for the kg): nothing is sent, not 0 and not a half count', async () => {
    workout(PAIR, 10);
    await mateKg(); // the reads that the phone keeps are done now, so the next two runs read the same things
    h.reads = 0;
    await mateKg();
    h.failAt = h.reads;
    expect(h.failAt).toBeGreaterThan(0);
    h.reads = 0;
    await expect(mateKg()).rejects.toThrow(/exercises could not be read/);
  });

  it('the same for the trainer: the first read of the exercises (the one for the kg) fails', async () => {
    workout(PAIR, 10);
    expect(await weekKg()).toBe(600);
    h.reads = 0;
    h.failAt = 1;
    await expect(weekKg()).rejects.toThrow(/exercises could not be read/);
  });

  it('the counting cannot be read', async () => {
    workout(PAIR, 10);
    h.fail = 'counting';
    await expect(mateKg()).rejects.toThrow(/counting could not be read/);
  });
});
