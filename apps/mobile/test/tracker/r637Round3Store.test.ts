/**
 * R-637 G5 round 3 (30 Nov 2026), the code review's store points, on the real store (native pieces stubbed, the
 * saved rests kept in a map):
 *  C1  the line's Undo puts back the exercise's OWN saved rest (or none), never the routine's rest it showed;
 *  C2  in a past workout (an edit, a past log) nothing is saved, so no "saved" line and no Undo;
 *  C4  the round-rest Undo goes when the card's superset changes (join, leave, a partner removed).
 * Each `it.fails` fails on the code before these fixes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const saved = new Map<string, number | null>();
const writes: [string, number | null][] = [];
vi.mock('@/tracker/db/exercisePrefs', async (orig) => {
  const real = (await orig()) as Record<string, unknown>;
  return {
    ...real,
    getExerciseRestSec: async (id: string) => saved.get(id) ?? null,
    setExerciseRestSec: async (id: string, sec: number | null) => {
      writes.push([id, sec]);
      saved.set(id, sec);
    },
  };
});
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

import { useActiveWorkout, type DraftExercise } from '@/tracker/store/activeWorkoutStore';
import { useRestTimer } from '@/tracker/store/restTimerStore';

const card = (key: string, exerciseId: string, restSec: number | null, supersetGroup: number | null = null): DraftExercise =>
  ({ key, exerciseId, restSec, supersetGroup, sets: [], name: exerciseId }) as unknown as DraftExercise;
const s = () => useActiveWorkout.getState();
/** The action this round adds (looked up by name, so this file loads on the code before it). */
const pick = (exKey: string, sec: number | null, line: string): Promise<boolean> =>
  (s() as unknown as { pickRestSec: (k: string, v: number | null, t: string) => Promise<boolean> }).pickRestSec(exKey, sec, line);
const flush = () => new Promise((r) => setTimeout(r, 0));
const restOf = (key: string) => s().exercises.find((e) => e.key === key)?.restSec;

beforeEach(() => {
  saved.clear();
  writes.length = 0;
  useActiveWorkout.setState({ editingSessionId: null, pastLog: false, lastRest: null } as never);
});
afterEach(() => {
  useRestTimer.setState({ endsAt: null, source: null });
});

describe('C1: Undo puts back the exercise\'s own saved rest', () => {
  it.fails('a routine card showing its 2:30 (no saved rest): pick 2:00, Undo: nothing saved again, the card back to 2:30', async () => {
    useActiveWorkout.setState({ exercises: [card('a', 'legext', 150)] } as never);
    expect(await pick('a', 120, 'Rest 2:00 saved')).toBe(true);
    expect(writes).toEqual([['legext', 120]]);
    expect(s().lastRest?.text).toBe('Rest 2:00 saved');
    s().undoRest();
    await flush();
    // Never the routine's 2:30 saved as the exercise's own rest.
    expect(writes).toEqual([['legext', 120], ['legext', null]]);
    expect(saved.get('legext')).toBeNull();
    expect(restOf('a')).toBe(150);
    expect(s().lastRest).toBeNull();
  });
  it.fails('a saved 1:00: pick 3:00, Undo: 1:00 saved and shown again', async () => {
    saved.set('row', 60);
    useActiveWorkout.setState({ exercises: [card('b', 'row', 60)] } as never);
    await pick('b', 180, 'Rest 3:00 saved');
    expect(restOf('b')).toBe(180);
    s().undoRest();
    await flush();
    expect(saved.get('row')).toBe(60);
    expect(restOf('b')).toBe(60);
  });
  it.fails('the same rest again changes nothing: no line', async () => {
    saved.set('row', 60);
    useActiveWorkout.setState({ exercises: [card('b', 'row', 60)] } as never);
    await pick('b', 60, 'Rest 1:00 saved');
    expect(s().lastRest).toBeNull();
  });
});

describe('C2: a past workout saves nothing, so it shows no "saved" line', () => {
  it.fails('logging a past workout: the card changes, nothing is written, no line', async () => {
    useActiveWorkout.setState({ pastLog: true, exercises: [card('a', 'legext', null)] } as never);
    expect(await pick('a', 120, 'Rest 2:00 saved')).toBe(true);
    expect(restOf('a')).toBe(120);
    expect(writes).toEqual([]);
    expect(s().lastRest).toBeNull();
  });
  it.fails('editing a finished workout: the same', async () => {
    useActiveWorkout.setState({ editingSessionId: 'w1', exercises: [card('a', 'legext', null)] } as never);
    await pick('a', 0, 'Rest timer off');
    expect(restOf('a')).toBe(0);
    expect(writes).toEqual([]);
    expect(s().lastRest).toBeNull();
  });
});

describe('C4: the round-rest Undo goes when the superset changes', () => {
  const roundLine = () => s().noteRest('Round rest 0:30', { kind: 'round', exKey: 'a', roundRestSec: undefined });
  it.fails('the card leaves its superset', () => {
    useActiveWorkout.setState({ exercises: [card('a', 'x', null, 1), card('b', 'y', null, 1)] } as never);
    roundLine();
    s().setSupersetGroup('a', null);
    expect(s().lastRest).toBeNull();
  });
  it.fails('the card is paired into a new superset', () => {
    useActiveWorkout.setState({ exercises: [card('a', 'x', null, 1), card('b', 'y', null, 1), card('c', 'z', null)] } as never);
    roundLine();
    s().pairSuperset('a', 'c');
    expect(s().lastRest).toBeNull();
  });
  it.fails('its partner is removed, so the superset is gone', () => {
    useActiveWorkout.setState({ exercises: [card('a', 'x', null, 1), card('b', 'y', null, 1)] } as never);
    roundLine();
    s().removeExercise('b');
    expect(s().lastRest).toBeNull();
  });
  it('an own-rest line stays when another card joins a superset', () => {
    useActiveWorkout.setState({ exercises: [card('a', 'x', null), card('b', 'y', null), card('c', 'z', null)] } as never);
    s().noteRest('Rest 2:00 saved', { kind: 'own', exKey: 'a', restSec: null });
    s().pairSuperset('b', 'c');
    expect(s().lastRest?.text).toBe('Rest 2:00 saved');
  });
});
