/**
 * R-1166 (openspec apple-watch-foundation, task 4.1): the two tables of the Apple Watch link, on real SQLite. A test
 * that proves a scenario of the spec carries that scenario's title.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SetAnswer, WatchSet } from '@/tracker/services/appleWatch/linkTypes';
import type { WorkoutLine } from '@/tracker/services/appleWatch/watchSetOutcome';
import type { DraftExercise, DraftSet } from '@/tracker/store/activeWorkoutStore';
import { bootRealApp, type RealDb } from '../../helpers/realDb';

const START = 1_766_499_000_123;
const NOW = START + 60 * 60_000;
const DAY = 24 * 60 * 60_000;
const KEY = 'watch_link_schema_version';

const set = (p: Partial<WatchSet> = {}): WatchSet => ({
  id: 'id-1',
  n: 1,
  workout: START,
  exKey: 'a',
  setKey: 'a1',
  label: 'Bench Press, set 1',
  values: '62.5|8||',
  w: 62.5,
  r: 8,
  rpe: null,
  unit: 'kg',
  at: NOW - 20_000,
  ...p,
});
const answer = (p: Partial<SetAnswer> = {}): SetAnswer => ({ id: 'id-1', a: 'saved', label: 'Bench Press, set 1', ...p });
const row = (key: string, p: Partial<DraftSet> = {}): DraftSet => ({ key, weightKg: null, reps: null, isWarmup: false, done: false, ...p });
const card = (key: string, sets: DraftSet[], o: Partial<DraftExercise> = {}): DraftExercise =>
  ({ key, exerciseId: `id-${key}`, name: 'Bench Press', muscleGroup: 'chest', equipment: 'barbell', previousSets: [], sets, ...o }) as DraftExercise;
const LINE: WorkoutLine = {
  rows: [{ exKey: 'a', setKey: 'a1', done: true, lt: 'weight_reps', exerciseId: 'id-a', weightKg: 62.5, reps: 8, durationSec: null, distanceM: null }],
  nTicked: 1,
  nAll: 1,
};

let db: RealDb;
let repo: typeof import('@/tracker/services/appleWatch/watchSetsRepo');

const setMeta = (key: string, value: string): void => {
  db.raw.run('INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value]);
};
const handled = (p: Partial<WatchSet> = {}, a: Partial<SetAnswer> = {}, handledAt = NOW): Promise<void> => {
  const s = set(p);
  return repo.writeHandled({ set: s, answer: answer({ id: s.id, ...a }), sessionId: null, phone: null, handledAt });
};
const linkTables = (): string[] => db.tables().filter((t) => t.startsWith('watch_'));

beforeEach(async () => {
  db = await bootRealApp();
  repo = await import('@/tracker/services/appleWatch/watchSetsRepo');
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('the two tables', () => {
  it('are made at the first use, and a second start keeps their rows', async () => {
    expect(linkTables()).toEqual([]);
    await repo.initWatchLinkSchema();
    expect(linkTables()).toEqual(['watch_sets', 'watch_workouts']);
    await handled();
    await repo.noteWorkout({ workout: START, line: LINE, at: NOW });
    await repo.initWatchLinkSchema();
    expect([db.count('watch_sets'), db.count('watch_workouts')]).toEqual([1, 1]);
  });

  it('the key was wiped: both tables are empty at the next use', async () => {
    await repo.initWatchLinkSchema();
    await handled();
    await repo.noteWorkout({ workout: START, line: LINE, at: NOW });
    db.raw.run('DELETE FROM meta WHERE key = ?', [KEY]);
    await repo.initWatchLinkSchema();
    expect([db.count('watch_sets'), db.count('watch_workouts')]).toEqual([0, 0]);
    expect(db.count('meta', `key = '${KEY}'`)).toBe(1);
  });

  it('demo loaded, then a late set of the old workout', async () => {
    await repo.initWatchLinkSchema();
    await handled();
    await repo.noteWorkout({ workout: START, line: LINE, at: NOW });
    // An erase and the demo delete every key that is in neither list (dataActions.wipe).
    const { DEMO_KEEPS_META_KEYS, KEPT_META_KEYS } = await import('@/onboarding/db/dataActions');
    const kept: readonly string[] = [...KEPT_META_KEYS, ...DEMO_KEEPS_META_KEYS];
    expect(kept).not.toContain(KEY);
    db.raw.run('DELETE FROM meta WHERE key = ?', [KEY]);
    await repo.initWatchLinkSchema();
    expect(await repo.findHandled('id-1')).toBeNull();
    // The old workout is gone from the phone: neither open nor finished, so the answer is "noWorkout".
    expect(await repo.readWorkoutState(START)).toEqual({ kind: 'none' });
  });

  it('still works: erase or start over: a phone that never had the tables gets none', async () => {
    await repo.clearWatchSets();
    expect(linkTables()).toEqual([]);
    expect(db.count('meta', `key = '${KEY}'`)).toBe(0);
  });

  it('an erase empties both tables, also when the key is already gone', async () => {
    await repo.initWatchLinkSchema();
    await handled();
    await repo.noteWorkout({ workout: START, line: LINE, at: NOW });
    db.raw.run('DELETE FROM meta WHERE key = ?', [KEY]);
    await repo.clearWatchSets();
    expect([db.count('watch_sets'), db.count('watch_workouts')]).toEqual([0, 0]);
  });
});

describe('the handled sets', () => {
  beforeEach(() => repo.initWatchLinkSchema());

  it('the member unticks a watch set: the first answer of the id stands', async () => {
    expect(await repo.findHandled('id-1')).toBeNull();
    await handled();
    await handled({}, { a: 'already' });
    expect(await repo.findHandled('id-1')).toEqual(answer());
    expect(db.count('watch_sets')).toBe(1);
  });

  it("an answer with the phone's numbers comes back whole, and the watch's numbers stay beside it", async () => {
    const differs = answer({ a: 'differs', w: 60, r: 8, unit: 'kg' });
    const phone = { weightKg: 60, reps: 8, durationSec: null, distanceM: null };
    await repo.writeHandled({ set: set({ rpe: 8.5 }), answer: differs, sessionId: 's-1', phone, handledAt: NOW });
    expect(await repo.findHandled('id-1')).toEqual(differs);
    const kept = db.all<Record<string, unknown>>('SELECT * FROM watch_sets')[0];
    expect(kept).toMatchObject({ workout: START, ex_key: 'a', set_key: 'a1', values_sig: '62.5|8||', w: 62.5, r: 8, rpe: 8.5, at: NOW - 20_000, session_id: 's-1' });
    expect(JSON.parse(String(kept.detail))).toEqual({ w: 60, r: 8, unit: 'kg', phone });
  });

  it('a set with no workout, or one that cannot be read, leaves only its id, the answer and the time', async () => {
    await handled({ id: 'gone' }, { a: 'noWorkout' });
    await handled({ id: 'odd' }, { a: 'unreadable' });
    const rows = db.all<Record<string, unknown>>('SELECT * FROM watch_sets ORDER BY id');
    expect(rows.map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v != null)))).toEqual([
      { id: 'gone', answer: 'noWorkout', handled_at: NOW },
      { id: 'odd', answer: 'unreadable', handled_at: NOW },
    ]);
    expect(await repo.findHandled('gone')).toEqual({ id: 'gone', a: 'noWorkout', label: '' });
  });

  it('after 90 days the saved sets go; a kept set and its workout stay', async () => {
    const old = NOW - 91 * DAY;
    await handled({ id: 'old-saved', workout: 1 }, {}, old);
    await handled({ id: 'old-gone', workout: 1 }, { a: 'noWorkout' }, old);
    await handled({ id: 'old-odd', workout: 1 }, { a: 'unreadable' }, old);
    await handled({ id: 'old-kept', workout: 2 }, { a: 'kept' }, old);
    await handled({ id: 'new-saved', workout: 3 }, {}, NOW - 89 * DAY);
    for (const workout of [1, 2]) await repo.noteWorkout({ workout, line: LINE, at: old });
    await repo.noteWorkout({ workout: 3, line: LINE, at: NOW - 89 * DAY });
    await repo.deleteOld(NOW);
    expect(db.all<{ id: string }>('SELECT id FROM watch_sets ORDER BY id').map((r) => r.id)).toEqual(['new-saved', 'old-kept']);
    expect(db.all<{ workout: number }>('SELECT workout FROM watch_workouts ORDER BY workout').map((r) => r.workout)).toEqual([2, 3]);
  });
});

describe('the rows of a workout', () => {
  it('hold every row, and count what Finish saves without and with "Save them"', () => {
    const line = repo.lineOf([
      card('a', [row('a1', { weightKg: 60, reps: 8, done: true }), row('a2', { weightKg: 60, reps: 8 }), row('a3')]),
      card('p', [row('p1', { durationSec: 45, done: true })], { logType: 'time' }),
    ]);
    expect(line.rows.map((r) => [r.exKey, r.setKey, r.done, r.lt])).toEqual([
      ['a', 'a1', true, 'weight_reps'],
      ['a', 'a2', false, 'weight_reps'],
      ['a', 'a3', false, 'weight_reps'],
      ['p', 'p1', true, 'time'],
    ]);
    expect([line.nTicked, line.nAll]).toEqual([2, 3]);
  });

  it('a ticked row whose numbers were deleted does not count as saved: Finish leaves it out', () => {
    const line = repo.lineOf([card('a', [row('a1', { weightKg: 60, reps: null, done: true })])]);
    expect([line.rows[0].done, line.nTicked]).toEqual([false, 0]);
  });
});

describe('what the database says about a workout', () => {
  beforeEach(() => repo.initWatchLinkSchema());

  const finish = (): void => {
    db.raw.run("INSERT INTO workout_sessions(id, date_iso, started_at, day_type) VALUES('s-1', '2025-12-23', ?, 'push')", [START]);
  };

  it('the saved open workout, by its start time only', async () => {
    setMeta('activeWorkoutDraft', JSON.stringify({ startedAt: START, exercises: [card('a', [row('a1')])] }));
    expect(await repo.readWorkoutState(START)).toMatchObject({ kind: 'draft', exercises: [{ key: 'a' }] });
    expect(await repo.readWorkoutState(START + 1)).toEqual({ kind: 'none' });
  });

  it('a finished workout, with the newest note of its rows, or with none after a restore', async () => {
    setMeta('activeWorkoutDraft', '');
    finish();
    expect(await repo.readWorkoutState(START)).toEqual({ kind: 'finished', sessionId: 's-1', line: null, savedSets: [] });
    await repo.noteWorkout({ workout: START, line: { ...LINE, nTicked: 0 }, at: NOW - 1 });
    await repo.noteWorkout({ workout: START, line: LINE, at: NOW });
    expect(await repo.readWorkoutState(START)).toEqual({ kind: 'finished', sessionId: 's-1', line: LINE, savedSets: [] });
  });

  it('the saved workout cannot be read at start: unknown, never "none"', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    setMeta('activeWorkoutDraft', '{"startedAt":');
    expect(await repo.readWorkoutState(START)).toEqual({ kind: 'unknown' });
    setMeta('activeWorkoutDraft', '');
    const real = db.getFirstAsync.bind(db);
    for (const broken of ['FROM meta', 'FROM workout_sessions']) {
      const spy = vi.spyOn(db, 'getFirstAsync').mockImplementation(async (sql: string, ...params: unknown[]) => {
        if (sql.includes(broken)) throw new Error('disk I/O error');
        return real(sql, ...params) as Promise<null>;
      });
      expect(await repo.readWorkoutState(START), broken).toEqual({ kind: 'unknown' });
      spy.mockRestore();
    }
    expect(await repo.readWorkoutState(START)).toEqual({ kind: 'none' });
  });
});
