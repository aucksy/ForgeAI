/**
 * R-1132 (D7): a running workout is never lost by a failed read. Before, one failed read at the start meant "no saved
 * workout", and the first save of the next workout wrote over it. Now the read is tried 3 times, and a workout that
 * could not be read is set aside before anything is written over it, and opens at a later start, or at once from the
 * Workout tab's card (D7b, the last part of this file).
 *
 * Real SQLite (test/helpers/realDb.ts); a restart = fresh modules on the same database.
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
const DRAFT = 'activeWorkoutDraft';
const KEPT = 'activeWorkoutDraftKept';

let db: RealDb;
/** How many of the next reads of the saved workout fail. */
let failReads = 0;
/** How many reads of it failed so far. */
let failed = 0;
let warn: ReturnType<typeof vi.spyOn>;

function breakReads(): void {
  const real = db.getFirstAsync.bind(db);
  vi.spyOn(db, 'getFirstAsync').mockImplementation(async (sql: string, ...params: unknown[]) => {
    if (failReads > 0 && params.flat().includes(DRAFT)) {
      failReads -= 1;
      failed += 1;
      throw new Error('disk I/O error (code 10)');
    }
    return real(sql, ...params);
  });
}

beforeEach(async () => {
  failReads = 0;
  failed = 0;
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
  expect(db.count('workout_sessions')).toBe(0);
});
afterEach(() => {
  vi.restoreAllMocks();
});

const metaValue = (key: string): string | null => db.all<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key])[0]?.value ?? null;
const weightIn = (key: string): number | null => {
  const raw = metaValue(key);
  return raw ? (JSON.parse(raw) as { exercises: { sets: { weightKg: number | null }[] }[] }).exercises[0].sets[0].weightKg : null;
};
const savedWeights = (): number[] => db.all<{ weight_kg: number }>('SELECT weight_kg FROM set_entries ORDER BY weight_kg').map((r) => r.weight_kg);

const storeOf = async () => (await import('@/tracker/store/activeWorkoutStore')).useActiveWorkout;

async function settled(): Promise<void> {
  const { flushDraft } = await import('@/tracker/store/activeWorkoutStore');
  const { writeQueueIdle } = await import('@/db/writeQueue');
  await flushDraft();
  await writeQueueIdle();
}

/** Start an empty workout and tick one bench set of this weight. */
async function startWith(weightKg: number) {
  const store = await storeOf();
  const { getExerciseById } = await import('@/db/repos/exerciseRepo');
  const id = db.all<{ id: string }>("SELECT id FROM exercises WHERE name = 'Barbell Bench Press'")[0].id;
  const bench = (await getExerciseById(id))!;
  store.getState().startEmpty();
  await store.getState().addExercise(bench);
  const card = store.getState().exercises[0];
  store.getState().updateSet(card.key, card.sets[0].key, { weightKg, reps: 5 });
  store.getState().toggleDone(card.key, card.sets[0].key);
  return store;
}

/** The app is closed and opened again; the first `failNext` reads of the saved workout fail. */
async function restart(failNext = 0) {
  vi.restoreAllMocks();
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  await bootRealApp({ db });
  failReads = failNext;
  breakReads();
  const store = await storeOf();
  await store.getState().hydrate();
  return store;
}

const openWeight = (s: Awaited<ReturnType<typeof storeOf>>): number | null | undefined => s.getState().exercises[0]?.sets[0]?.weightKg;

/** A workout of 70 kg was open when the app was closed. */
async function closedInTheMiddle(): Promise<void> {
  await startWith(70);
  await settled();
  expect(weightIn(DRAFT)).toBe(70);
}

describe('the first read fails', () => {
  it('the app reads again and the workout opens (one failed read; two failed reads)', async () => {
    await closedInTheMiddle();
    for (const failNext of [1, 2]) {
      const store = await restart(failNext);
      expect(store.getState().hydrated).toBe(true);
      expect(store.getState().active).toBe(true);
      expect(openWeight(store)).toBe(70);
      await settled();
      expect(metaValue(KEPT)).toBeNull();
    }
  });

  it('after it opened, it saves and finishes one time, and nothing opens at the next start', async () => {
    await closedInTheMiddle();
    const store = await restart(1);
    const card = store.getState().exercises[0];
    store.getState().updateSet(card.key, card.sets[0].key, { weightKg: 72.5 });
    await settled();
    expect(weightIn(DRAFT)).toBe(72.5);
    expect(metaValue(KEPT)).toBeNull();
    expect(await store.getState().finish(null)).toBeTruthy();
    expect(savedWeights()).toEqual([72.5]);
    expect((await restart()).getState().active).toBe(false);
  });

  it('two callers at once: one restore reads for both (D7b), and the workout opens one time', async () => {
    await closedInTheMiddle();
    vi.restoreAllMocks();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await bootRealApp({ db });
    const real = db.getFirstAsync.bind(db);
    let reads = 0;
    vi.spyOn(db, 'getFirstAsync').mockImplementation(async (sql: string, ...params: unknown[]) => {
      if (params.flat().includes(DRAFT)) {
        reads += 1;
        if (reads === 2) throw new Error('disk I/O error (code 10)');
      }
      return real(sql, ...params);
    });
    const store = await storeOf();
    await Promise.all([store.getState().hydrate(), store.getState().hydrate()]);
    expect(reads).toBe(1);
    expect(openWeight(store)).toBe(70);
    const card = store.getState().exercises[0];
    store.getState().updateSet(card.key, card.sets[0].key, { weightKg: 75 });
    await settled();
    expect(weightIn(DRAFT)).toBe(75);
    expect(metaValue(KEPT)).toBeNull();
  });
});

describe('all reads fail', () => {
  it('then a new workout: the new one is saved, and the older one opens at the next start, one time', async () => {
    await closedInTheMiddle();
    let store = await restart(3);
    expect(store.getState().hydrated).toBe(true); // nothing waits for ever
    expect(store.getState().active).toBe(false);
    expect(warn.mock.calls.some((c: unknown[]) => c[0] === '[ForgeErr] the running workout could not be read')).toBe(true);

    store = await startWith(90);
    await settled();
    expect(weightIn(DRAFT)).toBe(90);
    expect(weightIn(KEPT)).toBe(70);
    expect(await store.getState().finish(null)).toBeTruthy();
    expect(savedWeights()).toEqual([90]);
    expect(metaValue(DRAFT)).toBe('');

    store = await restart();
    expect(store.getState().active).toBe(true);
    expect(openWeight(store)).toBe(70);
    expect(weightIn(DRAFT)).toBe(70);
    expect(metaValue(KEPT)).toBe('');
    expect(await store.getState().finish(null)).toBeTruthy();
    expect(savedWeights()).toEqual([70, 90]);

    expect((await restart()).getState().active).toBe(false);
    expect(savedWeights()).toEqual([70, 90]);
  });

  it('and the app is closed in the new workout: the new one opens first, the older one after it', async () => {
    await closedInTheMiddle();
    await restart(3);
    await startWith(90);
    await settled();
    let store = await restart();
    expect(openWeight(store)).toBe(90);
    await store.getState().finish(null);
    store = await restart();
    expect(openWeight(store)).toBe(70);
  });

  it('and nothing is started: the workout opens at the next start', async () => {
    await closedInTheMiddle();
    await restart(3);
    expect(weightIn(DRAFT)).toBe(70);
    expect(openWeight(await restart())).toBe(70);
  });

  it('and the read in the save fails too: nothing is written over, and the save is tried again', async () => {
    await closedInTheMiddle();
    const store = await restart(3);
    const banner = await import('@/components/saveProblemStore');
    failReads = Number.POSITIVE_INFINITY;
    await startWith(90);
    await settled();
    expect(weightIn(DRAFT)).toBe(70);
    expect(metaValue(KEPT)).toBeNull();
    expect(banner.useSaveProblem.getState().message).not.toBeNull();
    // Finish cannot save over it either: the new workout stays open.
    await expect(store.getState().finish(null)).rejects.toThrow(/disk I\/O/);
    expect(store.getState().active).toBe(true);
    expect(savedWeights()).toEqual([]);
    expect(weightIn(DRAFT)).toBe(70);

    failReads = 0;
    expect(await store.getState().finish(null)).toBeTruthy();
    expect(savedWeights()).toEqual([90]);
    expect(weightIn(KEPT)).toBe(70);
    expect(openWeight(await restart())).toBe(70);
  });

  it('then the new workout is discarded: the older one still opens', async () => {
    await closedInTheMiddle();
    await restart(3);
    const store = await storeOf();
    store.getState().startEmpty();
    await store.getState().discard();
    expect(openWeight(await restart())).toBe(70);
  });

  it('then a past workout is added: it is saved, and the older one still opens', async () => {
    await closedInTheMiddle();
    const store = await restart(3);
    const { getExerciseById } = await import('@/db/repos/exerciseRepo');
    const id = db.all<{ id: string }>("SELECT id FROM exercises WHERE name = 'Barbell Bench Press'")[0].id;
    expect(store.getState().startPastWorkout({ dateISO: '2026-08-01', hour: 7, minute: 15, minutes: 45 })).toBeNull();
    await store.getState().addExercise((await getExerciseById(id))!);
    const card = store.getState().exercises[0];
    store.getState().updateSet(card.key, card.sets[0].key, { weightKg: 55, reps: 5 });
    expect(await store.getState().saveEdits()).toBeTruthy();
    expect(savedWeights()).toEqual([55]);
    expect(openWeight(await restart())).toBe(70);
  });

  it('then a saved workout is edited: the edit is saved, and the older one still opens', async () => {
    const first = await startWith(60);
    const sessionId = (await first.getState().finish(null)) as string;
    await closedInTheMiddle();
    const store = await restart(3);
    const { getSessionDetail } = await import('@/db/repos/workoutRepo');
    await store.getState().startEditingSession((await getSessionDetail(sessionId))!);
    const card = store.getState().exercises[0];
    store.getState().updateSet(card.key, card.sets[0].key, { weightKg: 62.5 });
    expect(await store.getState().saveEdits()).toBeTruthy();
    expect(savedWeights()).toEqual([62.5]);
    expect(openWeight(await restart())).toBe(70);
  });
});

describe('a new workout begun while the app still reads', () => {
  it('stays open, and the unread one is set aside for the next start', async () => {
    await closedInTheMiddle();
    vi.restoreAllMocks();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await bootRealApp({ db });
    failReads = Number.POSITIVE_INFINITY;
    breakReads();
    let store = await storeOf();
    failed = 0;
    const reading = store.getState().hydrate();
    await vi.waitFor(() => expect(failed).toBeGreaterThan(0));
    store.getState().startEmpty(); // her tap, between two reads; the reads work again from here
    failReads = 0;
    await startWith(90);
    await reading;
    await settled();
    expect(openWeight(store)).toBe(90);
    expect(weightIn(DRAFT)).toBe(90);
    expect(weightIn(KEPT)).toBe(70);
    await store.getState().finish(null);
    store = await restart();
    expect(openWeight(store)).toBe(70);
  });

  /** Her tap on Start at one moment of the restore, with every read working; then she ticks 90 kg and finishes. */
  async function tapDuringRestore(when: 'first read' | 'targets'): Promise<void> {
    await closedInTheMiddle();
    vi.restoreAllMocks();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await bootRealApp({ db });
    let store = await storeOf();
    let tapped = false;
    if (when === 'targets') {
      const first = db.getFirstAsync.bind(db);
      const all = db.getAllAsync.bind(db);
      let read = false;
      const tap = (): void => {
        if (!read || tapped) return;
        tapped = true;
        store.getState().startEmpty();
      };
      vi.spyOn(db, 'getFirstAsync').mockImplementation(async (sql: string, ...params: unknown[]) => {
        tap();
        const row = await first(sql, ...params);
        if (params.flat().includes(KEPT)) read = true; // D7b: the last read before the Targets
        return row;
      });
      vi.spyOn(db, 'getAllAsync').mockImplementation(async (sql: string, ...params: unknown[]) => {
        tap();
        return all(sql, ...params);
      });
    }
    const reading = store.getState().hydrate();
    if (when === 'first read') {
      tapped = true;
      store.getState().startEmpty();
    }
    await reading;
    expect(tapped).toBe(true);
    await startWith(90);
    await settled();
    expect(openWeight(store)).toBe(90);
    expect(weightIn(DRAFT)).toBe(90);
    expect(weightIn(KEPT)).toBe(70);
    await store.getState().finish(null);
    store = await restart();
    expect(openWeight(store)).toBe(70);
  }

  it('the same when no read fails and she taps before the first read has answered', async () => {
    await tapDuringRestore('first read');
  });

  it('the same when no read fails and she taps while the saved workout waits for its Targets', async () => {
    await tapDuringRestore('targets');
  });
});

describe('NEGATIVE: no failed read', () => {
  it('still works: close the app in the middle of a workout: all sets are there, Finish saves one time, no extra key and no extra write', async () => {
    await closedInTheMiddle();
    vi.restoreAllMocks();
    await bootRealApp({ db });
    const writes = vi.spyOn(db, 'runAsync');
    const store = await storeOf();
    await store.getState().hydrate();
    expect(openWeight(store)).toBe(70);
    expect(writes.mock.calls.filter((c) => JSON.stringify(c).includes(DRAFT))).toEqual([]);
    expect(await store.getState().finish(null)).toBeTruthy();
    expect(savedWeights()).toEqual([70]);
    expect(db.count('meta', `key = '${KEPT}'`)).toBe(0);
    expect((await restart()).getState().active).toBe(false);
    expect(db.count('meta', `key = '${KEPT}'`)).toBe(0);
  });

  it('no saved workout: one failed read opens nothing and keeps nothing', async () => {
    const store = await restart(1);
    expect(store.getState().active).toBe(false);
    await startWith(90);
    await store.getState().finish(null);
    expect(savedWeights()).toEqual([90]);
    expect(db.count('meta', `key = '${KEPT}'`)).toBe(0);
  });
});

// ------------------------------------------------------------------ D7b: one opener, and the card's button

/** A workout with 2 exercises, sets of 60 and 40 kg, was set aside, and the workout begun after it is finished. */
async function twoExercisesKept(): Promise<void> {
  const store = await startWith(60);
  const { getExerciseById } = await import('@/db/repos/exerciseRepo');
  const id = db.all<{ id: string }>("SELECT id FROM exercises WHERE name = 'Barbell Squat'")[0].id;
  await store.getState().addExercise((await getExerciseById(id))!);
  const card = store.getState().exercises[1];
  store.getState().updateSet(card.key, card.sets[0].key, { weightKg: 40, reps: 8 });
  store.getState().toggleDone(card.key, card.sets[0].key);
  await settled();
  db.raw.run("INSERT INTO meta(key, value) SELECT ?, value FROM meta WHERE key = ?", [KEPT, DRAFT]);
  db.raw.run("UPDATE meta SET value = '' WHERE key = ?", [DRAFT]);
}
/** The same app run again, before anything asked for the saved workout. */
async function freshApp(): Promise<Awaited<ReturnType<typeof storeOf>>> {
  vi.restoreAllMocks();
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  await bootRealApp({ db });
  return storeOf();
}
const firstWeights = (s: Awaited<ReturnType<typeof storeOf>>) => s.getState().exercises.map((e) => e.sets[0].weightKg);
const saved = (s: Awaited<ReturnType<typeof storeOf>>) => s.getState().savedWorkout;

describe('two parts of the app open the kept workout at the same time', () => {
  it('it opens one time with all sets, and no caller hears that there is no workout', async () => {
    await twoExercisesKept();
    const store = await freshApp();
    let opened = 0;
    store.subscribe((s, p) => {
      if (s.active && !p.active) opened += 1;
    });
    const heard: boolean[] = [];
    const caller = async (): Promise<void> => {
      await store.getState().hydrate();
      heard.push(store.getState().active);
    };
    // The second caller comes later too, while the first one moves the workout back or waits for its Targets.
    const late = async (turns: number): Promise<void> => {
      for (let i = 0; i < turns; i += 1) await Promise.resolve();
      await caller();
    };
    await Promise.all([caller(), caller(), late(3), late(12), late(40)]);
    expect(heard).toEqual([true, true, true, true, true]);
    expect(opened).toBe(1);
    expect(firstWeights(store)).toEqual([60, 40]);
    expect(saved(store)).toBe('none');
    await settled();
    expect(metaValue(KEPT)).toBe('');
    expect(await store.getState().finish(null)).toBeTruthy();
    expect(savedWeights()).toEqual([40, 60]);
    expect((await restart()).getState().active).toBe(false);
  });
});

describe('the card of the Workout tab (D7b)', () => {
  it('all reads fail: the app knows that the workout is kept, and "Try again" opens it when the read works', async () => {
    await closedInTheMiddle();
    const store = await restart(3);
    expect(saved(store)).toBe('unread');
    expect(await store.getState().reopenSaved()).toBe('open');
    expect(openWeight(store)).toBe(70);
    expect(store.getState().hydrated).toBe(true);
    expect(saved(store)).toBe('none');
    const card = store.getState().exercises[0];
    store.getState().updateSet(card.key, card.sets[0].key, { weightKg: 72.5 });
    await settled();
    expect(weightIn(DRAFT)).toBe(72.5);
    expect(metaValue(KEPT)).toBeNull();
    expect(await store.getState().finish(null)).toBeTruthy();
    expect(savedWeights()).toEqual([72.5]);
    expect((await restart()).getState().active).toBe(false);
  });

  it('try again fails too: "failed", `hydrated` stays true all the time, and the workout stays on the phone', async () => {
    await closedInTheMiddle();
    const store = await restart(6);
    const hydrated = new Set<boolean>();
    store.subscribe((s) => void hydrated.add(s.hydrated));
    expect(await store.getState().reopenSaved()).toBe('failed');
    expect([...hydrated]).not.toContain(false);
    expect(failed).toBe(6);
    expect(saved(store)).toBe('unread');
    expect(weightIn(DRAFT)).toBe(70);
    expect(await store.getState().reopenSaved()).toBe('open');
    expect(openWeight(store)).toBe(70);
  });

  it('two taps at once are one restore; a Start that waits for `hydrate` meanwhile finds the workout open', async () => {
    await closedInTheMiddle();
    const store = await restart(3);
    const before = failed;
    failReads = 1;
    const taps = [store.getState().reopenSaved(), store.getState().reopenSaved()];
    await store.getState().hydrate();
    expect(store.getState().active).toBe(true);
    expect(await Promise.all(taps)).toEqual(['open', 'open']);
    expect(failed - before).toBe(1);
    expect(openWeight(store)).toBe(70);
  });

  it('a new workout is begun and thrown away while the tap still reads: the earlier one opens, and nothing is written over it', async () => {
    await closedInTheMiddle();
    const store = await restart(3);
    failReads = 1;
    const tap = store.getState().reopenSaved();
    await vi.waitFor(() => expect(failed).toBe(4)); // the tap waits 300 ms before its next read
    store.getState().startEmpty();
    await store.getState().discard();
    expect(weightIn(KEPT)).toBe(70);
    expect(await tap).toBe('open');
    expect(openWeight(store)).toBe(70);
    await settled();
    expect(weightIn(DRAFT)).toBe(70);
    expect(metaValue(KEPT)).toBe('');
    expect(await store.getState().finish(null)).toBeTruthy();
    expect(savedWeights()).toEqual([70]);
  });

  it.each(['finish', 'discard'] as const)('a new workout is open, an earlier one is kept: after %s it opens with its sets', async (end) => {
    await closedInTheMiddle();
    const store = await restart(3);
    await startWith(90);
    await settled();
    expect(saved(store)).toBe('kept');
    expect(await store.getState().reopenSaved()).toBe('busy');
    expect(openWeight(store)).toBe(90);
    if (end === 'finish') expect(await store.getState().finish(null)).toBeTruthy();
    else await store.getState().discard();
    expect(saved(store)).toBe('kept');
    expect(await store.getState().reopenSaved()).toBe('open');
    expect(openWeight(store)).toBe(70);
    expect(store.getState().exercises[0].sets[0].done).toBe(true);
    expect(saved(store)).toBe('none');
    expect(metaValue(KEPT)).toBe('');
    expect(await store.getState().finish(null)).toBeTruthy();
    expect(savedWeights()).toEqual(end === 'finish' ? [70, 90] : [70]);
  });

  it('the app closed in the new workout: the next start opens that one and still knows the kept one', async () => {
    await closedInTheMiddle();
    await restart(3);
    await startWith(90);
    await settled();
    const store = await restart();
    expect(openWeight(store)).toBe(90);
    expect(saved(store)).toBe('kept');
  });

  it('the kept workout cannot be moved back: "failed", it stays kept, and the next tap opens it', async () => {
    await twoExercisesKept();
    const store = await freshApp();
    const real = db.runAsync.bind(db);
    let broken = true;
    vi.spyOn(db, 'runAsync').mockImplementation(async (sql: string, ...params: unknown[]) => {
      if (broken && params.flat().includes(KEPT)) throw new Error('database or disk is full (code 13)');
      return real(sql, ...params);
    });
    await store.getState().hydrate();
    expect(store.getState().active).toBe(false);
    expect(saved(store)).toBe('kept');
    expect(await store.getState().reopenSaved()).toBe('failed');
    expect(saved(store)).toBe('kept');
    broken = false;
    expect(await store.getState().reopenSaved()).toBe('open');
    expect(firstWeights(store)).toEqual([60, 40]);
  });

  it('NEGATIVE: all reads fail on a phone with no saved workout: the first good read takes the card away', async () => {
    let store = await restart(3);
    expect(saved(store)).toBe('unread');
    expect(await store.getState().reopenSaved()).toBe('none');
    expect(saved(store)).toBe('none');
    expect(store.getState().active).toBe(false);
    // The same when a new workout begins first: its first save reads that there was none.
    store = await restart(3);
    await startWith(90);
    await settled();
    expect(saved(store)).toBe('none');
    expect(metaValue(KEPT)).toBeNull();
  });

  it('NEGATIVE: no failed read: nothing waits, with or without a saved workout', async () => {
    expect(saved(await restart())).toBe('none');
    await closedInTheMiddle();
    expect(saved(await restart())).toBe('none');
  });
});
