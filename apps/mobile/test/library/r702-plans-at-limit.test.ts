/**
 * R-702 F293 (the owner's trust yes, 30 Nov 2026, item 18c), on a REAL database: a member on the free part who
 * already has 7 own exercises still gets a gym's plan opened whole (its routines' exercises never count, R-729).
 * R-729 (30 Nov 2026, D1): the member's OWN routine file is judged like typing the exercises by hand: at 7 it makes
 * the routines with what fits (none) and names the rest (test/plan/r729ExerciseLimit.test.ts has the question).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { MemberAccess } from '@forgeai/theme';
import type { OnboardingInput } from '@/onboarding/form';
import { bootRealApp } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

const h = vi.hoisted(() => ({ access: { all: true, why: 'off' } as MemberAccess, store: new Map<string, string>() }));

// AsyncStorage and the file system share one stub module (vitest.config.ts): both shapes here.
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

async function ownCount(): Promise<number> {
  const { getDb } = await import('@/db');
  const r = await getDb().getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM exercises WHERE catalog_key IS NULL AND muscles IS NOT NULL');
  return r?.n ?? 0;
}

/** A free member with 7 own exercises: the form's limit is reached. */
async function atLimit(): Promise<typeof import('@/cloud/limitsFlag')> {
  await bootRealApp();
  await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
  const { createCustomExercise } = await import('@/tracker/db/customExercise');
  for (let i = 1; i <= 7; i++) {
    await createCustomExercise(
      { name: `My Move ${i}`, logType: 'weight_reps', muscles: { primary: ['chest'], secondary: [] }, equipment: 'other', isCompound: false, incrementKg: 2.5, countsBodyweight: false },
      { uri: null, type: null },
    );
  }
  h.access = FREE;
  const f = await import('@/cloud/limitsFlag');
  expect(await f.reachedLimit('customExercises')).toBe(true);
  expect(await ownCount()).toBe(7);
  return f;
}

beforeEach(() => {
  vi.resetModules();
  h.access = { all: true, why: 'off' };
});

describe('R-702 F293: plans still open whole at the free limit', () => {
  it('R-729: a shared routine file at 7 own exercises makes the routines without the new ones and names them', async () => {
    const f = await atLimit();
    const { importRoutineFile } = await import('@/tracker/services/plansService');
    const { makeRoutineFile } = await import('@/tracker/plans/routineFile');
    const file = makeRoutineFile('From a friend', [
      { name: 'Upper', dayType: 'upper', exercises: [ex('Sender Only Press'), ex('Sender Only Row', { primary: ['lats'] })] as never },
    ]);
    const res = await importRoutineFile(file);
    expect(res.added).toEqual([]);
    expect(res.overLimit).toEqual(['Sender Only Press', 'Sender Only Row']);
    expect(res.skipped).toEqual([]);
    expect(await ownCount()).toBe(7);
    // The form's Save still asks: the limit is reached and stays reached.
    expect(await f.reachedLimit('customExercises')).toBe(true);
  });

  it("a gym's plan (the shared path gymPlansSync and gymWodSync use) makes every routine with all its exercises", async () => {
    await atLimit();
    const { resolveSharedRoutines } = await import('@/tracker/services/plansService');
    const out = await resolveSharedRoutines({
      routines: [
        { name: 'Gym Day A', dayType: 'full', exercises: [ex('Coach Sled Push', { logType: 'time', primary: ['quads'] }), ex('Coach Carry')] as never },
        { name: 'Gym Day B', dayType: 'full', exercises: [ex('Coach Carry')] as never },
      ],
    });
    expect(out.added).toEqual(['Coach Sled Push', 'Coach Carry']);
    expect(out.skipped).toEqual([]);
    expect(out.routines.map((r) => r.exercises.length)).toEqual([2, 1]);
    expect(await ownCount()).toBe(9);
  });

  it("R-729: the file path reads the limit's own count; the gym's plan path passes no limit", () => {
    const src = readFileSync(resolve(__dirname, '../../src/tracker/services/plansService.ts'), 'utf8');
    expect(src).not.toMatch(/limitsFlag|reachedLimit|limitsPrompt|explainLimit/);
    expect(src).toContain("import { exerciseQuestionFor, type ExerciseQuestion } from '@/plan/exerciseLimit';");
    expect(src).toContain('R-702 18c kept');
    for (const f of ['gymPlansSync.ts', 'gymWodSync.ts']) {
      const sync = readFileSync(resolve(__dirname, `../../src/tracker/services/${f}`), 'utf8');
      expect(sync).toMatch(/resolveSharedRoutines\((plan|wod)\.file\)/);
    }
  });
});
