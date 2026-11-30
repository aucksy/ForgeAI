/**
 * R-633 (No Gaps, Full lane): the paid limits are the same answer on every screen (sub-family A-47).
 * Design: docs/designs/R-633.md (FN-L19-phone-tracker-components-1-01, FN-L5-phone-tracker-data-01,
 * FN-L19-phone-cloud-backup-ai-03; G2 fix A6).
 * G3: written before the build as expected-to-fail; the G4 limits part flipped them back to `it`.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('expo-modules-core', () => ({ requireOptionalNativeModule: () => null }));

import * as L from '@/cloud/limits';

const F = L as unknown as Record<string, (...a: unknown[]) => unknown>;
const FREE = { all: false, why: 'free', trialEndedOn: '2026-01-30', gymEnded: null } as const;
const OPEN = { all: true, why: 'off' } as const;
const SRC = join(__dirname, '../../src');

describe('R-633 a chart opens inside the free part (A6)', () => {
  it('a free member: a remembered or opening range past 3 months opens on the free range', () => {
    expect(F.rangeForPlan('1y', '3m', FREE)).toBe('3m');
    expect(F.rangeForPlan('all', '3m', FREE)).toBe('3m');
    expect(F.rangeForPlan('year', 'weeks', FREE)).toBe('weeks');
    expect(F.rangeForPlan('3m', '3m', FREE)).toBe('3m');
    expect(F.rangeForPlan('30d', '3m', FREE)).toBe('30d');
  });

  it('every feature open: the range is kept', () => {
    expect(F.rangeForPlan('all', '3m', OPEN)).toBe('all');
    expect(F.rangeForPlan('year', 'weeks', OPEN)).toBe('year');
  });

  it('the exercise chart and Profile both use it', () => {
    // R-769 (C-81): the screens now reach rangeForPlan through the one hook, plan/usePlanRange.ts.
    for (const f of ['tracker/components/ExerciseMetricChart.tsx', 'app/(tabs)/profile.tsx']) {
      expect(readFileSync(join(SRC, f), 'utf8')).toMatch(/usePlanRange\(/);
    }
    expect(readFileSync(join(SRC, 'plan/usePlanRange.ts'), 'utf8')).toMatch(/rangeForPlan\(/);
  });
});

describe('R-633 suggested weights follow the plan mid-workout (FN-L5-phone-tracker-data-01)', () => {
  it('the workout suggestions are read again when the plan opens or closes', async () => {
    const T = (await import('@/tracker/store/targetStore')) as unknown as Record<string, (...a: unknown[]) => unknown>;
    const q = { planDayId: 'd1', cards: [], easy: false, effort: false, units: 'kg', jump: 'normal', repRange: 'plan', gym: null };
    expect(T.targetSignature(q, true)).not.toBe(T.targetSignature(q, false));
    expect(T.targetSignature(q, true)).toBe(T.targetSignature(q, true));
  });
});

describe('R-633 restore keeps every own exercise (decision, FN-L19-phone-cloud-backup-ai-03)', () => {
  it('a restore never checks the 7 own exercises (data is never lost); only making a new one does', () => {
    const restore = readFileSync(join(SRC, 'backup/backupRestore.ts'), 'utf8');
    expect(restore).not.toMatch(/reachedLimit|ownExerciseLimitReached/);
    expect(readFileSync(join(SRC, 'app/library/new.tsx'), 'utf8')).toMatch(/reachedLimit\('customExercises'\)/);
  });
});
