/**
 * R-660 (29 Nov 2026), finding 1.9 / C12 (design rule I). Warm-up rows: as many as the member typed last time
 * (3) when that workout came from this routine and the routine was not edited since, even when the routine
 * plans 2. Never fewer than the routine plans (a skipped warm-up does not delete the routine's row). Another
 * routine's workout, or a routine edited since, keeps the routine's own rows.
 *
 * `withLastWarmups(rowTypes, lastWarmups, sameRoutineUnedited)` is new in this card (activeWorkoutStore.ts),
 * read through the module so the type check stays green while the test is red.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/tracker/services/workoutAlerts', () => ({ scheduleRestEnd: async () => undefined, cancelRestEnd: async () => undefined }));
vi.mock('@/tracker/services/restCard', async (orig) => {
  const real = (await orig()) as typeof import('@/tracker/services/restCard');
  return { ...real, ringerMode: () => 'normal', dismissRestOver: () => undefined, postDoneNote: () => undefined };
});
vi.mock('@/tracker/services/workoutSounds', () => ({ playWorkoutSound: () => undefined }));
vi.mock('@/lib/haptics', () => ({ success: () => undefined, tap: () => undefined, warn: () => undefined }));
vi.mock('@/db', () => ({
  getDb: () => {
    throw new Error('no db in unit tests');
  },
  getMeta: async () => null,
  setMeta: async () => undefined,
}));
vi.mock('react-native', () => {
  const fixed: Record<string, unknown> = {
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    AccessibilityInfo: { announceForAccessibility: () => undefined },
    Platform: { OS: 'test' },
  };
  const stub: unknown = new Proxy(
    {},
    {
      has: () => true,
      get(_t, k) {
        if (k === 'default') return stub;
        if (k === '__esModule') return true;
        if (k === 'then' || typeof k === 'symbol') return undefined;
        if (k in fixed) return fixed[k];
        return () => {
          throw new Error(`native ${String(k)} in a unit test`);
        };
      },
    },
  );
  return stub as Record<string, unknown>;
});

import * as Store from '@/tracker/store/activeWorkoutStore';
import type { PlanSetType } from '@/tracker/plans/routineSets';

type Fn = (rowTypes: readonly PlanSetType[], lastWarmups: number, sameRoutineUnedited: boolean) => PlanSetType[];
const withLastWarmups: Fn = (...a) => {
  const fn = (Store as unknown as Record<string, unknown>).withLastWarmups;
  expect(typeof fn).toBe('function');
  return (fn as Fn)(...a);
};
const PLAN: PlanSetType[] = ['warmup', 'warmup', 'normal', 'normal', 'normal'];
const count = (r: readonly PlanSetType[], k: PlanSetType) => r.filter((x) => x === k).length;

describe('R-660 I: typed warm-ups come back (1.9, C12)', () => {
  // R-660 G4 part 2 (box words, lb hints and warm-up rows): expected to fail until that part lands, then plain it() again.
  it.fails('H9: 3 typed warm-ups last time, the routine plans 2: 3 warm-up rows, the working rows unchanged', () => {
    const r = withLastWarmups(PLAN, 3, true);
    expect(count(r, 'warmup')).toBe(3);
    expect(count(r, 'normal')).toBe(3);
    expect(r.slice(0, 3)).toEqual(['warmup', 'warmup', 'warmup']);
  });

  // R-660 G4 part 2 (box words, lb hints and warm-up rows): expected to fail until that part lands, then plain it() again.
  it.fails('fewer last time (1): the routine\'s 2 stay', () => {
    expect(count(withLastWarmups(PLAN, 1, true), 'warmup')).toBe(2);
  });

  // R-660 G4 part 2 (box words, lb hints and warm-up rows): expected to fail until that part lands, then plain it() again.
  it.fails('another routine\'s workout, or the routine edited since: the routine\'s own rows', () => {
    expect(withLastWarmups(PLAN, 3, false)).toEqual(PLAN);
  });

  // R-660 G4 part 2 (box words, lb hints and warm-up rows): expected to fail until that part lands, then plain it() again.
  it.fails('drop rows keep their place', () => {
    const r = withLastWarmups(['warmup', 'normal', 'drop', 'normal'], 2, true);
    expect(r).toEqual(['warmup', 'warmup', 'normal', 'drop', 'normal']);
  });
});
