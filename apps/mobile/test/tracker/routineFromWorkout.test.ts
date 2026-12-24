/**
 * F438 part B, task 1.3 (design D5): the "saved from a workout" link of a routine and the words on the Workout
 * tab ("You did these exercises on Monday.", "Monday’s workout").
 */
import { describe, expect, it, vi } from 'vitest';

const meta = new Map<string, string>();
vi.mock('@/db', () => ({
  getDb: () => {
    throw new Error('no db in unit tests');
  },
  getMeta: async (k: string) => meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => {
    meta.set(k, v);
  },
}));
vi.mock('@/db/writeQueue', () => ({ enqueueWrite: <T>(fn: () => Promise<T>) => fn() }));

import {
  ROUTINE_FROM_KEY,
  markSavedFrom,
  notSavedTitle,
  parseSavedFrom,
  pruneSavedFrom,
  readSavedFrom,
  savedFromLine,
} from '@/tracker/services/routineFromWorkout';

const at = (y: number, m: number, d: number, h = 18) => new Date(y, m - 1, d, h).getTime();

describe('savedFromLine', () => {
  it('saved routine on the next open: saved Monday, seen Wednesday', () => {
    // 14 Dec 2026 is a Monday, 16 Dec a Wednesday.
    expect(savedFromLine('2026-12-14', '2026-12-16')).toBe('You did these exercises on Monday.');
  });
  it('an older routine: 10 days ago shows the date', () => {
    expect(savedFromLine('2026-11-03', '2026-11-13')).toBe('You did these exercises on 3 Nov.');
  });
  it('a date last year carries the year', () => {
    expect(savedFromLine('2025-11-03', '2026-01-02')).toBe('You did these exercises on 3 Nov 2025.');
  });
});

describe('notSavedTitle', () => {
  it('within the 6 days before: the weekday', () => {
    expect(notSavedTitle(at(2026, 12, 14), at(2026, 12, 16, 9))).toBe('Monday’s workout');
  });
  it('an older remembered workout: 9 days gives "Your previous workout"', () => {
    expect(notSavedTitle(at(2026, 12, 7), at(2026, 12, 16, 9))).toBe('Your previous workout');
  });
});

describe('the saved-from map', () => {
  it('started once: prune drops a started id and keeps one with no routine', () => {
    const map = { started: '2026-12-14', missing: '2026-12-10', other: '2026-12-12' };
    expect(pruneSavedFrom(map, ['started'])).toEqual({ missing: '2026-12-10', other: '2026-12-12' });
  });
  it('markSavedFrom writes the day and readSavedFrom reads it back', async () => {
    meta.clear();
    await markSavedFrom('r1', '2026-12-14');
    await markSavedFrom('r2', '2026-12-15T10:00:00');
    expect(await readSavedFrom()).toEqual({ r1: '2026-12-14', r2: '2026-12-15' });
    expect(JSON.parse(meta.get(ROUTINE_FROM_KEY) ?? '{}').v).toBe(1);
  });
  it('negative: a broken JSON value reads as {}', async () => {
    meta.set(ROUTINE_FROM_KEY, '{not json');
    expect(await readSavedFrom()).toEqual({});
    expect(parseSavedFrom('[1,2]')).toEqual({});
    expect(parseSavedFrom(JSON.stringify({ v: 2, r: { a: '2026-12-14' } }))).toEqual({});
  });
});
