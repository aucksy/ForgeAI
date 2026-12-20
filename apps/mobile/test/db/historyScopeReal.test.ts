/**
 * "Previous values" (13 Oct 2026) against REAL SQL (test/helpers/realDb.ts), on the demo's
 * training plus two gyms of the owner's kind:
 *   folder Gym A: routines A1 "Gym A Push 1" and A2 "Gym A Push 2"; folder Gym B: routine B1.
 *   Bench logged 100×5 from A1, then 80×6 from A2, then 60×8 from B1 (newest).
 *  - Any workout: everyone reads 60×8, the Target too (R-138; C3-3's routine-first Target is gone);
 *  - Same folder: A1 and A2 read 80×6, B1 reads 60×8;
 *  - Same routine: A1 100×5, A2 80×6, B1 60×8;
 * for PREVIOUS, the Target's history (and the Target itself), and the carried note. An empty
 * workout always reads every workout; a remembered Target never crosses a setting change; older
 * workouts with no known routine count by their name.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PreviousFrom } from '@/tracker/store/trackerPrefsStore';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

let db: RealDb;
let bench: string;
let A1: string;
let A2: string;
let B1: string;
/** Start times after everything the demo holds, so the gyms' workouts are the newest. */
let clock: number;

const NAMES = { A1: 'Gym A Push 1', A2: 'Gym A Push 2', B1: 'Gym B Push' } as const;

async function setting(v: PreviousFrom): Promise<void> {
  const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
  useTrackerPrefs.getState().setPreviousFrom(v);
}

/** One workout of Bench (three equal sets, the note on the first), saved as `routineId` with `title`. */
async function logBench(
  routineId: string | null,
  title: string | null,
  weightKg: number,
  reps: number,
  note: string,
  notes: string | null = null,
): Promise<string> {
  const { createSession } = await import('@/db/repos/workoutRepo');
  const { addSetsWithMeta } = await import('@/tracker/db/trackerSets');
  const { getDb } = await import('@/db');
  const { todayISO } = await import('@/lib/date');
  clock += 60_000;
  const s = await createSession({ dateISO: todayISO(), dayType: 'push', source: 'manual', startedAt: clock, notes });
  await addSetsWithMeta(
    s.id,
    [0, 1, 2].map((i) => ({ exerciseId: bench, weightKg, reps, isWarmup: false, ...(i === 0 ? { note } : {}) })),
  );
  await getDb().runAsync('UPDATE workout_sessions SET routine_id = ?, title = ? WHERE id = ?', [routineId, title, s.id]);
  return s.id;
}

beforeEach(async () => {
  db = await bootRealApp();
  const { loadDemoData } = await import('@/onboarding/db/dataActions');
  await loadDemoData();
  const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
  // The setting is persisted; here it is kept in memory (no phone storage in a unit test).
  useTrackerPrefs.persist.setOptions({ storage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } });
  const { setDisplayUnits } = await import('@/lib/units');
  setDisplayUnits('metric');
  bench = db.all<{ id: string }>("SELECT id FROM exercises WHERE name = 'Barbell Bench Press'")[0].id;
  const { createFolderWithRoutines } = await import('@/tracker/db/folderRepo');
  const row = { exerciseId: bench, sets: 3, repMin: 5, repMax: 8 };
  const gymA = await createFolderWithRoutines('Gym A', [
    { name: NAMES.A1, dayType: 'push', exercises: [row] },
    { name: NAMES.A2, dayType: 'push', exercises: [row] },
  ]);
  const gymB = await createFolderWithRoutines('Gym B', [{ name: NAMES.B1, dayType: 'push', exercises: [row] }]);
  const idOf = (plan: string, name: string): string =>
    db.all<{ id: string }>('SELECT id FROM plan_days WHERE plan_id = ? AND name = ?', [plan, name])[0].id;
  A1 = idOf(gymA, NAMES.A1);
  A2 = idOf(gymA, NAMES.A2);
  B1 = idOf(gymB, NAMES.B1);
  clock = Number(db.all<{ t: number | null }>('SELECT MAX(started_at) AS t FROM workout_sessions')[0].t ?? Date.now() - 86_400_000);
  await logBench(A1, NAMES.A1, 100, 5, 'note from A1');
  await logBench(A2, NAMES.A2, 80, 6, 'note from A2');
  await logBench(B1, NAMES.B1, 60, 8, 'note from B1');
});

/** What a workout of `routineId` reads now: PREVIOUS, the Target's history, the Target, the note. */
async function readsFor(routineId: string | null) {
  const { historyScopeFor } = await import('@/tracker/db/historyScope');
  const { getBoundedExerciseHistories, getBoundedExerciseHistory } = await import('@/tracker/db/exerciseHistory');
  const { getProgressionHistoryMany } = await import('@/tracker/db/progressionHistory');
  const { getCarriedNote, getCarriedNotes } = await import('@/tracker/db/exercisePrefs');
  const { getTargetsForCards } = await import('@/tracker/services/coachTargets');
  const scope = await historyScopeFor(routineId);
  const prev = (await getBoundedExerciseHistories([bench], 1, { skipEasy: true, scope })).get(bench)![0].sets[0];
  const prevOne = (await getBoundedExerciseHistory(bench, 1, { skipEasy: true, scope }))[0].sets[0];
  const prog = (await getProgressionHistoryMany([{ exerciseId: bench }], 13, { scope }))[0][0].sets[0];
  const note = (await getCarriedNotes([bench], { scope })).get(bench) ?? null;
  const noteOne = await getCarriedNote(bench, { scope });
  const target = routineId ? (await getTargetsForCards(routineId, [{ key: 'c', exerciseId: bench }])).get('c') : undefined;
  // The single and batched reads always agree.
  expect([prevOne.weightKg, prevOne.reps]).toEqual([prev.weightKg, prev.reps]);
  expect(noteOne).toBe(note);
  return {
    previous: `${prev.weightKg}×${prev.reps}`,
    history: `${prog.weightKg}×${prog.reps}`,
    target: target?.last ? `${target.last.weightKg}×${target.last.topReps}` : null,
    note,
  };
}

const sees = (w: number, r: number, from: 'A1' | 'A2' | 'B1') => ({
  previous: `${w}×${r}`,
  history: `${w}×${r}`,
  target: `${w}×${r}`,
  note: `note from ${from}`,
});

describe('the three settings, on PREVIOUS, the Target and the carried note', () => {
  it('Any workout: every routine reads the newest Bench (60×8 from Gym B), the Target too', async () => {
    await setting('any');
    // R-138 (28 Oct 2026): the Target reads the same last time as PREVIOUS (C3-3's routine-first
    // Target made the two disagree on one card).
    expect(await readsFor(A1)).toEqual(sees(60, 8, 'B1'));
    expect(await readsFor(A2)).toEqual(sees(60, 8, 'B1'));
    expect(await readsFor(B1)).toEqual(sees(60, 8, 'B1'));
  });

  it('Same folder: Gym A’s routines share 80×6, Gym B keeps 60×8', async () => {
    await setting('folder');
    expect(await readsFor(A1)).toEqual(sees(80, 6, 'A2'));
    expect(await readsFor(A2)).toEqual(sees(80, 6, 'A2'));
    expect(await readsFor(B1)).toEqual(sees(60, 8, 'B1'));
  });

  it('Same routine: each routine reads its own last time', async () => {
    await setting('routine');
    expect(await readsFor(A1)).toEqual(sees(100, 5, 'A1'));
    expect(await readsFor(A2)).toEqual(sees(80, 6, 'A2'));
    expect(await readsFor(B1)).toEqual(sees(60, 8, 'B1'));
  });

  // R-660 D (29 Nov 2026, finding 1.4 / C7): a lift new to this routine but done in another one is no longer
  // "First time": a free weight keeps that workout's Target and says where it came from. The scoped read stays
  // empty (R-727: the card then falls back to that same workout; r727PreviousFallback.test.ts).
  it('a routine never done: PREVIOUS empty, the Target from another routine', async () => {
    await setting('routine');
    const { addExerciseToRoutine, createRoutine } = await import('@/tracker/db/routineRepo');
    const fresh = await createRoutine({ name: 'Gym A Push 3', dayType: 'push' });
    await addExerciseToRoutine(fresh, bench, { targetSets: 3, repRangeMin: 5, repRangeMax: 8 });
    const { historyScopeFor } = await import('@/tracker/db/historyScope');
    const { getBoundedExerciseHistories } = await import('@/tracker/db/exerciseHistory');
    const scope = await historyScopeFor(fresh);
    expect((await getBoundedExerciseHistories([bench], 1, { skipEasy: true, scope })).get(bench)).toEqual([]);
    const { getTargetsForCards } = await import('@/tracker/services/coachTargets');
    const t = (await getTargetsForCards(fresh, [{ key: 'c', exerciseId: bench }])).get('c')!;
    expect(t.rule).not.toBe('R0');
    expect(t.otherRoutine).toBe(true);
    expect(t.pickWeight).toBeFalsy();
    expect(t.reason).toMatch(/^New in this routine\. Done before in /);
    // No box: under "Same routine" there is no last time in this routine to beat.
    expect((t as { lastSets?: unknown }).lastSets).toBeUndefined();
  });
});

describe('R-61 (owner, 22 Oct 2026): the newest workout of the lift, in any folder', () => {
  /** Moves the bench workouts of `routineId` to `daysAgo` days before today. */
  async function backdate(routineId: string, daysAgo: number): Promise<void> {
    const { todayISO } = await import('@/lib/date');
    const d = new Date(`${todayISO()}T12:00:00`);
    d.setDate(d.getDate() - daysAgo);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const { getDb } = await import('@/db');
    await getDb().runAsync('UPDATE workout_sessions SET date_iso = ? WHERE routine_id = ?', [iso, routineId]);
  }
  const targetOf = async (routineId: string) => {
    const { getTargetsForCards } = await import('@/tracker/services/coachTargets');
    return (await getTargetsForCards(routineId, [{ key: 'c', exerciseId: bench }])).get('c')!;
  };

  it('Any workout: done since in ANOTHER folder (Gym B, today), that workout leads the Target', async () => {
    await setting('any');
    await backdate(A1, 10);
    await backdate(A2, 9);
    const t = await targetOf(A1);
    expect(t.last?.weightKg).toBe(60);
    expect(t.rule).not.toBe('R1b');
  });

  it('Any workout (R-138): the newest workout leads even in ONE folder, as PREVIOUS shows it; Same routine keeps its own', async () => {
    await setting('any');
    await backdate(A1, 10);
    await backdate(B1, 9);
    await backdate(A2, 1);
    // Whichever workout PREVIOUS shows as last time, A1's Target reads that one (never its own 100 x 5).
    const r = await readsFor(A1);
    expect(r.target).toBe(r.previous);
    expect((await targetOf(A1)).last?.weightKg).not.toBe(100);
    // Separate heavy and light days: "Same routine".
    await setting('routine');
    expect((await targetOf(A1)).last?.weightKg).toBe(100);
  });

  it('Same routine: a break is a break from the lift — done elsewhere since, never "lighter after a break"', async () => {
    await setting('routine');
    await backdate(A1, 70);
    const t = await targetOf(A1);
    expect(t.rule).not.toBe('R1b');
    expect(t.rule).not.toBe('R1');
    // R-961 (owner, 10 Dec 2026): F350 is held back (switch off), so the routine keeps its OWN numbers (100 x 5), as
    // PREVIOUS shows them; only the break clock reads every workout (the released R-61 rule).
    expect(t.last?.weightKg).toBe(100);
    // R-951 (F350), switch on: the routine's own last time is 70 days old, over 8 weeks, and the lift was done
    // elsewhere since (60 x 8), so the Target plans from that newer workout, as PREVIOUS would.
    const { STALE_SCOPE_RULE } = await import('@/tracker/db/historyScope');
    const { forgetTargetMemo } = await import('@/tracker/services/coachTargets');
    STALE_SCOPE_RULE.on = true;
    forgetTargetMemo();
    try {
      const on = await targetOf(A1);
      expect(on.last?.weightKg).toBe(60);
      expect(on.rule).not.toBe('R1b');
    } finally {
      STALE_SCOPE_RULE.on = false;
      forgetTargetMemo();
    }
    // Without the newer workout elsewhere, 70 days is a break.
    await backdate(A2, 70);
    await backdate(B1, 70);
    expect((await targetOf(A1)).rule).toBe('R1b');
  });
});

describe('the live workout', () => {
  it('review fix: the choice is frozen at the start — a change mid-workout applies from the next one', async () => {
    await setting('folder');
    const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
    await useActiveWorkout.getState().startFromPlanDay(A1);
    expect(useActiveWorkout.getState().previousFrom).toBe('folder');
    // Changed in Settings mid-workout: an exercise added now still reads Gym A (80 × 6), not
    // every workout (60 × 8).
    await setting('any');
    const { getExerciseById } = await import('@/db/repos/exerciseRepo');
    await useActiveWorkout.getState().addExercise((await getExerciseById(bench))!);
    expect(useActiveWorkout.getState().exercises[1].previousSets[0]).toMatchObject({ weightKg: 80, reps: 6 });
    await useActiveWorkout.getState().discard();
    // The next workout uses the new setting.
    await useActiveWorkout.getState().startFromPlanDay(A1);
    expect(useActiveWorkout.getState().previousFrom).toBe('any');
    expect(useActiveWorkout.getState().exercises[0].previousSets[0]).toMatchObject({ weightKg: 60, reps: 8 });
    await useActiveWorkout.getState().discard();
  });

  it('a routine started under Same folder: its card’s PREVIOUS, note and Target come from Gym A', async () => {
    await setting('folder');
    const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
    const { useTargets } = await import('@/tracker/store/targetStore');
    await useActiveWorkout.getState().startFromPlanDay(A1);
    const card = useActiveWorkout.getState().exercises[0];
    expect(card.previousSets.map((p) => `${p.weightKg}×${p.reps}`)).toEqual(['80×6', '80×6', '80×6']);
    expect(card.note).toBe('note from A2');
    expect(useTargets.getState().targets.get(card.key)?.last?.weightKg).toBe(80);
    // An exercise added on the spot reads the same scope.
    const { getExerciseById } = await import('@/db/repos/exerciseRepo');
    await useActiveWorkout.getState().addExercise((await getExerciseById(bench))!);
    expect(useActiveWorkout.getState().exercises[1].previousSets[0]).toMatchObject({ weightKg: 80, reps: 6 });
    await useActiveWorkout.getState().discard();
  });

  it('an empty workout (no routine) always reads every workout', async () => {
    await setting('routine');
    const { historyScopeFor } = await import('@/tracker/db/historyScope');
    expect(await historyScopeFor('')).toBeNull();
    expect(await historyScopeFor(null)).toBeNull();
    expect(await historyScopeFor('no-such-routine')).toBeNull();
    const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
    const { getExerciseById } = await import('@/db/repos/exerciseRepo');
    useActiveWorkout.getState().startEmpty();
    await useActiveWorkout.getState().addExercise((await getExerciseById(bench))!);
    const card = useActiveWorkout.getState().exercises[0];
    expect(card.previousSets[0]).toMatchObject({ weightKg: 60, reps: 8 });
    expect(card.note).toBe('note from B1');
    await useActiveWorkout.getState().discard();
  });

  it('a remembered Target never crosses a setting change (and the screen’s query changes with it)', async () => {
    const { getTargetsForCards } = await import('@/tracker/services/coachTargets');
    const last = async () => (await getTargetsForCards(A1, [{ key: 'c', exerciseId: bench }])).get('c')!.last!.weightKg;
    // R-138: under Any workout the Target reads the newest workout (B1: 60), as PREVIOUS does.
    await setting('any');
    expect(await last()).toBe(60);
    expect(await last()).toBe(60); // from memory
    await setting('folder');
    expect(await last()).toBe(80);
    await setting('routine');
    expect(await last()).toBe(100);
    await setting('folder');
    expect(await last()).toBe(80);
    await setting('any');
    expect(await last()).toBe(60);
    const { querySignature, targetQuery } = await import('@/tracker/store/targetStore');
    const sig = (previousFrom: PreviousFrom) => querySignature(targetQuery(A1, [], { easy: false, effort: false, previousFrom }));
    expect(new Set([sig('any'), sig('routine'), sig('folder')]).size).toBe(3);
    // Without an explicit choice the query reads the setting now.
    await setting('folder');
    expect(querySignature(targetQuery(A1, [], { easy: false, effort: false }))).toBe(sig('folder'));
  });
});

describe('older workouts with no known routine count by their name', () => {
  it('NULL routine by title (case and spaces ignored), a gone routine by title, an old import by its notes; never an empty workout', async () => {
    await setting('routine');
    // Each newer than the gyms' workouts, so each one is "last time" wherever it counts.
    await logBench(null, '  gym a   PUSH 1 ', 90, 4, 'imported A1');
    await logBench('deleted-routine', NAMES.A2, 70, 7, 'gone A2');
    await logBench(null, null, 50, 9, 'old import B1', `${NAMES.B1}\nfelt strong`);
    await logBench('', NAMES.A1, 40, 10, 'empty workout'); // '' = no routine: never in a routine's scope
    expect((await readsFor(A1)).previous).toBe('90×4');
    expect((await readsFor(A2)).previous).toBe('70×7');
    expect((await readsFor(B1)).previous).toBe('50×9');
    expect((await readsFor(B1)).note).toBe('old import B1');
    // A workout of an existing routine of another folder never counts by its name.
    await logBench(B1, NAMES.A1, 30, 12, 'B1 named like A1');
    expect((await readsFor(A1)).previous).toBe('90×4');
    // Same folder: Gym A's newest is the gone-routine workout named "Gym A Push 2".
    await setting('folder');
    expect((await readsFor(A1)).previous).toBe('70×7');
    // Any workout: the newest of all.
    await setting('any');
    expect((await readsFor(A1)).previous).toBe('30×12');
  });
});

// 13 Oct 2026 audit: imported workouts (no routine id) must keep counting as their routine when
// the member renames it (A3), and a Repeat / an edit of one reads that routine's scope (A2).
describe('imported workouts stay with their routine', () => {
  it('A3: renaming a routine keeps its imported history (PREVIOUS still 90×4 under Same routine)', async () => {
    await setting('routine');
    const imported = await logBench(null, NAMES.A1, 90, 4, 'imported A1');
    expect((await readsFor(A1)).previous).toBe('90×4');
    const { updateRoutine } = await import('@/tracker/db/routineRepo');
    await updateRoutine(A1, { name: 'Gym A Push' });
    expect((await readsFor(A1)).previous).toBe('90×4');
    expect(db.all<{ routine_id: string | null }>('SELECT routine_id FROM workout_sessions WHERE id = ?', [imported])[0].routine_id).toBe(A1);
  });

  it('A3: a name two routines share is left alone (those workouts count for both by name)', async () => {
    await setting('routine');
    const { updateRoutine } = await import('@/tracker/db/routineRepo');
    await updateRoutine(B1, { name: NAMES.A1 }); // B1 now shares A1's name
    const imported = await logBench(null, NAMES.A1, 90, 4, 'imported');
    await updateRoutine(A1, { name: 'Gym A Push' });
    expect(db.all<{ routine_id: string | null }>('SELECT routine_id FROM workout_sessions WHERE id = ?', [imported])[0].routine_id).toBeNull();
  });

  it('A2: a Repeat of an imported workout reads the scope of the routine of its name', async () => {
    await setting('folder');
    const imported = await logBench(null, NAMES.A1, 100, 5, 'imported A1');
    await logBench(B1, NAMES.B1, 60, 8, 'newer from B1');
    const { routineIdByName } = await import('@/tracker/db/historyScope');
    expect(await routineIdByName('  gym a PUSH 1 ')).toBe(A1);
    expect(await routineIdByName('Never a routine')).toBeNull();
    const { getSessionSummary } = await import('@/tracker/services/finishSummary');
    const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
    const data = (await getSessionSummary(imported))!;
    await useActiveWorkout.getState().startFromSession(data.session);
    const s = useActiveWorkout.getState();
    expect(s.routineId).toBe(A1);
    // Gym A's newest Bench is the imported 100×5 — never Gym B's newer 60×8.
    expect(s.exercises[0].previousSets[0]).toMatchObject({ weightKg: 100, reps: 5 });
    await useActiveWorkout.getState().discard();
  });
});
