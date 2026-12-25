/**
 * F350 (R-938 on 8 Dec 2026, R-1108 on 21 Dec 2026), against REAL SQL (test/helpers/realDb.ts).
 *
 * The owner added "Machine Lat Pulldown" during a workout. The card said "Previous: 17 Dec 2024", 105 kg x 11, 9, 7.
 * He did this exercise on 17 Dec 2026, and not at 105 kg. On 8 Dec 2026 the same exercise said "26 Dec 2024".
 *
 * The case is rebuilt through the app's own path: a Hevy file read and written by the import, routines made by the
 * folder code, a workout started from a routine, and `addExercise` in that workout. Days are counted from today, so the
 * test holds on every day: NEWEST is 4 days ago and OLD is the same day and month two years before it.
 *
 * The rule (one for all exercises, also one that is added): the routine's own number for 8 weeks, then the newest one.
 *
 *  - "the fault": what a member must see. Red until openspec/changes/previous-is-the-newest is built.
 *  - "the note": it follows PREVIOUS only when PREVIOUS left the routine's old workout; every other note stays as it was.
 *  - "a workout that is opened again": it was saved by the app without the rule, then the app was updated.
 *  - "still works": what must not change.
 *  - "ruled out": causes that give the NEWEST workout, so they cannot make his picture.
 *  - "also shows an old workout": other ways to an old line, each with what tells it apart from his two reports.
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
  experience: 'intermediate',
  age: 30,
  heightCm: 175,
  gymName: 'Test Gym',
  bodyWeightKg: 78,
  targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
};

const LIFT = 'Machine Lat Pulldown';
const HEVY_LIFT = 'Lat Pulldown (Machine)';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const HEAD = 'title,start_time,end_time,description,exercise_title,superset_id,exercise_notes,set_index,set_type,weight_kg,reps,distance_km,duration_seconds,rpe';

let db: RealDb;
let seq = 0;

const p2 = (n: number): string => String(n).padStart(2, '0');
const isoOf = (d: Date): string => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const dateOf = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
const plusDays = (iso: string, n: number): string => {
  const d = dateOf(iso);
  d.setDate(d.getDate() + n);
  return isoOf(d);
};
const daysAgo = (n: number): string => plusDays(isoOf(new Date()), -n);
/** The same day and month, two years before (29 Feb becomes 28 Feb). */
const twoYearsBefore = (iso: string): string => `${Number(iso.slice(0, 4)) - 2}${iso.slice(4) === '-02-29' ? '-02-28' : iso.slice(4)}`;

const NEWEST = daysAgo(4);
const OLD = twoYearsBefore(NEWEST);
const OLD_B = plusDays(OLD, 9);

/** A time as Hevy writes it: "17 Dec 2024, 18:30". */
const hevyTime = (iso: string, h = 18): string => `"${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}, ${h}:30"`;

interface FileWorkout {
  title: string;
  day: string;
  kg: number;
  reps: number[];
  note?: string;
  /** A second block of the exercise in the same workout, after another exercise. */
  secondBlock?: { kg: number; reps: number[] };
  time?: (iso: string, h?: number) => string;
}

function hevyFile(list: readonly FileWorkout[]): string {
  const out = [HEAD];
  for (const w of list) {
    const t = w.time ?? hevyTime;
    const row = (ex: string, i: number, kg: number, reps: number, note = ''): string => `"${w.title}",${t(w.day)},${t(w.day, 19)},"",${ex},,"${note}",${i},normal,${kg},${reps},,,`;
    w.reps.forEach((r, i) => out.push(row(HEVY_LIFT, i, w.kg, r, w.note)));
    out.push(row('Seated Cable Row - V Grip (Cable)', 0, 50, 12));
    w.secondBlock?.reps.forEach((r, i) => out.push(row(HEVY_LIFT, i, w.secondBlock!.kg, r)));
  }
  return out.join('\n');
}

async function importFile(list: readonly FileWorkout[]): Promise<void> {
  const { parseHevyBase64, runImport } = await import('@/tracker/services/hevyImport');
  await runImport(parseHevyBase64(Buffer.from(hevyFile(list), 'utf8').toString('base64')), { mode: 'merge' });
}

/** His two workouts of December 2024, in the two routines he used then. */
const HEVY_2024: readonly FileWorkout[] = [
  { title: 'Pull 2', day: OLD, kg: 105, reps: [11, 9, 7], note: 'seat on 4, elbows down' },
  { title: 'Pull 1', day: OLD_B, kg: 105, reps: [9, 8, 7] },
];

const exId = (name: string): string => {
  const row = db.all<{ id: string }>('SELECT id FROM exercises WHERE name = ?', [name])[0];
  if (!row) throw new Error(`not in library: ${name}`);
  return row.id;
};

/** Routines "Pull 1" and "Pull 2" (with the pulldown in `withLift`; named twice = twice in it), as the routine screens save them. */
async function makeRoutines(withLift: readonly string[] = []): Promise<Record<string, string>> {
  const { createFolderWithRoutines } = await import('@/tracker/db/folderRepo');
  const rowOf = (name: string) => ({ exerciseId: exId(name), sets: 3, repMin: 8, repMax: 12 });
  const folder = await createFolderWithRoutines(
    'Gym',
    ['Pull 1', 'Pull 2'].map((name) => ({ name, dayType: 'pull' as const, exercises: [rowOf('Barbell Row'), ...withLift.filter((x) => x === name).map(() => rowOf(LIFT))] })),
  );
  const ids: Record<string, string> = {};
  for (const r of db.all<{ id: string; name: string }>('SELECT id, name FROM plan_days WHERE plan_id = ?', [folder])) ids[r.name] = r.id;
  return ids;
}

/** A workout done in the app, as Finish stores it. `routineId` '' = an empty workout ("Morning workout"). */
function doneInApp(day: string, kg: number, reps: readonly number[], o: { routineId?: string; title?: string; exerciseId?: string; easy?: boolean; warm?: boolean; mode?: string; second?: { kg: number; reps: number[] } } = {}): string {
  seq += 1;
  const id = `app${seq}`;
  const at = dateOf(day);
  at.setHours(18, 0, 0, 7);
  db.raw.run('INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, notes, source, routine_id, title, easy_week) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)', [
    id, day, at.getTime(), at.getTime() + 3_600_000, 'pull', 'manual', o.routineId ?? '', o.title ?? 'Morning workout', o.easy ? 1 : 0,
  ]);
  reps.forEach((r, i) =>
    db.raw.run('INSERT INTO set_entries (id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup, load_mode) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
      `${id}-${i}`, id, o.exerciseId ?? exId(LIFT), i + 1, kg, r, o.warm ? 1 : 0, o.mode ?? null,
    ]),
  );
  // The second card of the exercise in the same workout.
  o.second?.reps.forEach((r, i) =>
    db.raw.run('INSERT INTO set_entries (id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup, card_index) VALUES (?, ?, ?, ?, ?, ?, 0, 1)', [
      `${id}-b${i}`, id, o.exerciseId ?? exId(LIFT), reps.length + i + 1, o.second!.kg, r,
    ]),
  );
  return id;
}

async function setting(v: PreviousFrom): Promise<void> {
  const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
  useTrackerPrefs.getState().setPreviousFrom(v);
}

type Card = import('@/tracker/store/activeWorkoutStore').DraftExercise;
const store = async () => (await import('@/tracker/store/activeWorkoutStore')).useActiveWorkout;
const cardOf = async (name: string): Promise<Card> => {
  const all = (await store()).getState().exercises.filter((e) => e.exerciseId === exId(name));
  const card = all[all.length - 1];
  if (!card) throw new Error(`no card: ${name}`);
  return card;
};
const exercise = async (name: string) => (await (await import('@/db/repos/exerciseRepo')).getExerciseById(exId(name)))!;

/** The owner's tap: a workout of `routineId` (null = an empty workout), then "Add exercise". */
async function addDuring(routineId: string | null, name = LIFT): Promise<Card> {
  const s = (await store()).getState();
  if (s.active) await s.discard();
  if (routineId) await s.startFromPlanDay(routineId);
  else s.startEmpty();
  await (await store()).getState().addExercise(await exercise(name));
  return cardOf(name);
}

/** The routine is started and has the exercise itself (every card read at once). */
async function startWith(routineId: string): Promise<Card> {
  const s = (await store()).getState();
  if (s.active) await s.discard();
  await s.startFromPlanDay(routineId);
  return cardOf(LIFT);
}

/** What the card says: "2024-12-17: 105x11, 105x9, 105x7". */
const shown = (c: Card): string => `${c.lastFrom?.dateISO ?? 'none'}: ${c.previousSets.map((s) => `${s.weightKg}x${s.reps}`).join(', ')}`;
const NEW_LINE = `${NEWEST}: 80x10, 80x10, 80x9`;
const OLD_LINE = `${OLD}: 105x11, 105x9, 105x7`;
const OLD_B_LINE = `${OLD_B}: 105x9, 105x8, 105x7`;

const note = (sessionId: string, text: string) => db.raw.run('UPDATE set_entries SET note = ? WHERE id = ?', [text, `${sessionId}-0`]);

/** The Targets as the workout screen loads them (the query of `active.tsx`), and what a card's weight box, the notification and the watch show. */
async function numbersOf(card: Card, units: 'metric' | 'imperial' = 'metric') {
  const { fillForSet, historyRoutineOf, isCorrecting } = await import('@/tracker/store/activeWorkoutStore');
  const { loadTargets, targetQuery, useTargets } = await import('@/tracker/store/targetStore');
  const { rowTargetFill } = await import('@/tracker/engine/progression');
  const { liveCardContent } = await import('@/tracker/services/liveCard');
  const st = (await store()).getState();
  await loadTargets(targetQuery(st.planDayId, st.exercises, { easy: false, effort: false, previousFrom: st.previousFrom ?? undefined, historyRoutineId: historyRoutineOf(st), loose: !isCorrecting(st) }));
  const t = useTargets.getState().targets.get(card.key);
  const fill = (e: Card, k: string, target = t) => fillForSet(e, k, target ? rowTargetFill(target) : null);
  const open = card.sets.find((x) => !x.done)!.key;
  const live = liveCardContent({ startedAt: 1, exercises: [card] }, (e, k) => fill(e, k), units);
  return {
    target: t ? `${t.last?.dateISO}: ${t.last?.weightKg}` : 'none',
    targetKg: t?.targetWeightKg ?? null,
    box: fill(card, open)?.weightKg ?? 'empty',
    boxNoTarget: fillForSet(card, open, null)?.weightKg ?? 'empty',
    notification: live.text,
    watchBox: live.watch?.entry?.w ?? 'empty',
    watchGoal: live.watch?.goal ?? '',
  };
}

/**
 * The app is closed with a workout open, updated, and opened again: the saved workout holds the numbers of the app
 * without the rule (the routine's own workout of two years ago). `tick` = one set was done before.
 */
async function reopenedAfterUpdate(routineId: string, tick: boolean): Promise<Card> {
  const added = await addDuring(routineId);
  if (tick) (await store()).getState().toggleDone(added.key, added.sets[0].key, { weightKg: 100, reps: 10 });
  await closeAndOpen((all) => {
    const card = all.find((e) => e.key === added.key)!;
    card.previousSets = [11, 9, 7].map((reps) => ({ weightKg: 105, reps }));
    card.lastFrom = { dateISO: OLD, name: 'Pull 2' };
    delete card.prevElsewhere;
  });
  return cardOf(LIFT);
}

/** The app is closed with the workout open, and opened again; `change` = what the saved cards hold instead; `before` = just before it opens. */
async function closeAndOpen(change: (cards: Card[]) => void = () => undefined, before: () => void = () => undefined): Promise<void> {
  const S = await store();
  const { flushDraft } = await import('@/tracker/store/activeWorkoutStore');
  const { writeQueueIdle } = await import('@/db/writeQueue');
  await flushDraft();
  await writeQueueIdle();
  const saved = JSON.parse(db.all<{ value: string }>("SELECT value FROM meta WHERE key = 'activeWorkoutDraft'")[0].value) as { exercises: Card[] };
  change(saved.exercises);
  db.raw.run("UPDATE meta SET value = ? WHERE key = 'activeWorkoutDraft'", [JSON.stringify(saved)]);
  S.setState({ hydrated: false, active: false, exercises: [] });
  // A new start of the app has no Target in memory.
  (await import('@/tracker/store/targetStore')).useTargets.setState({ sig: null, plus: null, targets: new Map() });
  (await import('@/tracker/services/coachTargets')).forgetTargetMemo();
  before();
  await S.getState().hydrate();
}

/** Every card of the pulldown, in order. */
const liftCards = async (): Promise<Card[]> => (await store()).getState().exercises.filter((e) => e.exerciseId === exId(LIFT));

/** For each card: PREVIOUS and the last time its Target is planned from, as "day: kg". */
async function both(cards: readonly Card[]): Promise<string[][]> {
  const out: string[][] = [];
  for (const c of cards) out.push([`${c.lastFrom?.dateISO ?? 'none'}: ${c.previousSets[0]?.weightKg}`, (await numbersOf(c)).target]);
  return out;
}

/** An old workout opened with "Edit workout", as the history page does it. */
async function edit(sessionId: string): Promise<void> {
  const { getSessionDetail } = await import('@/db/repos/workoutRepo');
  const row = db.all<{ title: string | null; routine_id: string | null }>('SELECT title, routine_id FROM workout_sessions WHERE id = ?', [sessionId])[0];
  await (await store()).getState().startEditingSession({ ...(await getSessionDetail(sessionId))!, title: row.title, routineId: row.routine_id });
}

beforeEach(async () => {
  db = await bootRealApp();
  const { completeOnboarding } = await import('@/onboarding/db/dataActions');
  await completeOnboarding(MEMBER);
  for (const t of ['personal_records', 'set_entries', 'workout_sessions']) db.raw.run(`DELETE FROM ${t}`);
  seq = 0;
  const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
  useTrackerPrefs.persist?.setOptions?.({ storage: { getItem: () => null, setItem: () => undefined, removeItem: () => undefined } });
  const { setDisplayUnits } = await import('@/lib/units');
  setDisplayUnits('metric');
  await setting('routine');
});

afterEach(async () => {
  const s = (await store()).getState();
  if (s.active) await s.discard();
});

describe('F350, the fault: PREVIOUS is the newest number', () => {
  it('his case, the file came before the routine (known by its name only): added in Pull 2', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines();
    doneInApp(NEWEST, 80, [10, 10, 9]);
    expect(shown(await addDuring(r['Pull 2']))).toBe(NEW_LINE);
  });

  it('his case, the routine was there first (the file is linked to it): added in Pull 2', async () => {
    const r = await makeRoutines();
    await importFile(HEVY_2024);
    expect(db.count('workout_sessions', `routine_id = '${r['Pull 2']}'`)).toBe(1);
    doneInApp(NEWEST, 80, [10, 10, 9]);
    expect(shown(await addDuring(r['Pull 2']))).toBe(NEW_LINE);
  });

  it('both of his reports in one history: Pull 1 and Pull 2 give the same newest workout', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines();
    doneInApp(NEWEST, 80, [10, 10, 9]);
    const inPull1 = shown(await addDuring(r['Pull 1']));
    const inPull2 = shown(await addDuring(r['Pull 2']));
    console.log(`added in Pull 1 -> ${inPull1}\nadded in Pull 2 -> ${inPull2}`);
    expect([inPull1, inPull2]).toEqual([NEW_LINE, NEW_LINE]);
  });

  it('two exercises added at once, and an exercise swapped in', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines();
    doneInApp(NEWEST, 80, [10, 10, 9]);
    const S = await store();
    await S.getState().startFromPlanDay(r['Pull 2']);
    await S.getState().addExercises([await exercise(LIFT), await exercise('Lat Pulldown')]);
    const together = shown(await cardOf(LIFT));
    await S.getState().discard();
    await S.getState().startFromPlanDay(r['Pull 2']);
    await S.getState().swapExercise(S.getState().exercises[0].key, await exercise(LIFT));
    expect([together, shown(await cardOf(LIFT))]).toEqual([NEW_LINE, NEW_LINE]);
  });

  it('an exercise of the routine itself, two years after its own last time', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines(['Pull 2']);
    doneInApp(NEWEST, 80, [10, 10, 9]);
    await (await store()).getState().startFromPlanDay(r['Pull 2']);
    expect(shown(await cardOf(LIFT))).toBe(NEW_LINE);
  });

  it('a machine: the Target, the weight box, the notification and the watch show the weight of that same newest workout', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines();
    doneInApp(NEWEST, 80, [10, 10, 9]);
    const n = await numbersOf(await addDuring(r['Pull 2']));
    expect(n.target).toBe(`${NEWEST}: 80`);
    expect(n.targetKg).toBeGreaterThan(0);
    expect([n.box, n.watchBox]).toEqual([n.targetKg, n.targetKg]);
    expect(n.watchGoal).not.toBe('');
    expect(n.notification).not.toContain('add the weight');
  });

  it('a machine with a Target: a warm-up row and a drop row show their own weight of that newest workout (design D4)', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines(['Pull 2']);
    const newest = doneInApp(NEWEST, 80, [10, 10, 9]);
    const extra = (n: number, kg: number, reps: number, warm: number, type: string | null) =>
      db.raw.run('INSERT INTO set_entries (id, session_id, exercise_id, set_number, weight_kg, reps, is_warmup, set_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
        `${newest}-x${n}`, newest, exId(LIFT), n, kg, reps, warm, type,
      ]);
    extra(0, 40, 12, 1, null);
    extra(4, 55, 12, 0, 'drop');
    const started = await startWith(r['Pull 2']);
    // The member makes the first row a warm-up and adds a drop set; both rows are empty.
    const s = (await store()).getState();
    s.setSetType(started.key, started.sets[0].key, 'warmup');
    s.addDropSet(started.key);
    const card = await cardOf(LIFT);
    expect([card.lastFrom?.dateISO, card.ownIsOld]).toEqual([NEWEST, true]);
    expect((await numbersOf(card)).targetKg).toBeGreaterThan(0);
    const { fillForSet } = await import('@/tracker/store/activeWorkoutStore');
    const { useTargets } = await import('@/tracker/store/targetStore');
    const { rowTargetFill } = await import('@/tracker/engine/progression');
    const target = rowTargetFill(useTargets.getState().targets.get(card.key)!);
    const warm = card.sets.find((x) => x.isWarmup)!;
    const drop = card.sets.find((x) => x.setType === 'drop')!;
    expect([warm.weightKg, drop.weightKg]).toEqual([null, null]);
    // Never the 105 kg of two years ago, never the Target's own weight, never empty.
    expect([fillForSet(card, warm.key, target)?.weightKg, fillForSet(card, drop.key, target)?.weightKg]).toEqual([40, 55]);
  });

  it('a member without suggested weights: PREVIOUS is the newest number too, and the box of a machine asks for the weight', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines();
    doneInApp(NEWEST, 80, [10, 10, 9]);
    const card = await addDuring(r['Pull 2']);
    expect([shown(card), (await numbersOf(card)).boxNoTarget]).toEqual([NEW_LINE, 'empty']);
  });

  it('an old workout is edited: the newest number before that day, never a later one', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines();
    doneInApp(daysAgo(20), 75, [10, 10, 10]);
    const old = doneInApp(daysAgo(10), 50, [12], { routineId: r['Pull 2'], title: 'Pull 2', exerciseId: exId('Barbell Row') });
    doneInApp(NEWEST, 80, [10, 10, 9]);
    await edit(old);
    await (await store()).getState().addExercise(await exercise(LIFT));
    expect(shown(await cardOf(LIFT))).toBe(`${daysAgo(20)}: 75x10, 75x10, 75x10`);
  });
});

describe('F350, the note when PREVIOUS left the routine\'s old workout: the one of the workout PREVIOUS names', () => {
  it('added, and an exercise of the routine itself: the note of the newest workout, never the one of 2024', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines(['Pull 1']);
    note(doneInApp(NEWEST, 80, [10, 10, 9]), 'seat on 6');
    const added = await addDuring(r['Pull 2']);
    const planned = await startWith(r['Pull 1']);
    expect([shown(added), added.note ?? null, shown(planned), planned.note ?? null]).toEqual([NEW_LINE, 'seat on 6', NEW_LINE, 'seat on 6']);
  });

  it('the newest workout has no note: no note, never the one of 2024 beside the new numbers', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines();
    doneInApp(NEWEST, 80, [10, 10, 9]);
    const card = await addDuring(r['Pull 2']);
    expect([shown(card), card.note ?? null]).toEqual([NEW_LINE, null]);
  });

  it('an easy week and only warm-ups after it: PREVIOUS passes over them, so the note does too', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines();
    note(doneInApp(NEWEST, 80, [10, 10, 9]), 'seat on 6');
    note(doneInApp(daysAgo(2), 60, [10], { easy: true }), 'light week');
    note(doneInApp(daysAgo(1), 40, [10], { warm: true }), 'only warm-ups');
    const card = await addDuring(r['Pull 2']);
    expect([shown(card), card.note ?? null]).toEqual([NEW_LINE, 'seat on 6']);
  });
});

describe('F350, the same exercise twice: the Target comes from the workout that PREVIOUS shows', () => {
  /** "Pull 2" of 2024 had the exercise twice (105 kg, then 60 kg); `n` workouts with it once since then, the newest at 80 kg. */
  async function twiceIn2024(n: number): Promise<Record<string, string>> {
    await importFile([{ ...HEVY_2024[0], secondBlock: { kg: 60, reps: [15, 15] } }]);
    const r = await makeRoutines(['Pull 2', 'Pull 2']);
    for (let i = n - 1; i >= 0; i--) doneInApp(daysAgo(4 + 3 * i), i === 0 ? 80 : 75, i === 0 ? [10, 10, 9] : [10, 10, 10]);
    return r;
  }

  it.each(['routine', 'any'] as const)('12 workouts with it once since: the second card has PREVIOUS, Target and box of the newest one ("%s")', async (from) => {
    await setting(from);
    const r = await twiceIn2024(12);
    await startWith(r['Pull 2']);
    expect(await both(await liftCards())).toEqual([[`${NEWEST}: 80`, `${NEWEST}: 80`], [`${NEWEST}: 80`, `${NEWEST}: 80`]]);
    const second = await numbersOf((await liftCards())[1]);
    expect(second.box).toBe(second.targetKg);
    // Added twice during a workout that does not have it.
    await addDuring(r['Pull 1']);
    await (await store()).getState().addExercise(await exercise(LIFT));
    expect((await both(await liftCards()))[1]).toEqual([`${NEWEST}: 80`, `${NEWEST}: 80`]);
  });

  it('11 workouts since: PREVIOUS still finds the workout that had it twice, and so does the Target', async () => {
    const r = await twiceIn2024(11);
    await startWith(r['Pull 2']);
    expect((await both(await liftCards()))[1]).toEqual([`${OLD}: 60`, `${OLD}: 60`]);
  });

  /** The routine did the exercise 10 days ago (once, 70 kg) and twice in 2024; "Pull 1" did it twice 4 days ago. */
  async function secondCardIsOld(): Promise<Record<string, string>> {
    await importFile([{ ...HEVY_2024[0], secondBlock: { kg: 60, reps: [15, 15] } }]);
    const r = await makeRoutines(['Pull 2', 'Pull 2']);
    doneInApp(daysAgo(10), 70, [12, 12, 12], { routineId: r['Pull 2'], title: 'Pull 2' });
    doneInApp(NEWEST, 90, [8, 8, 8], { routineId: r['Pull 1'], title: 'Pull 1', second: { kg: 65, reps: [12, 12] } });
    return r;
  }
  const FIRST = `${daysAgo(10)}: 70`;
  const SECOND = `${OLD}: 60`;

  it('the age is the exercise\'s, not the card\'s: Targets read at the start, after a card is added, and after it is removed', async () => {
    const r = await secondCardIsOld();
    await startWith(r['Pull 2']);
    const { useTargets } = await import('@/tracker/store/targetStore');
    const seeded = (await liftCards()).map((c) => {
      const last = useTargets.getState().targets.get(c.key)?.last;
      return [`${c.lastFrom?.dateISO}: ${c.previousSets[0]?.weightKg}`, `${last?.dateISO}: ${last?.weightKg}`];
    });
    expect(seeded).toEqual([[FIRST, FIRST], [SECOND, SECOND]]);
    await (await store()).getState().addExercise(await exercise('Pec Deck Fly'));
    const added = await both(await liftCards());
    (await store()).getState().removeExercise((await cardOf('Pec Deck Fly')).key);
    expect([added, await both(await liftCards())]).toEqual([seeded, seeded]);
  });

  it('Up next and the AI coach name the same last time for both cards', async () => {
    const r = await secondCardIsOld();
    const { getTodaysWorkoutWithTargets } = await import('@/tracker/services/coachTargets');
    const tw = await getTodaysWorkoutWithTargets();
    expect(tw.planDayId).toBe(r['Pull 2']);
    expect(tw.targets.filter((t) => t.exerciseId === exId(LIFT)).map((t) => `${t.last?.dateISO}: ${t.last?.weightKg}`)).toEqual([FIRST, SECOND]);
  });
});

describe('F350, still works: no note goes away outside this fault', () => {
  it('"Any workout": the note of an easy week, and of a workout with only warm-ups, still shows', async () => {
    await setting('any');
    const r = await makeRoutines(['Pull 1']);
    note(doneInApp(NEWEST, 80, [10, 10, 9]), 'seat on 6');
    note(doneInApp(daysAgo(2), 60, [10], { easy: true }), 'light week');
    const easy = [await addDuring(r['Pull 2']), await startWith(r['Pull 1'])];
    expect(easy.map((c) => [shown(c), c.note ?? null])).toEqual([[NEW_LINE, 'light week'], [NEW_LINE, 'light week']]);
    note(doneInApp(daysAgo(1), 40, [10], { warm: true }), 'only warm-ups');
    expect((await addDuring(r['Pull 2'])).note ?? null).toBe('only warm-ups');
  });

  it('"Same routine" with an own number of 3 weeks ago: the routine\'s own note, also the one of its easy week', async () => {
    const r = await makeRoutines(['Pull 2']);
    const own = { routineId: r['Pull 2'], title: 'Pull 2' };
    note(doneInApp(daysAgo(21), 70, [12, 12, 12], own), 'own note');
    note(doneInApp(NEWEST, 80, [10, 10, 9]), 'seat on 6');
    const line = `${daysAgo(21)}: 70x12, 70x12, 70x12`;
    const before = await startWith(r['Pull 2']);
    expect([shown(before), before.note ?? null]).toEqual([line, 'own note']);
    note(doneInApp(daysAgo(10), 50, [10], { ...own, easy: true }), 'light week');
    const after = await startWith(r['Pull 2']);
    expect([shown(after), after.note ?? null]).toEqual([line, 'light week']);
  });

  it('"Same routine", the first time in a routine: the numbers of the other workout, without its note', async () => {
    const r = await makeRoutines();
    note(doneInApp(NEWEST, 80, [10, 10, 9]), 'seat on 6');
    const card = await addDuring(r['Pull 2']);
    expect([shown(card), card.note ?? null]).toEqual([NEW_LINE, null]);
  });

  it('"Same routine", the old workout is the only one: it keeps its note', async () => {
    await importFile([HEVY_2024[0]]);
    const r = await makeRoutines();
    const card = await addDuring(r['Pull 2']);
    expect([shown(card), card.note ?? null]).toEqual([OLD_LINE, 'seat on 4, elbows down']);
  });
});

describe('F350, a workout that is opened again after the update', () => {
  it('a card with no ticked set reads PREVIOUS again: the newest number, its Target and its weight box', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines();
    doneInApp(NEWEST, 80, [10, 10, 9]);
    const card = await reopenedAfterUpdate(r['Pull 2'], false);
    const n = await numbersOf(card);
    expect([shown(card), n.target, n.box]).toEqual([NEW_LINE, `${NEWEST}: 80`, n.targetKg]);
  });

  it('a card with a ticked set keeps its numbers, the Target too', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines();
    doneInApp(NEWEST, 80, [10, 10, 9]);
    const card = await reopenedAfterUpdate(r['Pull 2'], true);
    expect([shown(card), (await numbersOf(card)).target, card.sets.filter((x) => x.done).length]).toEqual([OLD_LINE, `${OLD}: 105`, 1]);
  });

  it('"Done" was pressed on the notification while the app was closed: the card keeps its numbers, as with a ticked set', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines();
    doneInApp(NEWEST, 80, [10, 10, 9]);
    const card = await reopenedAfterUpdate(r['Pull 2'], false);
    // What the app does with the tap the phone kept (restDoneRun.ts): the numbers of the card, at the tap's own moment.
    const { decideQueuedTick } = await import('@/tracker/services/restDone');
    const S = await store();
    const tap = { workout: S.getState().startedAt!, exKey: card.key, setKey: card.sets[0].key, values: '105|11||', at: Date.now() - 1000, label: null };
    const step = decideQueuedTick(tap, S.getState());
    if (step.do !== 'tick') throw new Error(step.do);
    S.getState().toggleDone(step.exKey, step.setKey, step.fill, tap.at);
    const after = await cardOf(LIFT);
    expect([shown(after), after.sets[0].weightKg, after.sets[0].reps, (await numbersOf(after)).target]).toEqual([OLD_LINE, 105, 11, `${OLD}: 105`]);
  });

  it('a set that is ticked on the phone after it opened keeps the newest numbers', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines();
    doneInApp(NEWEST, 80, [10, 10, 9]);
    const card = await reopenedAfterUpdate(r['Pull 2'], false);
    (await store()).getState().toggleDone(card.key, card.sets[0].key, { weightKg: 80, reps: 10 });
    expect(shown(await cardOf(LIFT))).toBe(NEW_LINE);
  });

  it('nothing is old: only the history is read for it, not the warm-ups or the names', async () => {
    const r = await makeRoutines(['Pull 2']);
    doneInApp(daysAgo(10), 70, [12, 12, 12], { routineId: r['Pull 2'], title: 'Pull 2' });
    await startWith(r['Pull 2']);
    const reads: string[] = [];
    const real = db.getAllAsync.bind(db);
    await closeAndOpen(undefined, () => {
      (db as unknown as { getAllAsync: (q: string, ...a: unknown[]) => unknown }).getAllAsync = (q, ...a) => {
        reads.push(q);
        return (real as (...x: unknown[]) => unknown)(q, ...a);
      };
    });
    expect(shown(await cardOf(LIFT))).toBe(`${daysAgo(10)}: 70x12, 70x12, 70x12`);
    expect(reads.length).toBeGreaterThan(0);
    expect(reads.filter((q) => /is_warmup = 1|note IS NOT NULL|personal_records/.test(q))).toEqual([]);
  });

  it('a history that cannot be read holds the workout for 3 seconds in all, not 3 for PREVIOUS and 3 for the Target', async () => {
    const r = await makeRoutines(['Pull 2']);
    doneInApp(daysAgo(10), 70, [12, 12, 12], { routineId: r['Pull 2'], title: 'Pull 2' });
    await startWith(r['Pull 2']);
    const real = db.getAllAsync.bind(db);
    const set = (f: unknown) => ((db as unknown as { getAllAsync: unknown }).getAllAsync = f);
    let t0 = 0;
    await closeAndOpen(undefined, () => {
      t0 = Date.now();
      set((q: string, ...a: unknown[]) => (q.includes('set_entries') ? new Promise(() => undefined) : (real as (...x: unknown[]) => unknown)(q, ...a)));
    });
    const took = Date.now() - t0;
    set(real);
    expect((await liftCards()).length).toBe(1);
    expect(took).toBeGreaterThan(2500);
    expect(took).toBeLessThan(4500);
  });
});

describe('F350, still works', () => {
  it('an exercise of the routine with its own number of 3 weeks ago keeps it, also when a newer one is elsewhere', async () => {
    const r = await makeRoutines(['Pull 2']);
    doneInApp(daysAgo(21), 70, [12, 12, 12], { routineId: r['Pull 2'], title: 'Pull 2' });
    doneInApp(NEWEST, 80, [10, 10, 9]);
    await (await store()).getState().startFromPlanDay(r['Pull 2']);
    expect(shown(await cardOf(LIFT))).toBe(`${daysAgo(21)}: 70x12, 70x12, 70x12`);
  });

  it('added, and this routine has its own number of 5 weeks ago: it stays under "Same routine"; "Any workout" shows the newest', async () => {
    const r = await makeRoutines();
    doneInApp(daysAgo(35), 70, [12, 12, 12], { routineId: r['Pull 2'], title: 'Pull 2' });
    doneInApp(NEWEST, 80, [10, 10, 9]);
    const card = await addDuring(r['Pull 2']);
    const same = [shown(card), (await numbersOf(card)).target];
    await setting('any');
    expect([...same, shown(await addDuring(r['Pull 2']))]).toEqual([`${daysAgo(35)}: 70x12, 70x12, 70x12`, `${daysAgo(35)}: 70`, NEW_LINE]);
  });

  it('a machine never done in this routine: the newest number shows, and the box asks for the weight', async () => {
    const r = await makeRoutines();
    doneInApp(NEWEST, 80, [10, 10, 9]);
    const card = await addDuring(r['Pull 2']);
    const n = await numbersOf(card);
    expect([shown(card), n.box, n.watchBox]).toEqual([NEW_LINE, 'empty', 'empty']);
  });

  it('an old workout is edited: the routine of now decides (a new name, the exercise taken out), counted back from that day', async () => {
    const r = await makeRoutines(['Pull 2']);
    doneInApp(daysAgo(30), 70, [12, 12, 12], { routineId: r['Pull 2'], title: 'Pull 2' });
    doneInApp(daysAgo(20), 75, [10, 10, 10]);
    const old = doneInApp(daysAgo(10), 50, [12], { routineId: r['Pull 2'], title: 'Pull 2', exerciseId: exId('Barbell Row') });
    db.raw.run("UPDATE plan_days SET name = 'Back day' WHERE id = ?", [r['Pull 2']]);
    db.raw.run('DELETE FROM plan_exercises WHERE plan_day_id = ? AND exercise_id = ?', [r['Pull 2'], exId(LIFT)]);
    await edit(old);
    await (await store()).getState().addExercise(await exercise(LIFT));
    expect(shown(await cardOf(LIFT))).toBe(`${daysAgo(30)}: 70x12, 70x12, 70x12`);
  });

  it('an old number that is the only one is still shown, and an exercise never done is blank', async () => {
    await importFile([HEVY_2024[0]]);
    const r = await makeRoutines();
    expect(shown(await addDuring(r['Pull 2']))).toBe(OLD_LINE);
    expect(shown(await addDuring(r['Pull 2'], 'Pec Deck Fly'))).toBe('none: ');
  });

  it('exactly 8 weeks: day 56 is still the routine\'s own number, day 57 is the newest one; the Target too', async () => {
    const r = await makeRoutines(['Pull 1', 'Pull 2']);
    doneInApp(daysAgo(57), 72, [12, 12, 12], { routineId: r['Pull 1'], title: 'Pull 1' });
    doneInApp(daysAgo(56), 70, [12, 12, 12], { routineId: r['Pull 2'], title: 'Pull 2' });
    doneInApp(NEWEST, 80, [10, 10, 9]);
    const day56 = await startWith(r['Pull 2']);
    const at56 = [shown(day56), (await numbersOf(day56)).target];
    const day57 = await startWith(r['Pull 1']);
    expect([...at56, shown(day57), (await numbersOf(day57)).target]).toEqual([`${daysAgo(56)}: 70x12, 70x12, 70x12`, `${daysAgo(56)}: 70`, NEW_LINE, `${NEWEST}: 80`]);
  });

  it('pounds: the newest number, and the box, the notification and the watch show the Target in lb', async () => {
    const { setDisplayUnits } = await import('@/lib/units');
    setDisplayUnits('imperial');
    await importFile(HEVY_2024);
    const r = await makeRoutines();
    const kg = 180 * 0.45359237;
    doneInApp(NEWEST, kg, [10, 10, 9]);
    const card = await addDuring(r['Pull 2']);
    const n = await numbersOf(card, 'imperial');
    expect([card.lastFrom?.dateISO, card.previousSets[0].weightKg]).toEqual([NEWEST, kg]);
    expect(n.target.slice(0, 11)).toBe(`${NEWEST}:`);
    expect(Math.abs(Number(n.target.slice(12)) - kg)).toBeLessThan(0.01);
    const lb = Number(n.box) / 0.45359237;
    expect(Math.abs(lb - Math.round(lb))).toBeLessThan(0.01);
    expect(lb).toBeGreaterThanOrEqual(179.9);
    expect(n.notification.replace(/\u00a0/g, ' ')).toContain(`${Math.round(lb)} lb`);
    expect(n.notification).not.toContain('231');
  });

  it('an assisted machine with no Target, done here long ago: no 0 kg in the box, which "Done" would save', async () => {
    const { useTrackerPrefs } = await import('@/tracker/store/trackerPrefsStore');
    useTrackerPrefs.getState().setBodyWeightAnyWorkout(false);
    try {
      const r = await makeRoutines();
      const lift = { exerciseId: exId('Assisted Pull-Up') };
      doneInApp(OLD, 40, [8, 8, 8], { ...lift, routineId: r['Pull 2'], title: 'Pull 2' });
      doneInApp(NEWEST, 25, [8, 8, 8], lift);
      const { fillForSet } = await import('@/tracker/store/activeWorkoutStore');
      const old = await addDuring(r['Pull 2'], 'Assisted Pull-Up');
      const oldBox = fillForSet(old, old.sets[0].key, null);
      const first = await addDuring(r['Pull 1'], 'Assisted Pull-Up');
      // The first time in a routine stays as it was before F350 (design.md D4).
      expect([old.lastFrom?.dateISO, oldBox, fillForSet(first, first.sets[0].key, null)?.weightKg]).toEqual([NEWEST, null, 0]);
    } finally {
      useTrackerPrefs.getState().setBodyWeightAnyWorkout(true);
    }
  });
});

describe('F350, causes ruled out: each of these shows the newest workout', () => {
  it('"Any workout", and an empty workout under "Same routine"', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines();
    doneInApp(NEWEST, 80, [10, 10, 9]);
    const empty = shown(await addDuring(null));
    await setting('any');
    expect([empty, shown(await addDuring(r['Pull 2']))]).toEqual([NEW_LINE, NEW_LINE]);
  });

  it('the import makes no second "Machine Lat Pulldown": the Hevy name lands on the library exercise', async () => {
    await importFile(HEVY_2024);
    expect(db.count('exercises', "name = 'Lat Pulldown (Machine)'")).toBe(0);
    expect(db.count('exercises', `name = '${LIFT}'`)).toBe(1);
    expect(db.count('set_entries', `exercise_id = '${exId(LIFT)}'`)).toBe(6);
  });

  it('the year: a file with the same day, month and time in both years keeps both, in each way a date is written', async () => {
    const forms: ((iso: string, h?: number) => string)[] = [hevyTime, (iso, h = 18) => `${iso} ${h}:30:00`, (iso, h = 18) => `${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(0, 4)} ${h}:30`, (iso, h = 18) => `${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(2, 4)} ${h}:30`];
    for (const time of forms) {
      for (const t of ['personal_records', 'set_entries', 'workout_sessions']) db.raw.run(`DELETE FROM ${t}`);
      await importFile([{ title: 'Pull 2', day: OLD, kg: 105, reps: [11, 9, 7], time }, { title: 'Pull 2', day: NEWEST, kg: 80, reps: [10, 10, 9], time }]);
      const rows = db.all<{ d: string; at: number; kg: number }>('SELECT ws.date_iso AS d, ws.started_at AS at, MAX(se.weight_kg) AS kg FROM workout_sessions ws JOIN set_entries se ON se.session_id = ws.id GROUP BY ws.id ORDER BY ws.started_at');
      expect(rows.map((x) => [x.d, isoOf(new Date(Number(x.at))), x.kg])).toEqual([[OLD, OLD, 105], [NEWEST, NEWEST, 80]]);
      expect(shown(await addDuring(null))).toBe(NEW_LINE);
    }
  });

  it('the year: the same file read again beside a newer workout of the app changes neither, and the clock repair keeps the day', async () => {
    await importFile(HEVY_2024);
    const id = doneInApp(NEWEST, 80, [10, 10, 9]);
    // An import of an old version: the clock time written as UTC, not yet repaired.
    const old = Date.UTC(Number(OLD.slice(0, 4)), Number(OLD.slice(5, 7)) - 1, Number(OLD.slice(8)), 7, 0, 0);
    db.raw.run("INSERT INTO workout_sessions (id, date_iso, started_at, ended_at, day_type, source) VALUES ('utc', ?, ?, ?, 'pull', 'manual')", [OLD, old, old + 3_600_000]);
    db.raw.run("DELETE FROM meta WHERE key = 'import_clock_real_v1'");
    await importFile(HEVY_2024);
    expect(db.count('workout_sessions')).toBe(4);
    const day = (w: string) => db.all<{ d: string; at: number }>('SELECT date_iso AS d, started_at AS at FROM workout_sessions WHERE id = ?', [w])[0];
    expect([day(id).d, isoOf(new Date(Number(day(id).at)))]).toEqual([NEWEST, NEWEST]);
    expect([day('utc').d, isoOf(new Date(Number(day('utc').at)))]).toEqual([OLD, OLD]);
    expect(shown(await addDuring(null))).toBe(NEW_LINE);
  });

  it('another counting of the newest workout, and a workout moved to that day by an edit', async () => {
    await importFile(HEVY_2024);
    const id = doneInApp(daysAgo(40), 80, [10, 10, 9], { mode: 'one' });
    const { saveSessionEdits } = await import('@/tracker/db/sessionEdit');
    const at = dateOf(NEWEST).getTime();
    await saveSessionEdits(id, { dateISO: NEWEST, dayType: 'pull', notes: null, startedAt: at, endedAt: at + 3_600_000, sets: [10, 10, 9].map((reps) => ({ exerciseId: exId(LIFT), weightKg: 80, reps })) });
    expect(shown(await addDuring(null))).toBe(NEW_LINE);
    db.raw.run("UPDATE set_entries SET load_mode = 'both' WHERE session_id = ?", [id]);
    expect((await addDuring(null)).lastFrom?.dateISO).toBe(NEWEST);
  });
});

describe('F350, what also shows an old workout, and what tells it apart from his reports', () => {
  it('the newest workout stands on another exercise: "Any workout" then always shows the later day of December 2024', async () => {
    await importFile(HEVY_2024);
    const r = await makeRoutines();
    doneInApp(NEWEST, 80, [10, 10, 9], { exerciseId: exId('Lat Pulldown') });
    await setting('any');
    // His second report showed the EARLIER day (17 Dec after 26 Dec). One line of workouts can never do that.
    expect([shown(await addDuring(r['Pull 1'])), shown(await addDuring(r['Pull 2']))]).toEqual([OLD_B_LINE, OLD_B_LINE]);
  });

  it('the newest workout was an easy week, or had only warm-ups: it is passed over, also on purpose', async () => {
    await importFile(HEVY_2024);
    doneInApp(NEWEST, 80, [10, 10, 9], { easy: true });
    doneInApp(NEWEST, 40, [10], { warm: true });
    expect(shown(await addDuring(null))).toBe(OLD_B_LINE);
  });

  it('added while it is in the workout already: the second card reads the last workout that had it twice', async () => {
    await importFile([{ ...HEVY_2024[0], secondBlock: { kg: 60, reps: [15, 15] } }]);
    doneInApp(NEWEST, 80, [10, 10, 9]);
    await addDuring(null);
    await (await store()).getState().addExercise(await exercise(LIFT));
    expect(shown(await cardOf(LIFT))).toBe(`${OLD}: 60x15, 60x15`);
  });
});
