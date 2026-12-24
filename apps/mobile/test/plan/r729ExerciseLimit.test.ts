/**
 * R-729 (F293, 30 Nov 2026), on a REAL database. Every way exercises of the member's own are made obeys Basic's 7
 * (docs/designs/R-729.md, the family of 8 ways):
 *  - a routine file a member opens: before anything is made, the app asks "This file has N new exercises" with how
 *    many fit; "Add routines" makes what fits (in file order) and leaves out the rest, named; "Not now" adds nothing;
 *  - a file that would pass Basic's 4 routines (R-721) is refused first, before any exercise is made;
 *  - a gym's plan and workout of the day open whole, and the exercises the gym's routines use never count toward
 *    the 7, except routines the member put into a gym folder (R-721's OWN_IN_GYM_KEY);
 *  - nothing a member already has is ever deleted; Plus (and the iPhone, where everything is open) is never asked.
 *
 * Written first as `it.fails` (G3, tests first); the build (G4) turned each back into a plain `it`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MemberAccess } from '@forgeai/theme';
import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

const h = vi.hoisted(() => ({ access: { all: true, why: 'off' } as MemberAccess, store: new Map<string, string>() }));

// AsyncStorage and the file system share one stub module (vitest.config.ts): both shapes here (as r702-plans-at-limit).
vi.mock('@react-native-async-storage/async-storage', () => ({
  documentDirectory: 'file:///docs/',
  cacheDirectory: 'file:///cache/',
  getInfoAsync: async () => ({ exists: false, size: 0 }),
  deleteAsync: async () => undefined,
  readDirectoryAsync: async () => [],
  default: {
    getItem: async (k: string) => h.store.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      h.store.set(k, v);
    },
    removeItem: async (k: string) => {
      h.store.delete(k);
    },
  },
}));

vi.mock('@/plan/memberPlanStore', () => ({ memberAccessNow: () => h.access }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: {}, isErrorWithCode: () => false, statusCodes: {} }));

const MEMBER: OnboardingInput = {
  name: 'Free Member',
  phoneE164: null,
  goal: 'general',
  experience: 'beginner',
  age: 25,
  heightCm: 170,
  gymName: '',
  bodyWeightKg: null,
  targets: { calorieTarget: 2200, proteinTargetG: 110, carbsTargetG: 280, fatTargetG: 70 },
};

const FREE: MemberAccess = { all: false, why: 'free', trialEndedOn: '2026-12-01', gymEnded: null };

const ex = (name: string, over: Record<string, unknown> = {}) => ({ name, catalogKey: null, logType: 'weight_reps', sets: 3, repMin: 8, repMax: 12, primary: ['chest'], ...over });

/** What the question got, and the answer to give. */
interface Asked {
  have: number;
  adding: number;
  room: number;
  names: string[];
}

async function db() {
  return (await import('@/db')).getDb();
}

async function ownCount(): Promise<number> {
  const r = await (await db()).getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM exercises WHERE catalog_key IS NULL AND muscles IS NOT NULL');
  return r?.n ?? 0;
}

async function folderCount(): Promise<number> {
  const r = await (await db()).getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM workout_plans');
  return r?.n ?? 0;
}

/** A member with `n` own exercises ("My Move 1".."n"), on Basic. */
async function memberWith(n: number): Promise<void> {
  await bootRealApp();
  await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
  const { createCustomExercise } = await import('@/tracker/db/customExercise');
  for (let i = 1; i <= n; i++) {
    await createCustomExercise(
      { name: `My Move ${i}`, logType: 'weight_reps', muscles: { primary: ['chest'], secondary: [] }, equipment: 'other', isCompound: false, incrementKg: 2.5, countsBodyweight: false },
      { uri: null, type: null },
    );
  }
  h.access = FREE;
  expect(await ownCount()).toBe(n);
}

/** importRoutineFile with the R-729 question (`askExercises`), read through the module. */
async function openFile(file: unknown, answer: boolean | null, asked: Asked[]): Promise<Record<string, unknown> | null> {
  const P = (await import('@/tracker/services/plansService')) as unknown as Record<string, (...a: unknown[]) => Promise<Record<string, unknown> | null>>;
  return P.importRoutineFile(file, {
    askExercises: async (q: Asked) => {
      asked.push(q);
      // Nothing is made while the question is open.
      expect(await ownCount()).toBe(q.have);
      return answer ?? false;
    },
  });
}

const fileOf = async (name: string, exercises: unknown[], routines = 1) => {
  const { makeRoutineFile } = await import('@/tracker/plans/routineFile');
  return makeRoutineFile(
    name,
    Array.from({ length: routines }, (_, i) => ({ name: `${name} ${i + 1}`, dayType: 'upper', exercises: exercises as never })),
  );
};

beforeEach(() => {
  vi.resetModules();
  h.access = { all: true, why: 'off' };
  h.store.clear();
});

describe('R-729: a routine file asks before it passes Basic\'s 7 exercises of your own', () => {
  it('5 own, a file with 4 new: asked with 2 that fit; "Add routines" makes 2 and leaves out 2, named', async () => {
    await memberWith(5);
    const asked: Asked[] = [];
    const file = await fileOf('From a friend', [ex('Cable Fly A'), ex('Cable Fly B'), ex('Pit Squat', { primary: ['quads'] }), ex('Hack Lunge', { primary: ['quads'] })]);
    const res = await openFile(file, true, asked);
    expect(asked).toEqual([{ have: 5, adding: 4, room: 2, names: ['Cable Fly A', 'Cable Fly B', 'Pit Squat', 'Hack Lunge'] }]);
    expect(res?.added).toEqual(['Cable Fly A', 'Cable Fly B']);
    expect(res?.overLimit).toEqual(['Pit Squat', 'Hack Lunge']);
    expect(await ownCount()).toBe(7);
    // The routine is made with what fits; the left-out moves are not in it.
    const rows = await (await db()).getAllAsync<{ name: string }>(
      'SELECT e.name FROM plan_exercises pe JOIN exercises e ON e.id = pe.exercise_id JOIN plan_days pd ON pd.id = pe.plan_day_id WHERE pd.name = ?',
      ['From a friend 1'],
    );
    expect(rows.map((r) => r.name).sort()).toEqual(['Cable Fly A', 'Cable Fly B']);
  });

  it('"Not now": nothing is made, no folder, no exercise', async () => {
    await memberWith(5);
    const folders = await folderCount();
    const asked: Asked[] = [];
    const file = await fileOf('From a friend', [ex('Cable Fly A'), ex('Cable Fly B'), ex('Pit Squat'), ex('Hack Lunge')]);
    const res = await openFile(file, false, asked);
    expect(asked).toHaveLength(1);
    expect(res).toBeNull();
    expect(await ownCount()).toBe(5);
    expect(await folderCount()).toBe(folders);
  });

  it('at 7 (none fit): asked with room 0; "Add routines" makes the routines with library moves only', async () => {
    await memberWith(7);
    const asked: Asked[] = [];
    const file = await fileOf('From a friend', [ex('Barbell Bench Press', { catalogKey: null }), ex('Cable Fly A'), ex('Pit Squat')]);
    const res = await openFile(file, true, asked);
    expect(asked).toEqual([{ have: 7, adding: 2, room: 0, names: ['Cable Fly A', 'Pit Squat'] }]);
    expect(res?.added).toEqual([]);
    expect(res?.overLimit).toEqual(['Cable Fly A', 'Pit Squat']);
    expect(await ownCount()).toBe(7);
  });

  it('a file whose moves are all in the library (or already yours) is never asked', async () => {
    await memberWith(7);
    const asked: Asked[] = [];
    const file = await fileOf('From a friend', [ex('Barbell Bench Press'), ex('My Move 3')]);
    const res = await openFile(file, false, asked);
    expect(asked).toEqual([]);
    expect(res?.added).toEqual([]);
    expect(await ownCount()).toBe(7);
  });

  it('Plus (and the iPhone, where everything is open): never asked, the file opens whole', async () => {
    await memberWith(7);
    h.access = { all: true, why: 'bought', option: 'yearly' } as MemberAccess;
    const asked: Asked[] = [];
    const file = await fileOf('From a friend', [ex('Cable Fly A'), ex('Pit Squat')]);
    const res = await openFile(file, false, asked);
    expect(asked).toEqual([]);
    expect(res?.added).toEqual(['Cable Fly A', 'Pit Squat']);
    expect(await ownCount()).toBe(9);
  });

  it('a file past Basic\'s 4 routines is refused FIRST: no question, no exercise left behind', async () => {
    await memberWith(3);
    const asked: Asked[] = [];
    const file = await fileOf('Big plan', [ex('Cable Fly A')], 5);
    const { isRoutineLimitError } = await import('@/plan/routineLimit');
    const err = await openFile(file, true, asked).then(
      () => null,
      (e: unknown) => e,
    );
    expect(isRoutineLimitError(err)).toBe(true);
    expect(asked).toEqual([]);
    expect(await ownCount()).toBe(3);
  });

  it('nothing the member already has is deleted: 9 own (made on Plus) stay 9 after a file on Basic', async () => {
    await memberWith(7);
    h.access = { all: true, why: 'bought', option: 'yearly' } as MemberAccess;
    await openFile(await fileOf('Old', [ex('Plus Move 1'), ex('Plus Move 2')]), true, []);
    h.access = FREE;
    await openFile(await fileOf('New', [ex('Barbell Bench Press')]), true, []);
    expect(await ownCount()).toBe(9);
  });
});

describe("R-729: the gym's exercises never count toward the 7", () => {
  const GYM = { fromGym: { gymId: 'g1', planId: 'p1', version: 1, gymName: 'Iron Gym', byName: null } };

  /** 7 own exercises; My Move 1-3 sit in a routine of a gym folder. Returns that routine's id. */
  async function threeInGym(): Promise<string> {
    await memberWith(7);
    const ids = await (await db()).getAllAsync<{ id: string }>("SELECT id FROM exercises WHERE name IN ('My Move 1', 'My Move 2', 'My Move 3') ORDER BY name");
    const { createFolderWithRoutines } = await import('@/tracker/db/folderRepo');
    const folder = await createFolderWithRoutines(
      'Iron Gym',
      [{ name: 'Gym Day', dayType: 'full', exercises: ids.map((r) => ({ exerciseId: r.id, sets: 3, repMin: 8, repMax: 12 })) }],
      { source: 'import', settings: GYM as never },
    );
    const day = await (await db()).getFirstAsync<{ id: string }>('SELECT id FROM plan_days WHERE plan_id = ?', [folder]);
    return day!.id;
  }

  it('7 own, 3 of them used by the gym\'s routine: the count is 4 and New exercise saves', async () => {
    await threeInGym();
    const { ownExerciseCount } = await import('@/plan/exerciseLimit');
    expect(await ownExerciseCount()).toBe(4);
    const { reachedLimit } = await import('@/cloud/limitsFlag');
    expect(await reachedLimit('customExercises')).toBe(false);
    const { ownExercisesNow } = await import('@/tracker/ownLimitNote');
    expect(await ownExercisesNow()).toBe(4);
  });

  it('a routine the member put into the gym folder (OWN_IN_GYM_KEY) does not free its exercises', async () => {
    const day = await threeInGym();
    const { OWN_IN_GYM_KEY } = await import('@/plan/routineLimit');
    await (await db()).runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [OWN_IN_GYM_KEY, JSON.stringify([day])]);
    const { ownExercisesNow } = await import('@/tracker/ownLimitNote');
    expect(await ownExercisesNow()).toBe(7);
  });

  it("a gym's plan (resolveSharedRoutines with no limit) still makes every routine whole at the limit (R-702 kept)", async () => {
    await memberWith(7);
    const { resolveSharedRoutines } = await import('@/tracker/services/plansService');
    const out = await resolveSharedRoutines({
      routines: [{ name: 'Gym Day A', dayType: 'full', exercises: [ex('Coach Sled Push', { logType: 'time', primary: ['quads'] }), ex('Coach Carry')] as never }],
    });
    expect(out.added).toEqual(['Coach Sled Push', 'Coach Carry']);
    expect(out.routines[0].exercises).toHaveLength(2);
  });
});

describe('R-729: the words (member-words; no "session", "volume" or "PR")', () => {
  const W = async () => (await import('@/plan/planWords')) as unknown as Record<string, (...a: unknown[]) => string>;

  it('the question', async () => {
    const w = await W();
    expect(w.exerciseFileTitle(4)).toBe('This file has 4 new exercises');
    expect(w.exerciseFileTitle(1)).toBe('This file has 1 new exercise');
    expect(w.exerciseFileBody({ have: 5, room: 2, over: 2 })).toBe(
      "On Basic you can have 7 exercises of your own (ones not in the app's list). You have 5, so 2 of these fit. Add the routines with the first 2 and leave out the rest? MettleUp Plus has no limit, and it is free through a gym that uses MettleUp.",
    );
    expect(w.exerciseFileBody({ have: 6, room: 1, over: 2 })).toBe(
      "On Basic you can have 7 exercises of your own (ones not in the app's list). You have 6, so 1 of these fits. Add the routines with the first one and leave out the rest? MettleUp Plus has no limit, and it is free through a gym that uses MettleUp.",
    );
    expect(w.exerciseFileBody({ have: 7, room: 0, over: 2 })).toBe(
      "On Basic you can have 7 exercises of your own (ones not in the app's list). You have 7, so none of these fit. Add the routines without them? MettleUp Plus has no limit, and it is free through a gym that uses MettleUp.",
    );
    expect(w.EXERCISE_FILE_YES ?? (w as unknown as Record<string, string>).EXERCISE_FILE_YES).toBe('Add routines');
  });

  it('the line in the "Routines added" notice', async () => {
    const w = await W();
    expect(w.overLimitLine(['Cable Fly', 'Hack Squat'])).toBe("Left out of the routines (over Basic's 7 exercises of your own): Cable Fly, Hack Squat.");
    for (const s of [w.exerciseFileTitle(3), w.exerciseFileBody({ have: 5, room: 2, over: 1 }), w.overLimitLine(['X'])]) {
      expect(s).not.toMatch(/\bsession|\bvolume|\bPR\b|upgrade|premium/i);
    }
  });
});

describe('R-729 family guard: every way an exercise of your own is made', () => {
  it("only the New exercise form, the member's file and the two gym syncs call createCustomExercise or resolveSharedRoutines", () => {
    const src = resolve(__dirname, '../../src');
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const n of readdirSync(dir)) {
        const p = join(dir, n);
        if (statSync(p).isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(n) && /\b(createCustomExercise|resolveSharedRoutines)\(/.test(readFileSync(p, 'utf8'))) hits.push(relative(src, p).replace(/\\/g, '/'));
      }
    };
    walk(src);
    // A new caller must ask (as the form and the file do) or be the gym's (its exercises never count). Add it here
    // only with that decided (docs/designs/R-729.md section 2).
    expect(hits.sort()).toEqual([
      'app/library/new.tsx',
      'tracker/db/customExercise.ts',
      'tracker/services/gymPlansSync.ts',
      'tracker/services/gymWodSync.ts',
      'tracker/services/plansService.ts',
    ]);
  });
});

describe('F597: an own exercise that the library now has takes no free place', () => {
  async function makeOwn(name: string): Promise<void> {
    const { createCustomExercise } = await import('@/tracker/db/customExercise');
    await createCustomExercise(
      { name, logType: 'weight_reps', muscles: { primary: ['quads'], secondary: [] }, equipment: 'other', isCompound: true, incrementKg: 2.5, countsBodyweight: false },
      { uri: null, type: null },
    );
  }
  /** The library has no row of that name on this phone: the member's own one was there first. */
  const noLibraryRow = async () => (await db()).runAsync("DELETE FROM exercises WHERE catalog_key = 'pendulum_squat'");

  it('an own exercise with a library name takes no free place', async () => {
    for (const name of ['Pendulum Squat', 'pendulum squat']) {
      await memberWith(0);
      await noLibraryRow();
      await makeOwn(name);
      await makeOwn('My Row');
      const { ownExerciseCount } = await import('@/plan/exerciseLimit');
      expect(await ownExerciseCount(), name).toBe(1);
    }
  });

  it('a routine file with one new exercise is not asked at 7 own, one of them "Pendulum Squat"', async () => {
    await memberWith(6);
    await noLibraryRow();
    await makeOwn('Pendulum Squat');
    expect(await ownCount()).toBe(7);
    const asked: Asked[] = [];
    const res = await openFile(await fileOf('From a friend', [ex('Barbell Bench Press', { catalogKey: null }), ex('Cable Fly A')]), false, asked);
    expect(asked).toEqual([]);
    expect(res?.added).toEqual(['Cable Fly A']);
    expect(await ownCount()).toBe(8);
  });
});
