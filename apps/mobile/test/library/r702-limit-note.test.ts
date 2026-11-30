/**
 * R-702 H1 (the owner's trust yes, 30 Nov 2026, item 18a), on a REAL database: New exercise says the free limit at
 * the top, before the member types: "You have 7 exercises of your own. On Basic you can have 7." Only on the free part with
 * 7 or more own exercises; never when everything is open, never below 7, never when editing.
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
const SRC = (p: string): string => readFileSync(resolve(__dirname, '../../src', p), 'utf8');

async function withOwn(n: number): Promise<typeof import('@/tracker/ownLimitNote')> {
  await bootRealApp();
  await (await import('@/onboarding/db/dataActions')).completeOnboarding(MEMBER);
  const { createCustomExercise } = await import('@/tracker/db/customExercise');
  for (let i = 1; i <= n; i++) {
    await createCustomExercise(
      { name: `My Move ${i}`, logType: 'weight_reps', muscles: { primary: ['chest'], secondary: [] }, equipment: 'other', isCompound: false, incrementKg: 2.5, countsBodyweight: false },
      { uri: null, type: null },
    );
  }
  return import('@/tracker/ownLimitNote');
}

beforeEach(() => {
  vi.resetModules();
  h.access = { all: true, why: 'off' };
});

describe('R-702 18a: the words', () => {
  it('says the real count and the free number, in the agreed words', async () => {
    const { ownLimitWords } = await import('@/tracker/ownLimitNote');
    expect(ownLimitWords(7)).toBe('You have 7 exercises of your own. On Basic you can have 7.');
    expect(ownLimitWords(9)).toBe('You have 9 exercises of your own. On Basic you can have 7.');
    // Never says fewer than the limit (it only shows once the limit is reached).
    expect(ownLimitWords(3)).toBe('You have 7 exercises of your own. On Basic you can have 7.');
  });

  it('counts own exercises exactly as the limit does (R-729: both read src/plan/exerciseLimit.ts)', async () => {
    for (const f of ['cloud/limitsFlag.ts', 'tracker/ownLimitNote.ts']) {
      expect(SRC(f)).toContain("import { ownExerciseCount } from '@/plan/exerciseLimit';");
      expect(SRC(f)).not.toMatch(/FROM exercises WHERE/);
    }
  });
});

describe('R-702 18a: when the line shows (real database)', () => {
  it('free part with 7 own exercises: the line shows', async () => {
    const m = await withOwn(7);
    h.access = FREE;
    expect(await m.ownLimitNoteNow()).toBe('You have 7 exercises of your own. On Basic you can have 7.');
  });

  it('free part with 6 own exercises: no line (one more is still free)', async () => {
    const m = await withOwn(6);
    h.access = FREE;
    expect(await m.ownLimitNoteNow()).toBeNull();
  });

  it('everything open (switch off, free month, gym, purchase): no line, even with 10', async () => {
    const m = await withOwn(10);
    expect(await m.ownLimitNoteNow()).toBeNull();
  });

  it('free part with 9 (from plans or before the limit): the line says 9', async () => {
    const m = await withOwn(9);
    h.access = FREE;
    expect(await m.ownLimitNoteNow()).toBe('You have 9 exercises of your own. On Basic you can have 7.');
  });
});

describe('R-702 18a: the form', () => {
  const form = SRC('app/library/new.tsx');

  it('reads the line only for a new exercise and shows it above Name, never when editing', () => {
    expect(form).toContain("import { ownExercisesNow, ownLimitNoteNow } from '@/tracker/ownLimitNote';");
    expect(form).toMatch(/if \(editId \|\| access\.all\) \{\s*setLimitNote\(null\);\s*return;\s*\}\s*let alive = true;\s*void ownLimitNoteNow\(\)/);
    const at = form.indexOf('limitNote && !editId');
    expect(at).toBeGreaterThan(-1);
    expect(at).toBeLessThan(form.indexOf('accessibilityLabel="Exercise name"'));
    expect(form).toContain('testID="own-limit-note"');
  });

  it('the pop-up on Save is unchanged: Save still asks the limit', () => {
    expect(form).toMatch(/reachedLimit\('customExercises'\)/);
    expect(form).toMatch(/explainLimit\(/);
  });
});
