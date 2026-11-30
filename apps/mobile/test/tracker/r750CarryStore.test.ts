/**
 * R-750 (F249, O-06): the swap's "Use my <old move> numbers" switch in the live workout store, and the watch
 * contract for a carried card (docs/designs/R-750.md sections 4 and 12). Written first (G3): the tests marked
 * were `it.fails` until the build (G4); now plain.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StartFrom } from '@/tracker/lib/carryOver';

const DAY = '2026-11-26';

vi.mock('@/db', () => ({
  getDb: () => ({
    runAsync: async () => undefined,
    getFirstAsync: async () => null,
    getAllAsync: async () => [],
    withTransactionAsync: async (fn: () => Promise<void>) => fn(),
  }),
  getMeta: async () => null,
  setMeta: async () => undefined,
}));
vi.mock('@/db/repos/workoutRepo', () => ({ createSession: async () => ({ id: 'sess-1' }) }));
vi.mock('@/tracker/db/trackerSets', () => ({ addSetsWithMeta: async () => [], getSessionSetMeta: async () => new Map() }));
// Only 'own' has history of its own (a move the member has logged before).
vi.mock('@/tracker/db/exerciseHistory', () => ({
  getBoundedExerciseHistory: async (id: string) =>
    id !== 'own'
      ? []
      : [
          {
            sessionId: 'old',
            dateISO: '2026-11-20',
            volumeKg: 0,
            sets: [0, 1].map((i) => ({ id: `s${i}`, sessionId: 'old', exerciseId: 'own', setNumber: i + 1, weightKg: 30, reps: 10, isWarmup: false })),
          },
        ],
}));
vi.mock('@/tracker/db/exercisePrefs', () => ({
  getCarriedNote: async () => null,
  getExerciseRestSec: async () => null,
  getPriorBests: async () => null,
  setExerciseRestSec: async () => undefined,
}));
const KEYS: Record<string, string> = { incline: 'incline_barbell_press', decline: 'decline_barbell_bench_press', own: 'pause_squat' };
const info = (id: string) =>
  KEYS[id] ? { id, name: id, equipment: 'barbell', catalogKey: KEYS[id], logType: 'weight_reps', loadMode: 'one', incrementKg: 2.5, muscles: { primary: [], secondary: [] } } : null;
vi.mock('@/tracker/db/exerciseInfo', () => ({
  getTrackerExercise: async (id: string) => info(id),
  getTrackerExercisesByIds: async (ids: string[]) => new Map(ids.flatMap((id) => (info(id) ? [[id, info(id)]] : []))),
}));
vi.mock('@/lib/uuid', () => {
  let n = 0;
  return { uuid: () => `u${++n}` };
});

const store = await import('@/tracker/store/activeWorkoutStore');
const { useActiveWorkout, fillForSet, prevForSet } = store;
const { watchEntry } = await import('@/tracker/services/liveCard');
type DraftExercise = import('@/tracker/store/activeWorkoutStore').DraftExercise;
type DraftSet = import('@/tracker/store/activeWorkoutStore').DraftSet;

const next = (id: string, name: string) => ({
  id,
  name,
  aliases: [],
  muscleGroup: 'chest' as const,
  secondaryMuscles: [],
  equipment: 'barbell' as const,
  isCompound: true,
  incrementKg: 2.5,
});
/** The new swap argument (G4); typed loosely so this file compiles before the build. */
const swap = (exKey: string, ex: ReturnType<typeof next>, opts?: { startFrom?: boolean }) =>
  (useActiveWorkout.getState().swapExercise as (...a: unknown[]) => Promise<boolean>)(exKey, ex, opts);
const startFromOf = (ex: DraftExercise | undefined): StartFrom | undefined => (ex as { startFrom?: StartFrom } | undefined)?.startFrom;

const row = (key: string, done = false, weightKg: number | null = null, reps: number | null = null): DraftSet => ({
  key,
  weightKg,
  reps,
  isWarmup: false,
  done,
});

/** Bench Press last done 26 Nov at 60 kg x 8, 8, 7; today three open rows. */
const bench = (rows: DraftSet[] = [row('k0'), row('k1'), row('k2')]): DraftExercise =>
  ({
    key: 'bench-card',
    exerciseId: 'bench',
    name: 'Bench Press',
    muscleGroup: 'chest',
    equipment: 'barbell',
    catalogKey: 'barbell_bench_press',
    previousSets: [
      { weightKg: 60, reps: 8 },
      { weightKg: 60, reps: 8 },
      { weightKg: 60, reps: 7 },
    ],
    lastFrom: { dateISO: DAY, name: null },
    sets: rows,
  }) as DraftExercise;

const start = (exercises: DraftExercise[], extra: Record<string, unknown> = {}) =>
  useActiveWorkout.setState({
    active: true,
    hydrated: true,
    committing: false,
    editingSessionId: null,
    pastLog: null,
    startedAt: Date.parse('2026-11-30T07:00:00'),
    dayType: 'push',
    planDayId: null,
    easyWeek: false,
    exercises,
    ...extra,
  } as never);

const newCard = () => useActiveWorkout.getState().exercises.find((e) => e.exerciseId !== 'bench');
const working = (ex: DraftExercise) => ex.sets.filter((s) => !s.isWarmup);

beforeEach(() => start([bench()]));

describe('R-750 swap with the switch', () => {
  it('switch on: the new card carries 70% of Bench Press, PREVIOUS stays empty', async () => {
    expect(await swap('bench-card', next('incline', 'Incline Barbell Press'), { startFrom: true })).toBe(true);
    const ex = newCard()!;
    const sf = startFromOf(ex)!;
    expect(sf.name).toBe('Bench Press');
    expect(sf.dateISO).toBe(DAY);
    expect(sf.showKg).toBe(true);
    expect(sf.hints.map((h) => [h.weightKg, h.reps])).toEqual([
      [40, 8],
      [40, 8],
      [40, 7],
    ]);
    const rows = working(ex);
    expect(rows.map((s) => fillForSet(ex, s.key)).map((f) => [f?.weightKg, f?.reps])).toEqual([
      [40, 8],
      [40, 8],
      [40, 7],
    ]);
    for (const s of rows) expect(prevForSet(ex, s.key)).toBeNull();
    expect(ex.previousSets).toEqual([]);
  });

  it('switch off: today\'s blank card exactly', async () => {
    await swap('bench-card', next('incline', 'Incline Barbell Press'), { startFrom: false });
    const ex = newCard()!;
    expect(startFromOf(ex)).toBeUndefined();
    expect(fillForSet(ex, working(ex)[0].key)).toBeNull();
  });

  it('no switch argument (every other caller): no carry', async () => {
    await swap('bench-card', next('incline', 'Incline Barbell Press'));
    expect(startFromOf(newCard())).toBeUndefined();
  });

  it('a new move with numbers of its own: its own PREVIOUS, no carry', async () => {
    await swap('bench-card', next('own', 'Pause Squat'), { startFrom: true });
    const ex = newCard()!;
    expect(startFromOf(ex)).toBeUndefined();
    expect(ex.previousSets.map((p) => p.weightKg)).toEqual([30, 30]);
  });

  it('correcting a past workout: never a carry', async () => {
    start([bench()], { editingSessionId: 'past-1' });
    await swap('bench-card', next('incline', 'Incline Barbell Press'), { startFrom: true });
    expect(startFromOf(newCard())).toBeUndefined();
  });

  it("today's ticked sets beat last time's (62.5 kg ticked today -> 42.5)", async () => {
    start([bench([row('k0', true, 62.5, 8), row('k1'), row('k2')])]);
    await swap('bench-card', next('incline', 'Incline Barbell Press'), { startFrom: true });
    const sf = startFromOf(newCard())!;
    expect(sf.dateISO).toBe('2026-11-30');
    expect(sf.hints.map((h) => [h.weightKg, h.reps])).toEqual([[42.5, 8]]);
  });

  it('a chain keeps the first source: Bench -> Incline -> Decline still reads Bench Press', async () => {
    await swap('bench-card', next('incline', 'Incline Barbell Press'), { startFrom: true });
    const mid = newCard()!;
    await swap(mid.key, next('decline', 'Decline Barbell Bench Press'), { startFrom: true });
    const ex = useActiveWorkout.getState().exercises.find((e) => e.exerciseId === 'decline')!;
    const sf = startFromOf(ex)!;
    expect(sf.name).toBe('Bench Press');
    expect(sf.hints.map((h) => h.weightKg)).toEqual([40, 40, 40]);
  });

  it('a number the member typed beats the carried hint', async () => {
    await swap('bench-card', next('incline', 'Incline Barbell Press'), { startFrom: true });
    const ex = newCard()!;
    const [a, b] = working(ex);
    const typed = { ...ex, sets: ex.sets.map((s) => (s.key === a.key ? { ...s, weightKg: 50, reps: 8 } : s)) };
    expect(fillForSet(typed, b.key)?.weightKg).toBe(50);
    expect(startFromOf(typed)?.hints.length).toBe(3);
  });

  it('easy week: the line shows, no hints', async () => {
    start([bench()], { easyWeek: true });
    await swap('bench-card', next('incline', 'Incline Barbell Press'), { startFrom: true });
    const ex = newCard()!;
    const sf = startFromOf(ex)!;
    expect(sf.showKg).toBe(true);
    expect(sf.hints).toEqual([]);
    expect(fillForSet(ex, working(ex)[0].key)).toBeNull();
  });
});

describe('R-750 item kinds: what the phone fills is what the watch shows', () => {
  const carried: StartFrom = {
    group: 'bb_bench',
    equipment: 'barbell',
    logType: 'weight_reps',
    loadMode: 'one',
    name: 'Bench Press',
    dateISO: DAY,
    raw: [
      { weightKg: 100, reps: 5 },
      { weightKg: 100, reps: 5 },
      { weightKg: 70, reps: 8, setType: 'drop' },
    ],
    hints: [
      { weightKg: 70, reps: 5 },
      { weightKg: 70, reps: 5 },
      { weightKg: 47.5, reps: 8, setType: 'drop' },
    ],
    showKg: true,
  };
  const card = {
    key: 'c',
    exerciseId: 'decline',
    name: 'Decline Barbell Bench Press',
    muscleGroup: 'chest',
    equipment: 'barbell',
    catalogKey: 'decline_barbell_bench_press',
    incrementKg: 2.5,
    previousSets: [],
    startFrom: carried,
    sets: [
      { key: 'w', weightKg: null, reps: null, isWarmup: true, done: false },
      { key: 'n', weightKg: null, reps: null, isWarmup: false, done: false },
      { key: 'f', weightKg: null, reps: null, isWarmup: false, done: false, setType: 'failure' },
      { key: 'd', weightKg: null, reps: null, isWarmup: false, done: false, setType: 'drop' },
    ],
  } as unknown as DraftExercise;

  it('PREVIOUS (the watch\'s "last") stays empty on every kind', () => {
    for (const s of card.sets) expect(prevForSet(card, s.key)).toBeNull();
  });

  it('normal, failure and drop rows: the phone fill and the watch entry are the carried hint', () => {
    const want: Record<string, [number, number]> = { n: [70, 5], f: [70, 5], d: [47.5, 8] };
    for (const [key, [kg, reps]] of Object.entries(want)) {
      const s = card.sets.find((x) => x.key === key)!;
      const fill = fillForSet(card, key);
      expect([fill?.weightKg, fill?.reps]).toEqual([kg, reps]);
      const w = watchEntry(card, s, fill, 'metric');
      expect([w.w, w.r]).toEqual([kg, reps]);
    }
  });

  it('a warm-up row never gets a carried hint', () => {
    const s = card.sets[0];
    const fill = fillForSet(card, 'w');
    expect(fill).toBeNull();
    expect(watchEntry(card, s, fill, 'metric').w).toBeNull();
  });
});

const { cardSourceLine } = await import('@/tracker/lib/previousSource');

describe('R-750 the line and the switch', () => {
  const sf = (showKg: boolean): StartFrom => ({
    group: 'bb_bench',
    equipment: 'barbell',
    logType: 'weight_reps',
    loadMode: 'one',
    name: 'Bench Press',
    dateISO: DAY,
    raw: [
      { weightKg: 60, reps: 8 },
      { weightKg: 60, reps: 8 },
      { weightKg: 60, reps: 7 },
    ],
    hints: [],
    showKg,
  });
  const line = (ex: object) => cardSourceLine(ex as never, 'metric', '2026-11-30');

  it('a close variation: "Your Bench Press · 26 Nov: 60 kg × 8, 8, 7"', () => {
    expect(line({ previousSets: [], startFrom: sf(true) })?.text).toBe('Your Bench Press · 26 Nov: 60 kg × 8, 8, 7');
  });

  it('any other pair: the reps only', () => {
    expect(line({ previousSets: [], startFrom: sf(false) })?.text).toBe('Your Bench Press · 26 Nov: 8, 8, 7 reps');
  });

  it('another weight starts a new group; an assist and a per-side weight read as words', () => {
    const mixed = { ...sf(true), raw: [{ weightKg: 100, reps: 5 }, { weightKg: 100, reps: 5 }, { weightKg: 70, reps: 8, setType: 'drop' as const }] };
    expect(line({ previousSets: [], startFrom: mixed })?.text).toBe('Your Bench Press · 26 Nov: 100 kg × 5, 5; 70 kg × 8');
    const assisted = { ...sf(true), name: 'Pull Up', logType: 'assisted' as const, raw: [{ weightKg: 25, reps: 8 }, { weightKg: 25, reps: 7 }] };
    expect(line({ previousSets: [], startFrom: assisted })?.text).toBe('Your Pull Up · 26 Nov: 8, 7 reps with 25 kg assistance');
    const each = { ...sf(true), name: 'Dumbbell Bench Press', loadMode: 'both' as const, raw: [{ weightKg: 22.5, reps: 10 }] };
    expect(line({ previousSets: [], startFrom: each })?.text).toBe('Your Dumbbell Bench Press · 26 Nov: 22.5 kg each × 10');
    expect(line({ previousSets: [], startFrom: sf(true) })?.spoken).toBe('Your Bench Press from 26 November: 60 kg for 8, 8, 7');
  });

  it('the carried line may take three lines before "…"; "Previous: ..." keeps two (picture 05 lost "reps")', () => {
    expect(line({ previousSets: [], startFrom: sf(false) })?.maxLines).toBe(3);
    expect(line({ previousSets: [{ weightKg: 40, reps: 8 }], lastFrom: { dateISO: DAY, name: null }, startFrom: sf(true) })?.maxLines).toBeUndefined();
  });

  it('never both lines: a card with its own PREVIOUS shows only "Previous: ..."', () => {
    const got = line({ previousSets: [{ weightKg: 40, reps: 8 }], lastFrom: { dateISO: DAY, name: null }, startFrom: sf(true) });
    expect(got?.text).toBe('Previous: 26 Nov');
  });

  /** The sheet shows the switch only when the old card has numbers to carry (G4 export). */
  const sourceOf = () => (store as unknown as Record<string, (ex: DraftExercise, today: string) => unknown>).startFromSourceOf;

  it('the switch shows for a card with numbers, and not for a blank one', () => {
    const fn = sourceOf();
    expect(fn(bench(), '2026-11-30')).not.toBeNull();
    expect(fn({ ...bench(), previousSets: [], lastFrom: undefined } as DraftExercise, '2026-11-30')).toBeNull();
  });
});
