/**
 * R-727 (F285, the owner's own find R-643, 28 Nov 2026), against REAL SQL (test/helpers/realDb.ts).
 * "Same routine": an exercise new to this routine but done in another workout starts with that workout's
 * numbers (PREVIOUS, the row hints, the "Previous: <day> · <workout>" line) instead of blank. From the second
 * time in this routine, its own numbers take over. "Any workout" is unchanged. Rows match
 * docs/designs/R-727-examples.md (the row number is in each test's name); the table is printed to the log.
 *
 * Folder "Gym A": Push A, Push B. Folder "Gym B": Push C. The member opens Push B.
 * Pushed first as expected-to-fail (G3); the build (G4) turned each back into a plain test.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { OnboardingInput } from '@/onboarding/form';
import type { PreviousFrom } from '@/tracker/store/trackerPrefsStore';
import { bootRealApp, type RealDb } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });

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

let db: RealDb;
let seq = 0;
const R: Record<'A' | 'B' | 'C', string> = { A: '', B: '', C: '' };
const NAMES = { A: 'Push A', B: 'Push B', C: 'Push C' } as const;
const table: string[] = [];

const exId = (name: string): string => {
  const row = db.all<{ id: string }>('SELECT id FROM exercises WHERE name = ?', [name])[0];
  if (!row) throw new Error(`not in library: ${name}`);
  return row.id;
};

/** A library exercise of this equipment (barbell, dumbbell, machine). */
const exOf = (equipment: string): { id: string; name: string } => {
  const row = db.all<{ id: string; name: string }>(
    'SELECT id, name FROM exercises WHERE equipment = ? AND catalog_key IS NOT NULL ORDER BY name LIMIT 1',
    [equipment],
  )[0];
  if (!row) throw new Error(`no ${equipment} exercise`);
  return row;
};

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface LoggedSet {
  ex: string;
  kg: number;
  reps: number;
  warm?: boolean;
  drop?: boolean;
}

/** One finished workout of `routine` on `dateISO` (an easy week when `easy`). */
function addWorkout(dateISO: string, routine: 'A' | 'B' | 'C', sets: LoggedSet[], opts: { easy?: boolean } = {}): string {
  seq += 1;
  const id = `w${String(seq).padStart(3, '0')}`;
  const [y, m, d] = dateISO.split('-').map(Number);
  const start = new Date(y, m - 1, d, 18, 0, 0, 7).getTime();
  db.raw.run(
    "INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, notes, source) VALUES (?, ?, ?, ?, 'push', NULL, 'manual')",
    [id, dateISO, start, start + 3_600_000],
  );
  db.raw.run('UPDATE workout_sessions SET routine_id = ?, title = ?, easy_week = ? WHERE id = ?', [R[routine], NAMES[routine], opts.easy ? 1 : 0, id]);
  sets.forEach((s, i) =>
    db.raw.run(
      'INSERT INTO set_entries (id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup, set_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [`${id}-${i}`, id, s.ex, i + 1, s.kg, s.reps, s.warm ? 1 : 0, s.drop ? 'drop' : null],
    ),
  );
  return id;
}

async function setting(v: PreviousFrom): Promise<void> {
  const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
  useTrackerPrefs.getState().setPreviousFrom(v);
}

/** What one card shows: PREVIOUS per row, each row's hint, the line under the name. */
async function view(card: import('@/tracker/store/activeWorkoutStore').DraftExercise) {
  const { fillForSet, prevForSet } = await import('@/tracker/store/activeWorkoutStore');
  const { cardSourceLine } = await import('@/tracker/lib/previousSource');
  return {
    card,
    line: cardSourceLine(card, 'metric')?.text ?? null,
    previous: card.sets.map((s) => prevForSet(card, s.key)),
    hints: card.sets.map((s) => fillForSet(card, s.key, null)),
    warmRows: card.sets.filter((s) => s.isWarmup).length,
  };
}

/** Start Push B under `v` and return the card of `exerciseId`. */
async function startB(v: PreviousFrom, exerciseId: string) {
  await setting(v);
  const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
  await useActiveWorkout.getState().startFromPlanDay(R.B);
  const card = useActiveWorkout.getState().exercises.find((e) => e.exerciseId === exerciseId);
  if (!card) throw new Error('card missing');
  const out = await view(card);
  await useActiveWorkout.getState().discard();
  return out;
}

const pair = (p: { weightKg: number; reps: number } | null | undefined): [number, number] | null => (p ? [p.weightKg, p.reps] : null);

function print(row: string, setting: PreviousFrom, v: Awaited<ReturnType<typeof view>>): void {
  table.push(`| ${row} | ${setting} | ${v.line ?? '-'} | ${v.previous.map((p) => (p ? `${p.weightKg}x${p.reps}` : '-')).join(', ')} | ${v.hints.map((h) => (h ? `${h.weightKg}/${h.reps}` : '-')).join(', ')} |`);
}

beforeEach(async () => {
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
  db.raw.run('DELETE FROM personal_records');
  db.raw.run('DELETE FROM set_entries');
  db.raw.run('DELETE FROM workout_sessions');
  seq = 0;
  const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
  useTrackerPrefs.persist.setOptions({ storage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } });
  const { setDisplayUnits } = await import('@/lib/units');
  setDisplayUnits('metric');
  const ids = [exId('Barbell Bench Press'), exOf('dumbbell').id, exOf('machine').id];
  const rows = ids.map((exerciseId) => ({ exerciseId, sets: 3, repMin: 8, repMax: 12 }));
  const { createFolderWithRoutines } = await import('@/tracker/db/folderRepo');
  const gymA = await createFolderWithRoutines('Gym A', [
    { name: NAMES.A, dayType: 'push', exercises: rows },
    { name: NAMES.B, dayType: 'push', exercises: rows },
  ]);
  const gymB = await createFolderWithRoutines('Gym B', [{ name: NAMES.C, dayType: 'push', exercises: rows }]);
  const idOf = (plan: string, name: string): string =>
    db.all<{ id: string }>('SELECT id FROM plan_days WHERE plan_id = ? AND name = ?', [plan, name])[0].id;
  R.A = idOf(gymA, NAMES.A);
  R.B = idOf(gymA, NAMES.B);
  R.C = idOf(gymB, NAMES.C);
});

afterEach(async () => {
  const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
  if (useActiveWorkout.getState().active) await useActiveWorkout.getState().discard();
  if (table.length > 0) console.log(['| row | setting | line | PREVIOUS | row hints |', ...table.splice(0)].join('\n'));
});

const bench = (): string => exId('Barbell Bench Press');
const three = (kg: number, reps: number): LoggedSet[] => [0, 1, 2].map(() => ({ ex: bench(), kg, reps }));

describe('R-727: an exercise new to this routine starts with its latest numbers from any workout', () => {
  it('row 1: never done anywhere: blank, no line (unchanged)', async () => {
    const v = await startB('routine', bench());
    print('1', 'routine', v);
    expect(v.card.previousSets).toEqual([]);
    expect(v.line).toBeNull();
    expect(v.hints.every((h) => h == null)).toBe(true);
  });

  it('row 2: done only in Push A: PREVIOUS, the hints and the line all come from Push A', async () => {
    addWorkout(daysAgo(6), 'A', [{ ex: bench(), kg: 20, reps: 16 }, { ex: bench(), kg: 20, reps: 14 }]);
    const v = await startB('routine', bench());
    print('2', 'routine', v);
    expect(pair(v.previous[0])).toEqual([20, 16]);
    expect(pair(v.previous[1])).toEqual([20, 14]);
    expect(pair(v.hints[0])).toEqual([20, 16]);
    expect(pair(v.hints[1])).toEqual([20, 14]);
    expect(v.card.lastFrom?.name).toBe(NAMES.A);
    expect(v.line).toMatch(/^Previous: .+ · Push A$/);
  });

  it('row 2 parity (and rows 4, 5): the card shows exactly what "Any workout" shows, kg and lb, barbell and dumbbell', async () => {
    const db1 = exOf('dumbbell').id;
    addWorkout(daysAgo(6), 'A', [...three(100, 8), { ex: db1, kg: 20, reps: 12 }, { ex: db1, kg: 20, reps: 12 }]);
    const { setDisplayUnits } = await import('@/lib/units');
    for (const units of ['metric', 'imperial'] as const) {
      setDisplayUnits(units);
      for (const id of [bench(), db1]) {
        const any = await startB('any', id);
        const mine = await startB('routine', id);
        print(`2/4/5 ${units}`, 'routine', mine);
        expect(mine.card.previousSets).toEqual(any.card.previousSets);
        expect(mine.hints).toEqual(any.hints);
        expect(mine.line).toBe(any.line);
        expect(mine.card.previousSets.length).toBeGreaterThan(0);
      }
    }
  });

  it('row 2a: a card added mid-workout reads the same way', async () => {
    addWorkout(daysAgo(6), 'A', three(60, 10));
    await setting('routine');
    const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
    const { getExerciseById } = await import('@/db/repos/exerciseRepo');
    await useActiveWorkout.getState().startFromPlanDay(R.B);
    await useActiveWorkout.getState().addExercise((await getExerciseById(bench()))!);
    const added = useActiveWorkout.getState().exercises.at(-1)!;
    const v = await view(added);
    print('2a', 'routine', v);
    expect(pair(v.previous[0])).toEqual([60, 10]);
    expect(added.lastFrom?.name).toBe(NAMES.A);
  });

  it('row 2b: "Any workout" is unchanged', async () => {
    addWorkout(daysAgo(6), 'A', three(60, 10));
    const v = await startB('any', bench());
    print('2b', 'any', v);
    expect(pair(v.previous[0])).toEqual([60, 10]);
    expect(v.card.lastFrom?.name).toBe(NAMES.A);
  });

  it('row 2c: a workout left open under the retired "Same folder" reads the same way', async () => {
    addWorkout(daysAgo(6), 'C', three(60, 10));
    const v = await startB('folder', bench());
    print('2c', 'folder', v);
    expect(pair(v.previous[0])).toEqual([60, 10]);
    expect(v.card.lastFrom?.name).toBe(NAMES.C);
  });

  it('row 3 and 15: from the second time in this routine, its own numbers win (even older and lighter)', async () => {
    addWorkout(daysAgo(20), 'B', three(60, 10));
    addWorkout(daysAgo(6), 'A', three(80, 8));
    const v = await startB('routine', bench());
    print('3/15', 'routine', v);
    expect(pair(v.previous[0])).toEqual([60, 10]);
    expect(v.card.lastFrom?.name).toBe(NAMES.B);
  });

  it('row 6: a deleted workout is never read', async () => {
    const gone = addWorkout(daysAgo(6), 'A', three(60, 10));
    const { deleteSession } = await import('@/db/repos/workoutRepo');
    await deleteSession(gone);
    const v = await startB('routine', bench());
    print('6', 'routine', v);
    expect(v.card.previousSets).toEqual([]);
    expect(v.line).toBeNull();
  });

  it('row 6b: the newest Push A workout deleted: the one before it is read', async () => {
    addWorkout(daysAgo(12), 'A', three(55, 10));
    const gone = addWorkout(daysAgo(6), 'A', three(60, 10));
    const { deleteSession } = await import('@/db/repos/workoutRepo');
    await deleteSession(gone);
    const v = await startB('routine', bench());
    print('6b', 'routine', v);
    expect(pair(v.previous[0])).toEqual([55, 10]);
  });

  it('row 7: an easy week is skipped: the normal workout before it is read', async () => {
    addWorkout(daysAgo(6), 'A', three(60, 10));
    addWorkout(daysAgo(3), 'A', three(50, 6), { easy: true });
    const v = await startB('routine', bench());
    print('7', 'routine', v);
    expect(pair(v.previous[0])).toEqual([60, 10]);
    expect(v.previous.some((p) => p?.weightKg === 50)).toBe(false);
  });

  it('row 7a: only an easy week on record: blank, no line', async () => {
    addWorkout(daysAgo(3), 'A', three(50, 6), { easy: true });
    const v = await startB('routine', bench());
    print('7a', 'routine', v);
    expect(v.card.previousSets).toEqual([]);
    expect(v.line).toBeNull();
  });

  it('row 11: last time\'s warm-ups from another routine add no warm-up rows to Push B', async () => {
    addWorkout(daysAgo(6), 'A', [{ ex: bench(), kg: 40, reps: 10, warm: true }, { ex: bench(), kg: 60, reps: 5, warm: true }, ...three(80, 8)]);
    const v = await startB('routine', bench());
    print('11', 'routine', v);
    expect(v.warmRows).toBe(0);
    expect(v.card.sets.length).toBe(3);
  });

  it('row 13: done only in the other folder (Push C): read too (the latest time anywhere)', async () => {
    addWorkout(daysAgo(6), 'C', three(60, 10));
    const v = await startB('routine', bench());
    print('13', 'routine', v);
    expect(pair(v.previous[0])).toEqual([60, 10]);
    expect(v.card.lastFrom?.name).toBe(NAMES.C);
  });

  it('row 14: 2 sets last time, 3 planned: set 3 has no PREVIOUS and follows the row above', async () => {
    addWorkout(daysAgo(6), 'A', [{ ex: bench(), kg: 80, reps: 8 }, { ex: bench(), kg: 80, reps: 8 }]);
    const v = await startB('routine', bench());
    print('14', 'routine', v);
    expect(pair(v.previous[1])).toEqual([80, 8]);
    expect(v.previous[2]).toBeNull();
    expect(v.hints[2]?.weightKg).toBe(80);
  });

  it('row 9: a machine new to this routine shows PREVIOUS from Push A too', async () => {
    const m = exOf('machine').id;
    addWorkout(daysAgo(6), 'A', [0, 1, 2].map(() => ({ ex: m, kg: 120, reps: 10 })));
    const v = await startB('routine', m);
    print('9', 'routine', v);
    expect(pair(v.previous[0])).toEqual([120, 10]);
    // G5 review item 1: machines differ between gyms, so no row hints that machine's weight, even before the
    // Target has loaded (no Target here). The reps may still follow.
    expect(v.card.prevElsewhere).toBe(true);
    expect(v.hints.every((h) => h == null || h.weightKg == null)).toBe(true);
  });

  it('row 9 (free weight): a dumbbell new to this routine still hints its weight', async () => {
    const d = exOf('dumbbell').id;
    addWorkout(daysAgo(6), 'A', [0, 1, 2].map(() => ({ ex: d, kg: 22.5, reps: 10 })));
    const v = await startB('routine', d);
    expect(v.card.prevElsewhere).toBe(true);
    expect(v.hints[0]?.weightKg).toBe(22.5);
  });

  it('row 9 (own history): a machine done in this routine before hints its own weight', async () => {
    const m = exOf('machine').id;
    addWorkout(daysAgo(6), 'B', [0, 1, 2].map(() => ({ ex: m, kg: 90, reps: 10 })));
    const v = await startB('routine', m);
    expect(v.card.prevElsewhere).toBeUndefined();
    expect(v.hints[0]?.weightKg).toBe(90);
  });

  it('row 11b: another routine\'s drop set adds no drop row to Push B', async () => {
    addWorkout(daysAgo(6), 'A', [...three(80, 8), { ex: bench(), kg: 60, reps: 10, drop: true }]);
    const v = await startB('routine', bench());
    print('11b', 'routine', v);
    expect(v.card.sets.some((s) => s.setType === 'drop')).toBe(false);
    expect(v.card.sets.length).toBe(3);
  });
});

describe('R-727: editing a past workout of Push B (rows 8, 8a)', () => {
  async function openEditor(sessionId: string) {
    const { getSessionDetail } = await import('@/db/repos/workoutRepo');
    const { useActiveWorkout } = await import('@/tracker/store/activeWorkoutStore');
    // The History card hands the editor the workout WITH its routine and name (finishSummary); the
    // plain repo read has neither, which would read every workout and hide the scope under test.
    const row = db.all<{ routine_id: string | null; title: string | null }>('SELECT routine_id, title FROM workout_sessions WHERE id = ?', [sessionId])[0];
    const detail = (await getSessionDetail(sessionId))!;
    await useActiveWorkout.getState().startEditingSession({ ...detail, title: row.title, routineId: row.routine_id });
    return useActiveWorkout.getState().exercises.find((e) => e.exerciseId === bench())!;
  }

  it('row 8: Push A done only AFTER the edited workout: never read', async () => {
    await setting('routine');
    const edited = addWorkout(daysAgo(10), 'B', three(70, 8));
    addWorkout(daysAgo(6), 'A', three(60, 10));
    const card = await openEditor(edited);
    print('8', 'routine', await view(card));
    expect(card.previousSets).toEqual([]);
  });

  it('row 8a: Push A done BEFORE the edited workout: its numbers and its line', async () => {
    await setting('routine');
    addWorkout(daysAgo(12), 'A', three(60, 10));
    const edited = addWorkout(daysAgo(10), 'B', three(70, 8));
    const card = await openEditor(edited);
    print('8a', 'routine', await view(card));
    expect(pair(card.previousSets[0])).toEqual([60, 10]);
    expect(card.lastFrom?.name).toBe(NAMES.A);
  });

  it('row 8a easy week: the edit skips an easy week of Push A like every other read', async () => {
    await setting('routine');
    addWorkout(daysAgo(14), 'A', three(60, 10));
    addWorkout(daysAgo(12), 'A', three(50, 6), { easy: true });
    const edited = addWorkout(daysAgo(10), 'B', three(70, 8));
    const card = await openEditor(edited);
    expect(pair(card.previousSets[0])).toEqual([60, 10]);
  });
});
